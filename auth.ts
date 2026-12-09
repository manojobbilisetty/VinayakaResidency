import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { sameString, verifyPassword } from "@/lib/password";

/**
 * One shared committee login: APP_USERNAME + APP_PASSWORD_HASH from env vars.
 * Make the hash with `npm run hash-password`.
 */
export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [
    Credentials({
      credentials: { username: {}, password: {} },
      async authorize(credentials) {
        const username = String(credentials?.username ?? "").trim().toLowerCase();
        const password = String(credentials?.password ?? "");
        const expectedUser = (process.env.APP_USERNAME ?? "").trim().toLowerCase();
        const hash = process.env.APP_PASSWORD_HASH ?? "";
        const ok = !!expectedUser && !!hash && sameString(username, expectedUser) && verifyPassword(password, hash);
        if (!ok) {
          // Slow down guessing.
          await new Promise((r) => setTimeout(r, 1500));
          throw new CredentialsSignin();
        }
        return { id: expectedUser, name: expectedUser };
      },
    }),
  ],
  pages: { signIn: "/login" },
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 30 },
  trustHost: true,
});
