import { NextResponse } from "next/server";
import { withUser } from "@/lib/utils/api";
import { disconnectAccount } from "@/services/gmail-sync/account";

export const POST = withUser(async (_request, { user }) => {
  await disconnectAccount(user.id);
  return NextResponse.json({ ok: true });
});
