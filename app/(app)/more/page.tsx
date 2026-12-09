import Link from "next/link";
import { signOut } from "@/auth";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui";
import { getSettings, loadAll, resolveMonth } from "@/lib/data";
import { monthLabel } from "@/lib/months";
import { gate } from "@/lib/session";

const item = "flex min-h-14 items-center justify-between rounded-2xl border border-stone-200 bg-white px-4 font-medium shadow-sm active:bg-stone-50";

export default async function MorePage({ searchParams }: PageProps<"/more">) {
  const viewer = await gate();
  const all = await loadAll();
  const month = resolveMonth((await searchParams).m, all.ledger);
  const settings = await getSettings();
  return (
    <>
      <PageHeader title="More" society={settings.societyName} />
      <main className="mx-auto max-w-lg space-y-3 p-4">
        <Link href="/trash" className={item}>
          🗑️ Trash &amp; history <span aria-hidden>›</span>
        </Link>
        {viewer.role === "admin" && (
          <Link href="/settings" className={item}>
            ⚙️ Settings &amp; members <span aria-hidden>›</span>
          </Link>
        )}
        <a href={`/api/export/excel?m=${month}`} className={item}>
          📊 Download Excel ({monthLabel(month)}) <span aria-hidden>↓</span>
        </a>
        <a href="/api/export/json" className={item}>
          💾 Download full backup (JSON) <span aria-hidden>↓</span>
        </a>
        <Card className="text-sm text-stone-600">
          Signed in as <strong>{viewer.email}</strong> ({viewer.role})
          <form
            className="mt-3"
            action={async () => {
              "use server";
              await signOut({ redirectTo: "/login" });
            }}
          >
            <button className="min-h-11 w-full rounded-xl border border-stone-300 bg-white font-medium">Sign out</button>
          </form>
        </Card>
      </main>
    </>
  );
}
