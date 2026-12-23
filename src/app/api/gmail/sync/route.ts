import { after, NextResponse } from "next/server";
import { apiError, withUser } from "@/lib/utils/api";
import { claimSync, findAccount } from "@/services/gmail-sync/account";

export const POST = withUser(async (_request, { user }) => {
  const account = await findAccount(user.id);
  if (!account?.encryptedRefreshToken) return apiError(409, "not_connected", "Connect Gmail first.");
  const run = await claimSync(account.id);
  if (!run) return apiError(409, "sync_in_progress", "A synchronisation is already running.");
  // Failures are logged and recorded on the account, where the client reads them.
  after(() => run().catch(() => {}));
  return NextResponse.json({ started: true }, { status: 202 });
});
