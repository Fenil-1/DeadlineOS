import { NextResponse } from "next/server";
import { withUser } from "@/lib/utils/api";
import { accountStatus } from "@/services/gmail-sync/account";

export const GET = withUser(async (_request, { user }) => NextResponse.json(await accountStatus(user.id)));
