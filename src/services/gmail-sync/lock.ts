import { randomUUID } from "node:crypto";
import { db } from "@/lib/db/client";
import type { Prisma } from "@/generated/prisma/client";

/** A lock not refreshed for this long belonged to a process that died. */
export const LOCK_STALE_MS = 5 * 60_000;

export class LockLostError extends Error {
  constructor() {
    super("Synchronisation was interrupted");
    this.name = "LockLostError";
  }
}

/** Atomic compare-and-set in Postgres, so it holds across the web app and worker processes. */
export async function acquireLock(accountId: string): Promise<string | null> {
  const token = randomUUID();
  const { count } = await db().emailAccount.updateMany({
    where: {
      id: accountId,
      encryptedRefreshToken: { not: null },
      OR: [{ syncLockToken: null }, { syncLockedAt: { lt: new Date(Date.now() - LOCK_STALE_MS) } }],
    },
    data: { syncLockToken: token, syncLockedAt: new Date(), syncStatus: "SYNCING" },
  });
  return count === 1 ? token : null;
}

/** Writes only while we still own the lock; throws once disconnected or taken over. */
export async function updateLocked(
  accountId: string,
  token: string,
  data: Prisma.EmailAccountUpdateManyMutationInput = {},
): Promise<void> {
  const { count } = await db().emailAccount.updateMany({
    where: { id: accountId, syncLockToken: token },
    data: { syncLockedAt: new Date(), ...data },
  });
  if (count !== 1) throw new LockLostError();
}
