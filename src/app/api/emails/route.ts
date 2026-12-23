import { NextResponse } from "next/server";
import { apiError, withUser } from "@/lib/utils/api";
import { searchSchema } from "@/services/emails/query";
import { searchEmails } from "@/services/emails/repository";

export const GET = withUser(async (request, { user }) => {
  const parsed = searchSchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!parsed.success) return apiError(400, "invalid_query", "Invalid search or pagination parameters.");
  return NextResponse.json(await searchEmails(user.id, parsed.data));
});
