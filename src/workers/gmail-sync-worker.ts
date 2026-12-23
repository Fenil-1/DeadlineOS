import { existsSync } from "node:fs";
import cron from "node-cron";

if (existsSync(".env")) process.loadEnvFile(".env");

const { env } = await import("@/lib/utils/env");
const { db } = await import("@/lib/db/client");
const { describeError, logger } = await import("@/lib/utils/logger");
const { claimSync } = await import("@/services/gmail-sync/account");

env(); // fail fast on bad configuration

let running: Promise<void> | null = null;

/** All state comes from Postgres, so a restart simply carries on from the stored cursor. */
async function syncAll(): Promise<void> {
  const accounts = await db().emailAccount.findMany({
    where: { encryptedRefreshToken: { not: null }, syncStatus: { not: "REAUTH_REQUIRED" } },
    select: { id: true },
  });
  for (const { id } of accounts) {
    try {
      const run = await claimSync(id);
      if (run) await run();
      else logger.info("worker.skipped_busy", { accountId: id });
    } catch (error) {
      logger.error("worker.sync_failed", { accountId: id, ...describeError(error) });
    }
  }
}

function tick() {
  if (running) return;
  running = syncAll()
    .catch((error) => logger.error("worker.tick_failed", describeError(error)))
    .finally(() => {
      running = null;
    });
}

const task = cron.schedule("*/5 * * * *", tick);

async function shutdown(signal: string) {
  logger.info("worker.stopping", { signal });
  await task.stop();
  await running;
  await db().$disconnect();
  process.exit(0);
}
process.once("SIGINT", () => void shutdown("SIGINT"));
process.once("SIGTERM", () => void shutdown("SIGTERM"));

logger.info("worker.started", { schedule: "*/5 * * * *" });
tick();
