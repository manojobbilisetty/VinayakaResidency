import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { loadAll, resolveMonth } from "@/lib/data";
import { formatPaise } from "@/lib/money";
import { addMonths } from "@/lib/months";
import { gate } from "@/lib/session";
import { yearGrid, type Cell } from "@/lib/year";

const CELL: Record<Cell, string> = {
  paid: "bg-amber-400",
  part: "bg-[linear-gradient(to_top,#fbbf24_50%,#57534e_50%)]",
  pending: "bg-stone-600",
  none: "bg-stone-100 border border-dashed border-stone-300",
};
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
  return (
    <>
      <PageHeader title={`Year ${year}`} society={all.settings.societyName} />
      <main className="mx-auto max-w-lg space-y-4 p-4">
        <div className="flex items-center justify-between">
          <Link href={`/year?m=${addMonths(month, -12)}`} className="flex min-h-11 items-center rounded-xl px-3 text-stone-700 active:bg-stone-100">
            ‹ {year - 1}
          </Link>
          <span className="text-lg font-bold">{year}</span>
          <Link href={`/year?m=${addMonths(month, 12)}`} className="flex min-h-11 items-center rounded-xl px-3 text-stone-700 active:bg-stone-100">
            {year + 1} ›
          </Link>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-2 shadow-sm">
          <div className="grid grid-cols-[2.25rem_repeat(12,minmax(0,1fr))] gap-1 text-center text-[11px]">
            <span />
            {g.months.map((m, i) => (
              <Link key={m} href={`/?m=${m}`} className={`py-1 font-semibold ${m === month ? "rounded bg-amber-100 text-amber-900" : "text-stone-500"}`}>
                {INITIAL[i]}
              </Link>
            ))}
            {g.rows.map((r) => (
              <div key={r.flatId} className="contents">
                <span className="self-center text-left font-bold text-stone-700">{r.flatId}</span>
                {r.cells.map((c, i) => (
                  <span key={i} className={`aspect-square rounded ${CELL[c]}`} title={`${r.flatId} ${g.months[i]}: ${c === "none" ? "no bill" : c}`} />
                ))}
              </div>
            ))}
            <span className="mt-2 self-center text-left font-semibold text-emerald-700">In</span>
            {g.totals.map((t) => (
              <span key={t.month} className="mt-2 text-[10px] font-medium text-emerald-700 tabular">
                {kFmt(t.inPaise)}
              </span>
            ))}
            <span className="self-center text-left font-semibold text-red-700">Out</span>
            {g.totals.map((t) => (
              <span key={t.month} className="text-[10px] font-medium text-red-700 tabular">
                {kFmt(t.outPaise)}
              </span>
            ))}
          </div>
        </div>

        <div className="flex justify-center gap-4 text-xs text-stone-600">
          <span className="flex items-center gap-1"><span className={`size-3 rounded ${CELL.paid}`} /> Paid</span>
          <span className="flex items-center gap-1"><span className={`size-3 rounded ${CELL.part}`} /> Part</span>
          <span className="flex items-center gap-1"><span className={`size-3 rounded ${CELL.pending}`} /> Pending</span>
          <span className="flex items-center gap-1"><span className={`size-3 rounded ${CELL.none}`} /> No bill</span>
        </div>

        <div className="grid grid-cols-2 gap-3 tabular">
          <div className="rounded-2xl border border-stone-200 bg-white p-3">
            <p className="text-xs text-stone-500">In · {year}</p>
            <p className="text-lg font-bold text-emerald-700">{formatPaise(yearIn)}</p>
          </div>
          <div className="rounded-2xl border border-stone-200 bg-white p-3">
            <p className="text-xs text-stone-500">Out · {year}</p>
            <p className="text-lg font-bold text-red-700">{formatPaise(yearOut)}</p>
          </div>
        </div>
        <p className="text-xs text-stone-500">In = payments against each month&apos;s bill. Out = expenses booked to that month.</p>
      </main>
    </>
  );
}
