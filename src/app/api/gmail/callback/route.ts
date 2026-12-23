import { after, NextResponse } from "next/server";
import { createGmailClient } from "@/lib/gmail/client";
import { createOAuthClient, GMAIL_SCOPE } from "@/lib/gmail/oauth";
import { STATE_COOKIE, statesMatch } from "@/lib/gmail/state";
import { withUser } from "@/lib/utils/api";
import { env } from "@/lib/utils/env";
import { describeError, logger } from "@/lib/utils/logger";
import { claimSync, connectAccount } from "@/services/gmail-sync/account";

export const GET = withUser(async (request, { user }) => {
  const finish = (result: string) => {
    const response = NextResponse.redirect(`${env().APP_URL}/settings?gmail=${result}`);
    response.cookies.set(STATE_COOKIE, "", { path: "/api/gmail", maxAge: 0 });
    return response;
  };
  const query = request.nextUrl.searchParams;

  if (!statesMatch(request.cookies.get(STATE_COOKIE)?.value, query.get("state"))) return finish("invalid_state");
  if (query.get("error")) return finish("denied");
  const code = query.get("code");
  if (!code) return finish("failed");

  try {
    const oauth = createOAuthClient();
    const { tokens } = await oauth.getToken(code);
    // Google lets users untick individual permissions on the consent screen.
    if (!tokens.scope?.split(" ").includes(GMAIL_SCOPE)) return finish("missing_scope");
    if (!tokens.refresh_token) return finish("no_refresh_token");
    oauth.setCredentials(tokens);

    const profile = await createGmailClient(oauth).getProfile();
    if (profile.emailAddress.toLowerCase() !== env().ALLOWED_EMAIL) {
      await oauth.revokeToken(tokens.refresh_token).catch(() => {});
      return finish("wrong_account");
    }
    const account = await connectAccount(user.id, profile.emailAddress.toLowerCase(), tokens.refresh_token);

    // First import runs after the response; the worker retries it if this process stops.
    const run = await claimSync(account.id);
    if (run) after(() => run().catch(() => {}));
    return finish("connected");
  } catch (error) {
    logger.error("oauth.callback_failed", describeError(error));
    return finish("failed");
  }
});
