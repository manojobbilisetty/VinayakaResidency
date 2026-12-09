import { ChevronRight, Download, FileSpreadsheet, History, LogOut, Settings } from "lucide-react";
import Link from "next/link";
import { signOut } from "@/auth";
import { PageHeader } from "@/components/page-header";
import { btn, Card } from "@/components/ui";
import { getSettings, loadAll, resolveMonth } from "@/lib/data";
import { monthLabel } from "@/lib/months";
import { gate } from "@/lib/session";

const item = "flex min-h-16 items-center gap-3 px-4 font-medium active:bg-zinc-50";
const ico = "flex size-9 items-center justify-center rounded-xl";

export default async function MorePage({ searchParams }: PageProps<"/more">) {
  const viewer = await gate();
  const all = await loadAll();
  const month = resolveMonth((await searchParams).m, all.ledger);
  const settings = await getSettings();
  return (
    <>
      <PageHeader title="More" society={settings.societyName} back={`/?m=${month}`} />
      <main className="mx-auto max-w-lg space-y-4 p-4">
        <ul className="divide-y divide-zinc-100 overflow-hidden rounded-3xl border border-zinc-200/80 bg-white">
          <li>
            <Link href={`/settings?m=${month}`} className={item}>
              <span className={`${ico} bg-zinc-100 text-zinc-700`}><Settings size={18} /></span>
              <span className="flex-1">Settings &amp; resident link</span>
              <ChevronRight size={16} className="text-zinc-300" />
            </Link>
          </li>
          <li>
            <Link href="/trash" className={item}>
              <span className={`${ico} bg-zinc-100 text-zinc-700`}><History size={18} /></span>
              <span className="flex-1">Trash &amp; history</span>
              <ChevronRight size={16} className="text-zinc-300" />
            </Link>
          </li>
        </ul>
        <ul className="divide-y divide-zinc-100 overflow-hidden rounded-3xl border border-zinc-200/80 bg-white">
          <li>
            <a href={`/api/export/excel?m=${month}`} className={item}>
              <span className={`${ico} bg-emerald-50 text-emerald-700`}><FileSpreadsheet size={18} /></span>
              <span className="flex-1">Download Excel · {monthLabel(month)}</span>
              <Download size={16} className="text-zinc-400" />
            </a>
          </li>
          <li>
            <a href="/api/export/json" className={item}>
              <span className={`${ico} bg-sky-50 text-sky-700`}><Download size={18} /></span>
              <span className="flex-1">Full backup (JSON)</span>
              <Download size={16} className="text-zinc-400" />
            </a>
          </li>
        </ul>
        <Card className="flex items-center justify-between gap-3 text-sm text-zinc-600">
          <span>
            Signed in as <strong className="text-zinc-900">{viewer.user}</strong>
          </span>
          <form
            action={async () => {
              "use server";
              await signOut({ redirectTo: "/login" });
            }}
          >
            <button className={`${btn.secondary} min-h-10 shrink-0 whitespace-nowrap text-sm`}>
              <LogOut size={15} /> Sign out
            </button>
          </form>
        </Card>
      </main>
    </>
  );
}
