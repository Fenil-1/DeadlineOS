import { Paperclip } from "lucide-react";
import Link from "next/link";
import { DeadlineBadge } from "@/components/inbox/deadline-badge";
import { LocalTime } from "@/components/ui/local-time";
import { cn } from "@/lib/utils/cn";
import { parseSender } from "@/lib/utils/sender";
import { deadlineState } from "@/services/deadlines/status";
import type { EmailListItem } from "@/services/emails/repository";

const BORDER = { finished: "border-l-red-500", remaining: "border-l-emerald-500", unknown: "border-l-zinc-300" };

export function EmailList({ emails, showMatch = false }: { emails: EmailListItem[]; showMatch?: boolean }) {
  return (
    <ul className="divide-y divide-line">
      {emails.map((email) => {
        const flagged = Boolean(email.deadlineMatch);
        return (
        <li key={email.id}>
          <Link
            href={`/inbox/${email.id}`}
            className={cn(
              "flex gap-3 px-4 py-3 transition-colors hover:bg-canvas",
              flagged && ["border-l-4", BORDER[deadlineState(email.dueAt)]],
            )}
          >
            <span className="mt-1.5 flex size-2 shrink-0">
              {email.isUnread && (
                <span className="size-2 rounded-full bg-accent" role="img" aria-label="Unread" />
              )}
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between sm:gap-3">
                <span className={cn("truncate text-sm", email.isUnread && "font-semibold")}>
                  {parseSender(email.sender).name}
                </span>
                <span className="shrink-0 text-xs text-muted">
                  <LocalTime iso={email.receivedAt.toISOString()} />
                </span>
              </span>
              <span className={cn("flex items-center gap-1.5 text-sm", email.isUnread && "font-semibold")}>
                <span className="truncate">{email.subject ?? "(no subject)"}</span>
                {email.hasAttachments && (
                  <Paperclip className="size-3.5 shrink-0 text-muted" role="img" aria-label="Has attachments" />
                )}
              </span>
              {flagged && (
                <span className="mt-1 block">
                  <DeadlineBadge dueAt={email.dueAt} />
                </span>
              )}
              {showMatch && email.deadlineMatch ? (
                <span className="mt-1 block rounded-md bg-canvas px-2 py-1 text-sm text-muted [overflow-wrap:anywhere]">
                  {email.deadlineMatch}
                </span>
              ) : (
                <span className="block truncate text-sm text-muted">{email.snippet}</span>
              )}
            </span>
          </Link>
        </li>
        );
      })}
    </ul>
  );
}
