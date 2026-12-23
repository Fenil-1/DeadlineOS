import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { buildConsentUrl } from "@/lib/gmail/oauth";
import { STATE_COOKIE } from "@/lib/gmail/state";
import { withUser } from "@/lib/utils/api";
import { env } from "@/lib/utils/env";

export const POST = withUser(async (_request, { user }) => {
  const state = randomBytes(32).toString("base64url");
  const response = NextResponse.redirect(buildConsentUrl(state, user.email), 303);
  response.cookies.set(STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: "lax",
    secure: env().APP_URL.startsWith("https://"),
    path: "/api/gmail",
    maxAge: 600,
  });
  return response;
});
