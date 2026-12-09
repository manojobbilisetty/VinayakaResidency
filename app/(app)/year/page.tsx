import { ArrowDownLeft, ArrowUpRight, ChevronLeft, ChevronRight, Scale } from "lucide-react";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { loadAll, resolveMonth } from "@/lib/data";
import { formatPaise } from "@/lib/money";
import { addMonths } from "@/lib/months";
import { gate } from "@/lib/session";
import { yearGrid, type Cell } from "@/lib/year";

const CELL: Record<Cell, string> = {
  paid: "bg-emerald-500",
  part: "bg-amber-400",
  pending: "bg-rose-400",
  none: "border border-dashed border-zinc-200 bg-zinc-50",
};
const LABEL: Record<Cell, string> = { paid: "paid", part: "part paid", pending: "pending", none: "no bill" };
const INITIAL = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];
const kFmt = (paise: number) => (paise === 0 ? "–" : paise >= 100000 ? `${(paise / 100000).toFixed(paise >= 1000000 ? 0 : 1)}k` : String(Math.round(paise / 100)));

export default async function YearPage({ searchParams }: PageProps<"/year">) {
  await gate();
  const all = await loadAll();
  const month = resolveMonth((await searchParams).m, all.ledger);
  const year = Number(month.slice(0, 4));
  const g = yearGrid(year, all.ledger, all.payments, all.expenses);
  const yearIn = g.totals.reduce((s, t) => s + t.inPaise, 0);
  const yearOut = g.totals.reduce((s, t) => s + t.outPaise, 0);
  const billed = g.rows[0]?.cells.filter((c) => c !== "none").length ?? 0;

  return (
    <>
      <PageHeader title="Year" society={all.settings.societyName} />
      <main className="mx-auto max-w-lg space-y-4 p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center rounded-full border border-zinc-200 bg-white p-0.5">
            <Link href={`/year?m=${addMonths(month, -12)}`} className="flex size-9 items-center justify-center rounded-full text-zinc-600 active:bg-zinc-100" aria-label={`Year ${year - 1}`}>
              <ChevronLeft size={18} />
            </Link>
            <span className="min-w-14 text-center font-bold tabular">{year}</span>
            <Link href={`/year?m=${addMonths(month, 12)}`} className="flex size-9 items-center justify-center rounded-full text-zinc-600 active:bg-zinc-100" aria-label={`Year ${year + 1}`}>
              <ChevronRight size={18} />
            </Link>
          </div>
          <p className="text-sm text-zinc-500">{billed} months billed</p>
        </div>

        <div className="grid grid-cols-3 gap-2 tabular">
          <Stat icon={<ArrowDownLeft size={15} />} label="In" value={formatPaise(yearIn)} tone="text-emerald-700 bg-emerald-50" />
          <Stat icon={<ArrowUpRight size={15} />} label="Out" value={formatPaise(yearOut)} tone="text-rose-700 bg-rose-50" />
          <Stat icon={<Scale size={15} />} label="Net" value={formatPaise(yearIn - yearOut)} tone="text-zinc-700 bg-zinc-100" />
        </div>

        <section className="overflow-hidden rounded-3xl border border-zinc-200/80 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[22rem] border-separate border-spacing-[3px] p-2 text-center text-[11px] tabular">
              <thead>
                <tr>
                  <th className="sticky left-0 z-10 bg-white" />
                  {g.months.map((m, i) => (
                    <th key={m} className="p-0 font-semibold">
                      <Link href={`/?m=${m}`} className={`block rounded-md py-1 ${m === month ? "bg-zinc-900 text-white" : "text-zinc-400"}`}>
                        {INITIAL[i]}
                      </Link>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {g.rows.map((r) => (
                  <tr key={r.flatId}>
                    <th className="sticky left-0 z-10 bg-white pr-1 text-left text-xs font-bold text-zinc-700">{r.flatId}</th>
                    {r.cells.map((c, i) => (
                      <td key={i} className="p-0">
                        <Link href={`/?m=${g.months[i]}`} className={`block aspect-square min-w-5 rounded-md transition active:scale-90 ${CELL[c]}`} title={`${r.flatId} · ${g.months[i]}: ${LABEL[c]}`} aria-label={`${r.flatId} ${g.months[i]} ${LABEL[c]}`} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th className="sticky left-0 z-10 bg-white pt-2 text-left text-[10px] font-bold uppercase text-emerald-700">In</th>
                  {g.totals.map((t) => (
                    <td key={t.month} className="pt-2 text-[10px] font-semibold text-emerald-700">
                      {kFmt(t.inPaise)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <th className="sticky left-0 z-10 bg-white text-left text-[10px] font-bold uppercase text-rose-700">Out</th>
                  {g.totals.map((t) => (
                    <td key={t.month} className="text-[10px] font-semibold text-rose-700">
                      {kFmt(t.outPaise)}
                    </td>
                  ))}
                </tr>
              </tfoot>
            </table>
          </div>
          <div className="flex flex-wrap justify-center gap-x-4 gap-y-1 border-t border-zinc-100 px-3 py-2.5 text-xs text-zinc-500">
            {(["paid", "part", "pending", "none"] as Cell[]).map((c) => (
              <span key={c} className="flex items-center gap-1.5">
                <span className={`size-3 rounded ${CELL[c]}`} /> {LABEL[c][0].toUpperCase() + LABEL[c].slice(1)}
              </span>
            ))}
          </div>
        </section>
        <p className="px-1 text-xs text-zinc-500">Tap any month to open it. In = payments against that month&apos;s bill; Out = expenses booked to it.</p>
      </main>
    </>
  );
}

function Stat({ icon, label, value, tone }: { icon: React.ReactNode; label: string; value: string; tone: string }) {
  return (
    <div className="rounded-2xl border border-zinc-200/80 bg-white p-3">
      <span className={`inline-flex size-7 items-center justify-center rounded-full ${tone}`}>{icon}</span>
      <p className="mt-1.5 text-[11px] font-medium text-zinc-500">{label}</p>
      <p className="truncate text-sm font-bold">{value}</p>
    </div>
  );
}
