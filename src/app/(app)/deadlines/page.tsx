import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { EmailList } from "@/components/inbox/email-row";
import { buttonClass } from "@/components/ui/button";
import { Card, EmptyState, PageHeader } from "@/components/ui/primitives";
import { requireUser } from "@/lib/auth/session";
import { searchSchema } from "@/services/emails/query";
import { searchEmails } from "@/services/emails/repository";

export const metadata: Metadata = { title: "Deadlines" };

export default async function DeadlinesPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const user = await requireUser();
  const parsed = searchSchema.safeParse(await searchParams);
  if (!parsed.success) redirect("/deadlines");
  const { page } = parsed.data;
  const result = await searchEmails(user.id, { page, deadlinesOnly: true });
  if (page > result.pageCount) redirect(`/deadlines?page=${result.pageCount}`);

  return (
    <>
      <PageHeader title="Deadlines">
        <p className="text-sm text-muted">
          {result.total} {result.total === 1 ? "email" : "emails"}
        </p>
      </PageHeader>
      <p className="mb-4 text-sm text-muted">
        Emails that mention a deadline, newest first. Red means the date has passed and green means it is still ahead. Dates are read automatically, so check the original.
      </p>

      <Card className="overflow-hidden">
        {result.items.length ? (
          <EmailList emails={result.items} showMatch />
        ) : (
          <EmptyState title="No deadline emails found">Emails that mention a due date appear here.</EmptyState>
        )}
      </Card>

      {result.pageCount > 1 && (
        <nav aria-label="Pagination" className="mt-4 flex items-center justify-between gap-3">
          {page > 1 ? (
            <Link href={`/deadlines?page=${page - 1}`} className={buttonClass("secondary")}>
              Previous
            </Link>
          ) : (
            <span />
          )}
          <p className="text-sm text-muted">
            Page {page} of {result.pageCount}
          </p>
          {page < result.pageCount ? (
            <Link href={`/deadlines?page=${page + 1}`} className={buttonClass("secondary")}>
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
