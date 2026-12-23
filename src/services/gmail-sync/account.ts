import { db } from "@/lib/db/client";
import { createGmailClient } from "@/lib/gmail/client";
import { createOAuthClient } from "@/lib/gmail/oauth";
import { decrypt, encrypt } from "@/lib/security/encryption";
import { env } from "@/lib/utils/env";
import { describeError, logger } from "@/lib/utils/logger";
import { acquireLock, LOCK_STALE_MS } from "./lock";
import { runLockedSync, type SyncResult } from "./sync";

const context = (gmailAddress: string) => `gmail-refresh-token:${gmailAddress}`;

function authorisedClient(account: { id: string; gmailAddress: string; encryptedRefreshToken: string }) {
  const oauth = createOAuthClient();
  const key = env().TOKEN_ENCRYPTION_KEY;
  oauth.setCredentials({
    refresh_token: decrypt(account.encryptedRefreshToken, key, context(account.gmailAddress)),
  });
  // Google may rotate the refresh token during a refresh.
  oauth.on("tokens", (tokens) => {
    if (!tokens.refresh_token) return;
    void db()
      .emailAccount.update({
        where: { id: account.id },
        data: { encryptedRefreshToken: encrypt(tokens.refresh_token, key, context(account.gmailAddress)) },
      })
      .catch((e) => logger.error("oauth.rotate_failed", describeError(e)));
  });
  return oauth;
}

/**
 * Claims the account and returns a function that performs the sync, or null if one is already running
 * or the account is disconnected.
 */
export async function claimSync(accountId: string): Promise<(() => Promise<SyncResult>) | null> {
  const token = await acquireLock(accountId);
  if (!token) return null;
  return async () => {
    const account = await db().emailAccount.findUniqueOrThrow({ where: { id: accountId } });
    let client;
    try {
      client = createGmailClient(
        authorisedClient({ ...account, encryptedRefreshToken: account.encryptedRefreshToken ?? "" }),
      );
    } catch (error) {
      await db().emailAccount.updateMany({
        where: { id: accountId, syncLockToken: token },
        data: {
          syncStatus: "REAUTH_REQUIRED",
          lastSyncError: "The stored Google credential could not be read. Reconnect Gmail.",
          syncLockToken: null,
          syncLockedAt: null,
        },
      });
      throw error;
    }
    return runLockedSync(accountId, token, client, account.historyId);
  };
}

export async function connectAccount(userId: string, gmailAddress: string, refreshToken: string) {
  const data = {
    encryptedRefreshToken: encrypt(refreshToken, env().TOKEN_ENCRYPTION_KEY, context(gmailAddress)),
    syncStatus: "PENDING" as const,
    lastSyncError: null,
    syncLockToken: null,
    syncLockedAt: null,
    // A fresh window sync closes any gap left while disconnected.
    historyId: null,
    pendingHistoryId: null,
  };
  return db().emailAccount.upsert({
    where: { userId_provider_gmailAddress: { userId, provider: "gmail", gmailAddress } },
    create: { userId, gmailAddress, ...data },
    update: data,
  });
}

/** Removes the credential and revokes it at Google. Synced emails stay in the database. */
export async function disconnectAccount(userId: string): Promise<void> {
  const account = await findAccount(userId);
  if (!account?.encryptedRefreshToken) return;
  try {
    const token = decrypt(
      account.encryptedRefreshToken,
      env().TOKEN_ENCRYPTION_KEY,
      context(account.gmailAddress),
    );
    await createOAuthClient().revokeToken(token);
  } catch (error) {
    logger.warn("oauth.revoke_failed", describeError(error));
  }
  await db().emailAccount.update({
    where: { id: account.id },
    data: {
      encryptedRefreshToken: null,
      historyId: null,
      pendingHistoryId: null,
      syncStatus: "DISCONNECTED",
      lastSyncError: null,
      syncLockToken: null,
      syncLockedAt: null,
    },
  });
}

export function findAccount(userId: string) {
  return db().emailAccount.findFirst({ where: { userId, provider: "gmail" }, orderBy: { updatedAt: "desc" } });
}

/** The only account shape that may leave the server. */
export async function accountStatus(userId: string) {
  const account = await findAccount(userId);
  const connected = Boolean(account?.encryptedRefreshToken);
  const running = Boolean(
    account?.syncLockToken && account.syncLockedAt && Date.now() - account.syncLockedAt.getTime() < LOCK_STALE_MS,
  );
  return {
    connected,
    gmailAddress: account?.gmailAddress ?? null,
    syncStatus: !account
      ? ("DISCONNECTED" as const)
      : account.syncStatus === "SYNCING" && !running
        ? ("ERROR" as const)
        : account.syncStatus,
    syncing: running,
    lastSyncedAt: account?.lastSyncedAt?.toISOString() ?? null,
    lastSyncError: account?.lastSyncError ?? null,
  };
}

export type AccountStatus = Awaited<ReturnType<typeof accountStatus>>;
