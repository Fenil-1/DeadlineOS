// Re-applies the deadline rules to emails already stored. Run after changing the rules.
import { existsSync } from "node:fs";

if (existsSync(".env")) process.loadEnvFile(".env");
const { db } = await import("@/lib/db/client");
const { detectDeadline } = await import("@/services/deadlines/detect");

let cursor: string | undefined;
let total = 0;
let matched = 0;
for (;;) {
  const rows = await db().email.findMany({
    take: 200,
    ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
    orderBy: { id: "asc" },
    select: { id: true, subject: true, snippet: true, textBody: true, sanitizedHtmlBody: true, receivedAt: true },
  });
  if (!rows.length) break;
  for (const row of rows) {
    const found = detectDeadline(row);
    await db().email.update({ where: { id: row.id }, data: found });
    total++;
    if (found.deadlineMatch) matched++;
  }
  cursor = rows.at(-1)!.id;
}
console.log(`Checked ${total} emails, ${matched} mention a deadline.`);
await db().$disconnect();
