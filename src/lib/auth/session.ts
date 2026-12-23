import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "@/lib/db/client";
import { env } from "@/lib/utils/env";
import { auth } from "./index";

/** Re-checks ALLOWED_EMAIL on every request, so changing it locks out old sessions. */
export const currentUser = cache(async () => {
  const session = await auth();
  const email = session?.user?.email?.toLowerCase();
  if (!email || email !== env().ALLOWED_EMAIL) return null;
  const existing = await db().user.findUnique({ where: { email } });
  return existing ?? db().user.upsert({ where: { email }, update: {}, create: { email, name: session?.user?.name } });
});

export async function requireUser() {
  return (await currentUser()) ?? redirect("/signin");
}
