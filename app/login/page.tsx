import { Building2 } from "lucide-react";
import { AuthError } from "next-auth";
import { redirect } from "next/navigation";
import { signIn } from "@/auth";
import { getViewer } from "@/lib/session";

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  if (await getViewer()) redirect("/");
  const failed = (await searchParams).error !== undefined;
  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-6 p-6">
      <div className="text-center">
        <div className="mx-auto flex size-16 items-center justify-center rounded-3xl bg-zinc-900 text-amber-300 shadow-lg" aria-hidden>
          <Building2 size={30} />
        </div>
        <h1 className="mt-3 text-2xl font-bold">Vinayaka Residency</h1>
        <p className="mt-1 text-zinc-600">Maintenance – committee sign in</p>
      </div>
      <form
        className="space-y-3"
        action={async (formData: FormData) => {
          "use server";
          try {
            await signIn("credentials", {
              username: formData.get("username"),
              password: formData.get("password"),
              redirectTo: "/",
            });
          } catch (e) {
            if (e instanceof AuthError) redirect("/login?error=1");
            throw e;
          }
        }}
      >
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-zinc-700">Username</span>
          <input name="username" autoComplete="username" autoCapitalize="none" required className="min-h-12 w-full rounded-xl border border-zinc-300 bg-white px-3 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-200" />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-zinc-700">Password</span>
          <input name="password" type="password" autoComplete="current-password" required className="min-h-12 w-full rounded-xl border border-zinc-300 bg-white px-3 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-200" />
        </label>
        {failed && (
          <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">
            Wrong username or password.
          </p>
        )}
        <button className="min-h-12 w-full rounded-2xl bg-zinc-900 font-semibold text-white shadow-sm transition active:scale-[0.97]">Sign in</button>
      </form>
      <p className="text-center text-sm text-zinc-500">Residents: use the link shared in the WhatsApp group.</p>
    </main>
  );
}
