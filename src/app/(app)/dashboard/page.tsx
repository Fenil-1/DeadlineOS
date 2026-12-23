import type { Metadata } from "next";
import Link from "next/link";
import { ConnectGmail } from "@/components/dashboard/connect-gmail";
import { StatusBadge } from "@/components/dashboard/status-badge";
import { SyncButton } from "@/components/dashboard/sync-button";
import { EmailList } from "@/components/inbox/email-row";
import { LocalTime } from "@/components/ui/local-time";
import { Card, EmptyState, PageHeader } from "@/components/ui/primitives";
import { requireUser } from "@/lib/auth/session";
import { emailCounts, searchEmails } from "@/services/emails/repository";
import { accountStatus } from "@/services/gmail-sync/account";

export const metadata: Metadata = { title: "Dashboard" };

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <Card className="p-4">
      <p className="text-sm text-muted">{label}</p>
      <div className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">{children}</div>
    </Card>
  );
}

export default async function Dashboard() {
  const user = await requireUser();
  const [status, counts, recent, deadlines] = await Promise.all([
    accountStatus(user.id),
    emailCounts(user.id),
    searchEmails(user.id, { page: 1, pageSize: 8 }),
    searchEmails(user.id, { page: 1, pageSize: 5, deadlinesOnly: true }),
  ]);

  return (
    <>
      <PageHeader title="Dashboard">
        {status.connected ? <SyncButton initiallySyncing={status.syncing} /> : <ConnectGmail />}
      </PageHeader>

      <Card className="mb-4 flex flex-wrap items-center justify-between gap-2 p-4">
        <div className="min-w-0">
          <p className="text-sm text-muted">Gmail</p>
          <p className="truncate font-medium">{status.gmailAddress ?? "No account connected"}</p>
        </div>
        <StatusBadge status={status} />
        {status.lastSyncError && <p className="w-full text-sm text-red-700">{status.lastSyncError}</p>}
      </Card>

      <div className="mb-8 grid grid-cols-2 gap-4 sm:grid-cols-3">
        <Stat label="Emails">{counts.total}</Stat>
        <Stat label="Unread">{counts.unread}</Stat>
        <div className="col-span-2 sm:col-span-1">
          <Stat label="Last sync">
            <span className="text-base">
              {status.lastSyncedAt ? <LocalTime iso={status.lastSyncedAt} /> : "Never"}
            </span>
          </Stat>
        </div>
      </div>

      <div className="mb-3 flex items-baseline justify-between">
        <h2 className="font-semibold">Deadline emails</h2>
        <Link href="/deadlines" className="text-sm text-accent hover:underline">
          View all ({deadlines.total})
        </Link>
      </div>
      <Card className="mb-8 overflow-hidden">
        {deadlines.items.length ? (
          <EmailList emails={deadlines.items} showMatch />
        ) : (
          <EmptyState title="No deadline emails found" />
        )}
      </Card>

      <div className="mb-3 flex items-baseline justify-between">
        <h2 className="font-semibold">Recent emails</h2>
        <Link href="/inbox" className="text-sm text-accent hover:underline">
          View all
        </Link>
      </div>
      <Card className="overflow-hidden">
        {recent.items.length ? (
          <EmailList emails={recent.items} />
        ) : (
          <EmptyState title={status.syncing ? "Importing your emails…" : "No emails yet"}>
            {status.connected
              ? "Emails from the last 20 days appear here after a sync."
              : "Connect Gmail to import the last 20 days of incoming email."}
          </EmptyState>
        )}
      </Card>
    </>
  );
}
