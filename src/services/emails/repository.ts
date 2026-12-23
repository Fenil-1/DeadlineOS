import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db/client";
import { detectDeadline } from "@/services/deadlines/detect";
import type { ParsedEmail } from "@/types/gmail";

export const PAGE_SIZE = 25;

/** Idempotent: keyed on (accountId, gmailMessageId). Attachment IDs are not stable, so rows are replaced. */
export async function saveEmail(accountId: string, email: ParsedEmail): Promise<void> {
  const { attachments, ...parsed } = email;
  const fields = { ...parsed, ...detectDeadline(parsed) };
  await db().email.upsert({
    where: { accountId_gmailMessageId: { accountId, gmailMessageId: email.gmailMessageId } },
    create: { accountId, ...fields, attachments: { create: attachments } },
    update: { ...fields, attachments: { deleteMany: {}, create: attachments } },
  });
}

export async function findKnownMessageIds(accountId: string, ids: string[]): Promise<Set<string>> {
  const rows = await db().email.findMany({
    where: { accountId, gmailMessageId: { in: ids } },
    select: { gmailMessageId: true },
  });
  return new Set(rows.map((r) => r.gmailMessageId));
}

export async function setUnread(accountId: string, gmailMessageId: string, isUnread: boolean): Promise<void> {
  await db().email.updateMany({ where: { accountId, gmailMessageId, isUnread: !isUnread }, data: { isUnread } });
}

export async function removeEmail(accountId: string, gmailMessageId: string): Promise<void> {
  await db().email.deleteMany({ where: { accountId, gmailMessageId } });
}

export async function messageIdsSince(accountId: string, since: Date): Promise<string[]> {
  const rows = await db().email.findMany({
    where: { accountId, receivedAt: { gte: since } },
    select: { gmailMessageId: true },
  });
  return rows.map((r) => r.gmailMessageId);
}

export interface EmailSearch {
  page: number;
  pageSize?: number;
  sender?: string;
  subject?: string;
  deadlinesOnly?: boolean;
}

const listFields = {
  id: true,
  sender: true,
  subject: true,
  snippet: true,
  receivedAt: true,
  isUnread: true,
  hasAttachments: true,
  deadlineMatch: true,
  dueAt: true,
} satisfies Prisma.EmailSelect;

export type EmailListItem = Prisma.EmailGetPayload<{ select: typeof listFields }>;

export async function searchEmails(userId: string, { page, pageSize = PAGE_SIZE, sender, subject, deadlinesOnly }: EmailSearch) {
  // Prisma passes % and _ through to ILIKE, so escape them to search literally.
  const contains = (v: string) => ({ contains: v.replace(/[\\%_]/g, "\\$&"), mode: "insensitive" as const });
  const where: Prisma.EmailWhereInput = {
    account: { userId },
    ...(deadlinesOnly ? { deadlineMatch: { not: null } } : {}),
    ...(sender ? { sender: contains(sender) } : {}),
    ...(subject ? { subject: contains(subject) } : {}),
  };
  const [items, total] = await Promise.all([
    db().email.findMany({
      where,
      select: listFields,
      orderBy: [{ receivedAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    db().email.count({ where }),
  ]);
  return { items, total, page, pageSize, pageCount: Math.max(1, Math.ceil(total / pageSize)) };
}

/** Ownership is part of the query, so another user's ID behaves exactly like a missing one. */
export function getEmail(userId: string, id: string) {
  return db().email.findFirst({
    where: { id, account: { userId } },
    include: { attachments: { orderBy: { filename: "asc" } }, account: { select: { gmailAddress: true } } },
  });
}

export async function emailCounts(userId: string) {
  const [total, unread] = await Promise.all([
    db().email.count({ where: { account: { userId } } }),
    db().email.count({ where: { account: { userId }, isUnread: true } }),
  ]);
  return { total, unread };
}
