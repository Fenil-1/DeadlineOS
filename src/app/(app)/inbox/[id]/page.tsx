import { ArrowLeft, ExternalLink, Paperclip } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EmailBody } from "@/components/email/email-body";
import { DeadlineBadge } from "@/components/inbox/deadline-badge";
import { buttonClass } from "@/components/ui/button";
import { LocalTime } from "@/components/ui/local-time";
import { Card } from "@/components/ui/primitives";
import { requireUser } from "@/lib/auth/session";
import { gmailThreadUrl } from "@/lib/utils/sender";
import { getEmail } from "@/services/emails/repository";

export const metadata: Metadata = { title: "Email" };

const formatSize = (bytes: number) =>
  bytes < 1024 ? `${bytes} B` : bytes < 1_048_576 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1_048_576).toFixed(1)} MB`;

export default async function EmailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const email = await getEmail(user.id, (await params).id);
  if (!email) notFound();

  const fields: [string, React.ReactNode][] = [
    ["From", email.sender || "(unknown sender)"],
    ["To", email.recipient || "—"],
    ...(email.cc ? [["CC", email.cc] as [string, React.ReactNode]] : []),
    ["Received", <LocalTime key="t" iso={email.receivedAt.toISOString()} style="full" />],
    ["Thread", <code key="th" className="text-xs">{email.gmailThreadId}</code>],
  ];

  return (
    <article className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <Link href="/inbox" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
          <ArrowLeft className="size-4" aria-hidden /> Inbox
        </Link>
        <a
          href={gmailThreadUrl(email.account.gmailAddress, email.gmailThreadId)}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonClass("secondary")}
        >
          Open in Gmail <ExternalLink className="size-4" aria-hidden />
        </a>
      </div>

      <Card className="p-4 sm:p-6">
        <h1 className="text-xl font-semibold tracking-tight [overflow-wrap:anywhere]">
          {email.subject ?? "(no subject)"}
        </h1>
        {email.deadlineMatch && (
          <p className="mt-2">
            <DeadlineBadge dueAt={email.dueAt} />
          </p>
        )}
        <dl className="mt-4 grid grid-cols-[5rem_1fr] gap-x-3 gap-y-1 text-sm">
          {fields.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-muted">{label}</dt>
              <dd className="min-w-0 [overflow-wrap:anywhere]">{value}</dd>
            </div>
          ))}
        </dl>
      </Card>

      {email.attachments.length > 0 && (
        <Card className="p-4 sm:p-6">
          <h2 className="text-sm font-semibold">Attachments ({email.attachments.length})</h2>
          <ul className="mt-2 divide-y divide-line">
            {email.attachments.map((file) => (
              <li key={file.id} className="flex items-center gap-3 py-2 text-sm">
                <Paperclip className="size-4 shrink-0 text-muted" aria-hidden />
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{file.filename}</span>
                <span className="shrink-0 text-right text-xs text-muted">
                  {file.mimeType} · {formatSize(file.size)}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-muted">Open the email in Gmail to download files.</p>
        </Card>
      )}

      <Card className="p-4 sm:p-6">
        <EmailBody key={email.id} html={email.sanitizedHtmlBody} text={email.textBody} />
      </Card>
    </article>
  );
}
