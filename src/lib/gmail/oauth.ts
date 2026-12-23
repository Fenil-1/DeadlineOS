import { auth } from "@googleapis/gmail";
import { env } from "@/lib/utils/env";

export const GMAIL_SCOPE = "https://www.googleapis.com/auth/gmail.readonly";

export function gmailRedirectUri(): string {
  return `${env().APP_URL}/api/gmail/callback`;
}

export function createOAuthClient() {
  const { AUTH_GOOGLE_ID, AUTH_GOOGLE_SECRET } = env();
  return new auth.OAuth2(AUTH_GOOGLE_ID, AUTH_GOOGLE_SECRET, gmailRedirectUri());
}

export function buildConsentUrl(state: string, loginHint: string): string {
  return createOAuthClient().generateAuthUrl({
    access_type: "offline",
    // Forces Google to return a refresh token on every reconnect.
    prompt: "consent",
    scope: [GMAIL_SCOPE],
    state,
    login_hint: loginHint,
  });
}
