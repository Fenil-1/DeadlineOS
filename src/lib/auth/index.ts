import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { env } from "@/lib/utils/env";

export const { handlers, auth, signIn, signOut } = NextAuth(() => {
  const config = env();
  process.env.AUTH_URL ??= config.APP_URL;
  return {
    secret: config.AUTH_SECRET,
    trustHost: true,
    session: { strategy: "jwt", maxAge: 14 * 24 * 60 * 60 },
    pages: { signIn: "/signin", error: "/signin" },
    // Sign-in asks only for identity. Mail access is a separate, explicit grant.
    providers: [Google({ clientId: config.AUTH_GOOGLE_ID, clientSecret: config.AUTH_GOOGLE_SECRET })],
    callbacks: {
      signIn: ({ profile }) =>
        profile?.email_verified === true && profile.email?.toLowerCase() === config.ALLOWED_EMAIL,
    },
  };
});
