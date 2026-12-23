import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import Form from "next/form";
import { EmailList } from "@/components/inbox/email-row";
import { Button, buttonClass } from "@/components/ui/button";
import { Card, EmptyState, Input, PageHeader } from "@/components/ui/primitives";
import { requireUser } from "@/lib/auth/session";
import { searchSchema } from "@/services/emails/query";
import { searchEmails } from "@/services/emails/repository";

export const metadata: Metadata = { title: "Inbox" };

export default async function InboxPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const user = await requireUser();
  const parsed = searchSchema.safeParse(await searchParams);
  if (!parsed.success) redirect("/inbox");
  const { sender = "", subject = "", page } = parsed.data;
  const result = await searchEmails(user.id, { page, sender, subject });

  const href = (target: number) =>
    `/inbox?${new URLSearchParams({ ...(sender && { sender }), ...(subject && { subject }), page: String(target) })}`;
  if (page > result.pageCount) redirect(href(result.pageCount));
  const filtered = Boolean(sender || subject);

  return (
    <>
      <PageHeader title="Inbox">
        <p className="text-sm text-muted">
          {result.total} {result.total === 1 ? "email" : "emails"}
        </p>
      </PageHeader>

      <Form action="/inbox" key={`${sender}|${subject}`} className="mb-4 grid gap-2 sm:grid-cols-[1fr_1fr_auto_auto]">
        <Input name="sender" defaultValue={sender} placeholder="Search sender" aria-label="Search sender" />
        <Input name="subject" defaultValue={subject} placeholder="Search subject" aria-label="Search subject" />
        <Button type="submit">Search</Button>
        {filtered && (
          <Link href="/inbox" className={buttonClass("secondary")}>
            Clear
          </Link>
        )}
      </Form>

      <Card className="overflow-hidden">
        {result.items.length ? (
          <EmailList emails={result.items} />
        ) : (
          <EmptyState title={filtered ? "No matching emails" : "Your inbox is empty"}>
            {filtered ? "Try a shorter or different search." : "Connect Gmail and sync to import emails."}
          </EmptyState>
        )}
      </Card>

      {result.pageCount > 1 && (
        <nav aria-label="Pagination" className="mt-4 flex items-center justify-between gap-3">
          {page > 1 ? (
            <Link href={href(page - 1)} className={buttonClass("secondary")}>
              Previous
            </Link>
          ) : (
            <span />
          )}
          <p className="text-sm text-muted">
            Page {page} of {result.pageCount}
          </p>
          {page < result.pageCount ? (
            <Link href={href(page + 1)} className={buttonClass("secondary")}>
              Next
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </>
  );
}
