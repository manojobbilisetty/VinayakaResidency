import { ChevronLeft, ChevronRight, Lock, LockOpen } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { RateCards, ResidentFlats, type ResidentRow } from "@/components/resident";
import { CopyButton, Progress, btn } from "@/components/ui";
import { categoryLabel, isWaterCategory } from "@/lib/constants";
import { loadAll, summariseMonth } from "@/lib/data";
import { formatNumber, formatPaise, toPaise } from "@/lib/money";
import { isMonth, monthLabel } from "@/lib/months";
import { tokenMatches } from "@/lib/resident";

export const metadata = { title: "Maintenance – residents", referrer: "no-referrer" as const };

/** Public, read-only view for residents. No names, no phone numbers, no editing. */
export default async function ResidentPage({ params, searchParams }: PageProps<"/r/[token]">) {
  const { token } = await params;
  const all = await loadAll();
  if (!tokenMatches(token, all.settings.residentToken)) notFound();

  const months = [...all.ledger.keys()].sort();
  const asked = (await searchParams).m;
  const month = typeof asked === "string" && isMonth(asked) && all.ledger.has(asked) ? asked : months.at(-1);
  const { societyName, upiNumber, upiId } = all.settings;

  if (!month) {
    return (
      <main className="mx-auto max-w-lg p-6 text-center">
        <h1 className="text-xl font-bold">{societyName}</h1>
        <p className="mt-2 text-zinc-600">No bills yet.</p>
      </main>
    );
  }
  const s = summariseMonth(all, month);
  const bill = s.bill!;
  const i = months.indexOf(month);
  const prev = months[i - 1];
  const next = months[i + 1];
  const byCat = new Map<string, number>();
  for (const e of s.expenses) byCat.set(e.category, (byCat.get(e.category) ?? 0) + toPaise(e.amount));
  const rows: ResidentRow[] = s.rows.map((r) => ({
    flatId: r.flat.id,
    litres: r.line?.litres ?? 0,
    waterPaise: r.line?.waterPaise ?? 0,
    commonPaise: r.line?.commonPaise ?? 0,
    prevPendingPaise: r.line?.prevPendingPaise ?? 0,
    total: r.line?.total ?? 0,
    duePaise: r.duePaise,
    status: r.status,
    lastPaidOn: r.lastPaidOn,
  }));

  return (
    <main className="mx-auto max-w-lg space-y-4 p-4 pb-12">
      <header className="flex items-center justify-between pt-2">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-600">{societyName}</p>
          <h1 className="text-xl font-bold tracking-tight">Maintenance</h1>
        </div>
        <div className="flex items-center rounded-full border border-zinc-200 bg-white p-0.5">
          {prev ? (
            <Link href={`?m=${prev}`} className="flex size-9 items-center justify-center rounded-full text-zinc-600 active:bg-zinc-100" aria-label="Previous month">
              <ChevronLeft size={18} />
            </Link>
          ) : (
            <span className="size-9" />
          )}
          <span className="min-w-[4.75rem] text-center text-sm font-semibold tabular">{monthLabel(month)}</span>
          {next ? (
            <Link href={`?m=${next}`} className="flex size-9 items-center justify-center rounded-full text-zinc-600 active:bg-zinc-100" aria-label="Next month">
              <ChevronRight size={18} />
            </Link>
          ) : (
            <span className="size-9" />
          )}
        </div>
      </header>

      <section className="relative overflow-hidden rounded-3xl bg-zinc-900 p-5 text-white tabular">
        <div className="absolute -right-10 -top-10 size-40 rounded-full bg-amber-400/20 blur-2xl" />
        <div className="flex items-start justify-between">
          <p className="text-xs font-medium uppercase tracking-wider text-zinc-400">{monthLabel(month, true)} bill</p>
          {bill.status === "final" ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/15 px-2 py-0.5 text-xs font-semibold text-emerald-300"><Lock size={12} /> Final</span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/15 px-2 py-0.5 text-xs font-semibold text-amber-300"><LockOpen size={12} /> Draft</span>
          )}
        </div>
        <p className="mt-1 text-4xl font-bold tracking-tight">₹{formatNumber(bill.totalRupees)}</p>
        <div className="mt-4 space-y-1.5">
          <Progress value={s.collectedPaise} max={s.collectedPaise + s.toCollectPaise} className="bg-emerald-400" />
          <p className="flex justify-between text-xs text-zinc-400">
            <span>
              <strong className="text-white">{s.paidCount}</strong> of 12 flats paid
            </span>
            <span>{formatPaise(s.collectedPaise)} collected</span>
          </p>
        </div>
      </section>

      <RateCards waterPaise={bill.waterPoolPaise} litres={bill.totalLitres} rate={bill.pricePerLitre} commonPaise={bill.commonPoolPaise} perFlat={bill.commonPerFlat} />

      <h2 className="px-1 pt-1 text-sm font-semibold text-zinc-500">Find your flat · tap to see details and pay</h2>
      <ResidentFlats rows={rows} month={month} society={societyName} upiId={upiId} upiNumber={upiNumber} />

      <section className="space-y-3 rounded-3xl border border-amber-200 bg-amber-50 p-4">
        <p className="text-sm text-amber-900">
          Pay by PhonePe / GPay to <strong className="tabular">{upiNumber}</strong>
          {upiId && (
            <>
              {" "}or UPI ID <strong>{upiId}</strong>
            </>
          )}
          , then share the screenshot in the group.
        </p>
        <div className="grid grid-cols-2 gap-2">
          <CopyButton label="Copy number" text={upiNumber} className={`${btn.secondary} ${upiId ? "" : "col-span-2"}`} />
          {upiId && <CopyButton label="Copy UPI ID" text={upiId} className={btn.secondary} />}
        </div>
      </section>

      <details className="group rounded-3xl border border-zinc-200/80 bg-white">
        <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between px-4 font-semibold [&::-webkit-details-marker]:hidden">
          Where the money went
          <ChevronRight size={16} className="text-zinc-300 transition group-open:rotate-90" />
        </summary>
        <div className="space-y-1 px-4 pb-4 text-sm tabular">
          {[...byCat.entries()].map(([c, v]) => (
            <p key={c} className="flex justify-between">
              <span>
                {categoryLabel(c)} <span className="text-xs text-zinc-400">{isWaterCategory(c) ? "by meter" : "shared"}</span>
              </span>
              <span>{formatPaise(v)}</span>
            </p>
          ))}
          <p className="flex justify-between border-t border-zinc-100 pt-2 font-semibold">
            <span>Expenses</span>
            <span>{formatPaise(s.spentPaise)}</span>
          </p>
          <p className="flex justify-between">
            <span>Collected so far</span>
            <span className="text-emerald-700">{formatPaise(s.collectedPaise)}</span>
          </p>
          <p className="flex justify-between border-t border-zinc-100 pt-2 text-base font-semibold">
            <span>Balance in hand</span>
            <span>{formatPaise(all.balancePaise)}</span>
          </p>
        </div>
      </details>
    </main>
  );
}
