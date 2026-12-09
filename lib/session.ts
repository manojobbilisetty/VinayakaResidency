import "server-only";
import { and, eq, isNull } from "drizzle-orm";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { getDb, schema } from "@/db";

export type Role = "admin" | "editor";
export interface Viewer {
  email: string;
  name: string | null;
  role: Role;
}

export class NotAuthorisedError extends Error {
  constructor(message = "Not authorised") {
    super(message);
  }
}

function adminEmail(): string | null {
  return process.env.ADMIN_EMAIL?.trim().toLowerCase() || null;
}

/**
 * Local development only: lets you use the app without Google OAuth by
 * setting DEV_AUTH_EMAIL in .env.local. Ignored in production builds.
 */
function devEmail(): string | null {
  if (process.env.NODE_ENV === "production") return null;
  return process.env.DEV_AUTH_EMAIL?.trim().toLowerCase() || null;
}

/** The signed-in Google email, or null. */
export async function getSignedInEmail(): Promise<{ email: string; name: string | null } | null> {
  const dev = devEmail();
  if (dev) return { email: dev, name: "Dev user" };
  const session = await auth();
  const email = session?.user?.email?.trim().toLowerCase();
  return email ? { email, name: session?.user?.name ?? null } : null;
}

/** Signed in AND listed in `members` (or is ADMIN_EMAIL). Otherwise null. */
export async function getViewer(): Promise<Viewer | null> {
  const signedIn = await getSignedInEmail();
  if (!signedIn) return null;
  const { email } = signedIn;
  if (email === adminEmail()) return { email, name: signedIn.name, role: "admin" };
  const [m] = await getDb()
    .select()
    .from(schema.members)
    .where(and(eq(schema.members.email, email), isNull(schema.members.deletedAt)));
  if (!m) return null;
  return { email, name: m.name ?? signedIn.name, role: m.role };
}

export async function requireEditor(): Promise<Viewer> {
  const v = await getViewer();
  if (!v) throw new NotAuthorisedError();
  return v;
}

export async function requireAdmin(): Promise<Viewer> {
  const v = await requireEditor();
  if (v.role !== "admin") throw new NotAuthorisedError("Only admins can do this");
  return v;
}

/** For pages: signed-out → /login, signed-in but not a member → /not-authorised. */
export async function gate(opts: { admin?: boolean } = {}): Promise<Viewer> {
  const signedIn = await getSignedInEmail();
  if (!signedIn) redirect("/login");
  const v = await getViewer();
  if (!v) redirect("/not-authorised");
  if (opts.admin && v.role !== "admin") redirect("/more");
  return v;
}
