import { redirect } from "next/navigation";
import { signIn } from "@/auth";
import { getSignedInEmail, getViewer } from "@/lib/session";

export default async function LoginPage() {
  if (await getSignedInEmail()) redirect((await getViewer()) ? "/" : "/not-authorised");
  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-6 p-6">
      <div className="text-center">
        <div className="text-5xl" aria-hidden>🏢</div>
        <h1 className="mt-3 text-2xl font-bold">Vinayaka Residency</h1>
        <p className="mt-1 text-stone-600">Maintenance – committee sign in</p>
      </div>
      <form
        action={async () => {
          "use server";
          await signIn("google", { redirectTo: "/" });
        }}
      >
        <button className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white font-semibold shadow-sm active:bg-stone-50">
          <span aria-hidden>G</span> Sign in with Google
        </button>
      </form>
      <p className="text-center text-sm text-stone-500">Residents: use the link shared in the WhatsApp group.</p>
    </main>
  );
}
