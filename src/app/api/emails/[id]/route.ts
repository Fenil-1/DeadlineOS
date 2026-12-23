import { NextResponse } from "next/server";
import { apiError, withUser } from "@/lib/utils/api";
import { getEmail } from "@/services/emails/repository";

export const GET = withUser<{ id: string }>(async (_request, { user, params }) => {
  const email = await getEmail(user.id, params.id);
  return email ? NextResponse.json(email) : apiError(404, "not_found", "Email not found.");
});
