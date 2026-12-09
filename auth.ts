import NextAuth from "next-auth";
import Google from "next-auth/providers/google";

// Anyone with a Google account can sign in; whether they may see or edit
// anything is decided by the `members` table (see lib/session.ts).
export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [Google],
  pages: { signIn: "/login" },
  session: { strategy: "jwt" },
  trustHost: true,
});
