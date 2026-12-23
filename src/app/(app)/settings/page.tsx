import type { Metadata } from "next";
import { ConnectGmail } from "@/components/dashboard/connect-gmail";
import { DisconnectButton } from "@/components/dashboard/disconnect-button";
import { StatusBadge } from "@/components/dashboard/status-badge";
import { LocalTime } from "@/components/ui/local-time";
import { Card, PageHeader } from "@/components/ui/primitives";
import { requireUser } from "@/lib/auth/session";
import { accountStatus } from "@/services/gmail-sync/account";

export const metadata: Metadata = { title: "Settings" };

// Only known codes are shown; nothing from the URL is echoed back.
const MESSAGES: Record<string, string> = {
  connected: "Gmail connected. Your last 20 days of email are being imported.",
  denied: "Google permission was not granted.",
  invalid_state: "The connection attempt expired. Please try again.",
  missing_scope: "Read access to Gmail was not ticked on the Google screen. Try again and allow it.",
  no_refresh_token: "Google did not return offline access. Remove DeadlineOS in your Google Account, then retry.",
  wrong_account: "That is not the permitted Google account.",
  failed: "Could not connect to Gmail. Check the server logs and your Google Cloud configuration.",
};

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ gmail?: string }> }) {
  const user = await requireUser();
  const { gmail } = await searchParams;
  const status = await accountStatus(user.id);
  const message = gmail && Object.hasOwn(MESSAGES, gmail) ? MESSAGES[gmail] : null;

  return (
    <>
      <PageHeader title="Settings" />
      {message && (
        <p role="status" className="mb-4 rounded-lg border border-line bg-accent-soft px-4 py-3 text-sm">
          {message}
        </p>
      )}
      <Card className="space-y-5 p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Gmail account</h2>
          <StatusBadge status={status} />
        </div>
        <dl className="grid gap-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-muted">Connected account</dt>
            <dd className="font-medium [overflow-wrap:anywhere]">
              {status.connected ? status.gmailAddress : "None"}
            </dd>
          </div>
          <div>
            <dt className="text-muted">Last synchronisation</dt>
            <dd className="font-medium">
              {status.lastSyncedAt ? <LocalTime iso={status.lastSyncedAt} /> : "Never"}
            </dd>
          </div>
        </dl>
        {status.lastSyncError && <p className="text-sm text-red-700">{status.lastSyncError}</p>}
        <div className="flex flex-wrap gap-3 border-t border-line pt-5">
          {(!status.connected || status.syncStatus === "REAUTH_REQUIRED") && (
            <ConnectGmail label={status.connected ? "Reconnect Gmail" : "Connect Gmail"} />
          )}
          {status.connected && <DisconnectButton />}
        </div>
      </Card>
    </>
  );
}
