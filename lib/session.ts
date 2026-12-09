import "server-only";
import { redirect } from "next/navigation";
import { auth } from "@/auth";

export interface Viewer {
  /** The login name; recorded in the audit log. */
  user: string;
}

export class NotAuthorisedError extends Error {
  constructor(message = "Please sign in again") {
    super(message);
  }
}

/**
 * Local development only: skip the login form by setting DEV_AUTH_USER in
 * .env.local. Ignored in production builds.
 */
function devUser(): string | null {
  if (process.env.NODE_ENV === "production") return null;
  return process.env.DEV_AUTH_USER?.trim() || null;
}

export async function getViewer(): Promise<Viewer | null> {
  const dev = devUser();
  if (dev) return { user: dev };
  const session = await auth();
  const user = session?.user?.name;
  return user ? { user } : null;
}

export async function requireViewer(): Promise<Viewer> {
  const v = await getViewer();
  if (!v) throw new NotAuthorisedError();
  return v;
}

/** For pages: not signed in → /login. */
export async function gate(): Promise<Viewer> {
  const v = await getViewer();
  if (!v) redirect("/login");
  return v;
}
