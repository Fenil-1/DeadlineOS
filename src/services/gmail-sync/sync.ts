import { db } from "@/lib/db/client";
import { HistoryExpiredError, isAuthRevoked } from "@/lib/gmail/errors";
import { describeError, logger } from "@/lib/utils/logger";
import { parseMessage } from "@/services/email-parser/parse";
import * as emails from "@/services/emails/repository";
import type { GmailClient, GmailMessage } from "@/types/gmail";
import { acquireLock, LockLostError, updateLocked } from "./lock";

export const WINDOW_DAYS = 20;
const CONCURRENCY = 5;
// Everything else is imported, including Updates, Forums and archived mail.
const EXCLUDED_CATEGORIES = ["promotions", "social"];
const EXCLUDED_LABELS = [
  "SPAM",
  "TRASH",
  "SENT",
  "DRAFT",
  "CHAT",
  ...EXCLUDED_CATEGORIES.map((c) => `CATEGORY_${c.toUpperCase()}`),
];

export interface SyncResult {
  mode: "initial" | "incremental" | "reconcile";
  processed: number;
}

interface Context {
  accountId: string;
  token: string;
  client: GmailClient;
  since: Date;
}

const isExcluded = (m: GmailMessage) => m.labelIds?.some((l) => EXCLUDED_LABELS.includes(l)) ?? false;

export function windowQuery(since: Date): string {
  const categories = EXCLUDED_CATEGORIES.map((c) => `-category:${c}`).join(" ");
  return `after:${Math.floor(since.getTime() / 1000)} ${categories} -in:sent -in:spam -in:trash -in:drafts -in:chats`;
}

async function fetchAndSave(ctx: Context, id: string): Promise<void> {
  const full = await ctx.client.getMessage(id, "full");
  if (!full || isExcluded(full)) return emails.removeEmail(ctx.accountId, id);
  const parsed = await parseMessage(full, (attachmentId) => ctx.client.getBodyData(id, attachmentId));
  if (parsed.receivedAt < ctx.since) return;
  await emails.saveEmail(ctx.accountId, parsed);
}

/** Brings one stored message in line with its current state in Gmail. */
async function applyMessage(ctx: Context, id: string, known: boolean): Promise<void> {
  if (!known) return fetchAndSave(ctx, id);
  // Content is immutable, so only labels and existence can have changed.
  const current = await ctx.client.getMessage(id, "minimal");
  if (!current || isExcluded(current)) return emails.removeEmail(ctx.accountId, id);
  await emails.setUnread(ctx.accountId, id, current.labelIds?.includes("UNREAD") ?? false);
}

/** Any failure rejects, so the history cursor is never advanced past an unprocessed message. */
async function applyMessages(ctx: Context, ids: string[]): Promise<number> {
  for (let i = 0; i < ids.length; i += CONCURRENCY) {
    const batch = ids.slice(i, i + CONCURRENCY);
    const known = await emails.findKnownMessageIds(ctx.accountId, batch);
    const results = await Promise.allSettled(batch.map((id) => applyMessage(ctx, id, known.has(id))));
    const failed = results.find((r) => r.status === "rejected");
    if (failed) throw failed.reason;
    await updateLocked(ctx.accountId, ctx.token);
  }
  return ids.length;
}

/**
 * Lists the recent window. Used for the first sync and when the history cursor has expired.
 * A retry skips what an interrupted attempt already saved: later changes to those messages are
 * replayed by the next incremental run, which starts from that first attempt's cursor.
 */
async function syncWindow(ctx: Context): Promise<{ historyId: string; processed: number }> {
  const { pendingHistoryId } = await db().emailAccount.findUniqueOrThrow({ where: { id: ctx.accountId } });
  // Read the cursor first: changes made while listing are replayed by the next incremental run.
  const historyId = pendingHistoryId ?? (await ctx.client.getProfile()).historyId;
  if (!pendingHistoryId) await updateLocked(ctx.accountId, ctx.token, { pendingHistoryId: historyId });

  const listed = new Set<string>();
  let pageToken: string | undefined;
  let processed = 0;
  do {
    const page = await ctx.client.listMessageIds(windowQuery(ctx.since), pageToken);
    const saved = pendingHistoryId ? await emails.findKnownMessageIds(ctx.accountId, page.ids) : new Set<string>();
    processed += await applyMessages(ctx, page.ids.filter((id) => !saved.has(id)));
    page.ids.forEach((id) => listed.add(id));
    pageToken = page.nextPageToken;
  } while (pageToken);

  // Stored messages that are no longer listed were probably trashed or deleted; verify each one.
  const missing = (await emails.messageIdsSince(ctx.accountId, ctx.since)).filter((id) => !listed.has(id));
  processed += await applyMessages(ctx, missing);
  return { historyId, processed };
}

async function syncHistory(ctx: Context, startHistoryId: string): Promise<{ historyId: string; processed: number }> {
  const ids = new Set<string>();
  let pageToken: string | undefined;
  let historyId = startHistoryId;
  do {
    const page = await ctx.client.listHistory(startHistoryId, pageToken);
    page.messageIds.forEach((id) => ids.add(id));
    historyId = page.historyId;
    pageToken = page.nextPageToken;
  } while (pageToken);
  return { historyId, processed: await applyMessages(ctx, [...ids]) };
}

/** Runs a sync for an account whose lock the caller already holds. Always releases the lock. */
export async function runLockedSync(
  accountId: string,
  token: string,
  client: GmailClient,
  startHistoryId: string | null,
): Promise<SyncResult> {
  const ctx: Context = { accountId, token, client, since: new Date(Date.now() - WINDOW_DAYS * 86_400_000) };
  const started = Date.now();
  try {
    let mode: SyncResult["mode"] = startHistoryId ? "incremental" : "initial";
    let outcome: { historyId: string; processed: number };
    if (!startHistoryId) {
      outcome = await syncWindow(ctx);
    } else {
      try {
        outcome = await syncHistory(ctx, startHistoryId);
      } catch (error) {
        if (!(error instanceof HistoryExpiredError)) throw error;
        logger.warn("sync.history_expired", { accountId });
        mode = "reconcile";
        outcome = await syncWindow(ctx);
      }
    }
    await updateLocked(accountId, token, {
      historyId: outcome.historyId,
      pendingHistoryId: null,
      lastSyncedAt: new Date(),
      lastSyncError: null,
      syncStatus: "IDLE",
      syncLockToken: null,
      syncLockedAt: null,
    });
    logger.info("sync.completed", { accountId, mode, processed: outcome.processed, ms: Date.now() - started });
    return { mode, processed: outcome.processed };
  } catch (error) {
    await recordFailure(accountId, token, error);
    throw error;
  }
}

async function recordFailure(accountId: string, token: string, error: unknown): Promise<void> {
  logger.error("sync.failed", { accountId, ...describeError(error) });
  if (error instanceof LockLostError) return; // someone else owns the account state now
  const revoked = isAuthRevoked(error);
  await updateLocked(accountId, token, {
    syncStatus: revoked ? "REAUTH_REQUIRED" : "ERROR",
    lastSyncError: revoked
      ? "Google access was revoked or expired. Reconnect Gmail."
      : "The last synchronisation failed. It will be retried automatically.",
    syncLockToken: null,
    syncLockedAt: null,
  }).catch((e) => logger.error("sync.status_write_failed", { accountId, ...describeError(e) }));
}

export { acquireLock };
