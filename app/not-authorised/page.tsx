import { redirect } from "next/navigation";
import { signOut } from "@/auth";
import { getSignedInEmail, getViewer } from "@/lib/session";

export default async function NotAuthorised() {
  const signedIn = await getSignedInEmail();
  if (!signedIn) redirect("/login");
  if (await getViewer()) redirect("/");
  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-4 p-6 text-center">
      <div className="text-5xl" aria-hidden>🔒</div>
      <h1 className="text-2xl font-bold">Not authorised</h1>
      <p className="text-stone-600">
        <strong>{signedIn.email}</strong> is not on the committee list. Ask an admin to add you in Settings.
      </p>
      <form
        action={async () => {
          "use server";
          await signOut({ redirectTo: "/login" });
        }}
      >
        <button className="min-h-11 w-full rounded-xl border border-stone-300 bg-white font-medium">Sign in with another account</button>
      </form>
    </main>
  );
}
