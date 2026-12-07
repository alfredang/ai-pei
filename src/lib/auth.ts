import NextAuth, { type DefaultSession, type NextAuthConfig } from "next-auth";
import Google from "next-auth/providers/google";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { getCredential } from "./secrets";
import { authConfig } from "./auth.config";

declare module "next-auth" {
  interface Session {
    user: { id: string; role: string } & DefaultSession["user"];
  }
}

/**
 * NextAuth is used only for Google sign-in. Email codes and passwords go
 * through /api/session/*, and every path ends in the same HMAC session cookie
 * (see src/lib/session.ts; /api/admin/oauth-complete mints it after Google).
 *
 * The Google OAuth client is read per request from the credentials vault
 * (Settings → Credentials → Google sign-in), falling back to GOOGLE_CLIENT_ID /
 * GOOGLE_CLIENT_SECRET, so it can be switched on without a redeploy.
 */
async function googleProvider(): Promise<NextAuthConfig["providers"]> {
  const [clientId, clientSecret] = await Promise.all([
    getCredential("google_oauth_client_id"),
    getCredential("google_oauth_client_secret"),
  ]);
  if (!clientId || !clientSecret) return [];
  return [
    Google({
      // Always show Google's account chooser (users have personal + work accounts).
      authorization: { params: { prompt: "select_account" } },
      clientId,
      clientSecret,
      allowDangerousEmailAccountLinking: true,
    }),
  ];
}

export const { auth, handlers, signIn, signOut } = NextAuth(async () => ({
  ...authConfig,
  providers: await googleProvider(),
  callbacks: {
    ...authConfig.callbacks,
    // Google sign-in is allowlisted: only active accounts that already exist
    // can authenticate. Accounts are never auto-created from Google.
    async signIn({ user, account }) {
      if (account?.provider !== "google") return false;
      const email = user.email?.toLowerCase();
      if (!email) return false;
      const [row] = await db.select().from(users).where(eq(users.email, email)).limit(1);
      if (!row || !row.active) return "/adminlogin?error=not-authorized";
      user.id = String(row.id);
      (user as { role?: string }).role = row.role;
      return true;
    },
  },
}));
