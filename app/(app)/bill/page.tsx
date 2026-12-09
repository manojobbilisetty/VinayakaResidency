import { FinalActions } from "@/components/final-actions";
import { MonthSheet, type SheetExpense } from "@/components/month-sheet";
import { PageHeader } from "@/components/page-header";
import { AlertTriangle, Lock, LockOpen } from "lucide-react";
import { SHEET_CATEGORIES, isWaterCategory } from "@/lib/constants";
import { loadAll, pendingForMonth, readingFormRows, resolveMonth } from "@/lib/data";
import { formatNumber, formatPaise, toPaise } from "@/lib/money";
import { monthLabel } from "@/lib/months";
import { gate } from "@/lib/session";
import { billText } from "@/lib/whatsapp";

export default async function BillPage({ searchParams }: PageProps<"/bill">) {
  await gate();
  const all = await loadAll();
  const month = resolveMonth((await searchParams).m, all.ledger);
  const bill = all.ledger.get(month) ?? null;
  const row = all.bills.find((b) => b.month === month);
  const monthExpenses = all.expenses.filter((e) => e.month === month);
  const liveWater = monthExpenses.filter((e) => isWaterCategory(e.category)).reduce((s, e) => s + toPaise(e.amount), 0);
  const liveCommon = monthExpenses.filter((e) => !isWaterCategory(e.category)).reduce((s, e) => s + toPaise(e.amount), 0);
  const { societyName, upiNumber } = all.settings;

  const warnings = [...(bill?.warnings ?? [])];
  if (bill?.status === "final" && (liveWater !== bill.waterPoolPaise || liveCommon !== bill.commonPoolPaise)) {
    warnings.unshift(
      `Expenses for ${monthLabel(month)} changed after finalizing (frozen: ${formatPaise(bill.waterPoolPaise + bill.commonPoolPaise)}, now: ${formatPaise(liveWater + liveCommon)}). The bill stays frozen; reopen and finalize again to update it.`,
    );
  }
  const pending = pendingForMonth(all, month);
  const sheetRows = readingFormRows(all.readings, month).map((r) => ({ ...r, pendingPaise: pending.get(r.flatId) ?? 0 }));
  const sheetExpenses: SheetExpense[] = SHEET_CATEGORIES.map((category) => {
    const rows = monthExpenses.filter((e) => e.category === category);
    return { category, label: category, paise: rows.reduce((t, e) => t + toPaise(e.amount), 0), editable: rows.length <= 1, entries: rows.length };
  });
  const extraMap = new Map<string, number>();
  for (const e of monthExpenses) if (!(SHEET_CATEGORIES as readonly string[]).includes(e.category)) extraMap.set(e.category, (extraMap.get(e.category) ?? 0) + toPaise(e.amount));
  const extraExpenses = [...extraMap].map(([category, paise]) => ({ category, paise }));
  const text = bill ? billText(societyName, upiNumber, bill) : null;

  const finalizedOn = row?.finalizedAt?.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

  return (
    <>
      <PageHeader title="Bill" society={societyName} month={month} />
      <main className="mx-auto max-w-lg space-y-4 p-4">
        <div className="flex items-center justify-between">
          {bill?.status === "final" ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-sm font-semibold text-emerald-700 ring-1 ring-emerald-200">
              <Lock size={14} /> Finalized{finalizedOn ? ` · ${finalizedOn}` : ""}
            </span>
          ) : bill ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-sm font-semibold text-amber-700 ring-1 ring-amber-200">
              <LockOpen size={14} /> Draft
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-zinc-200/70 px-3 py-1 text-sm font-semibold text-zinc-600">New month</span>
          )}
        </div>

        {bill?.status === "final" ? (
          <>
            <section className="relative overflow-hidden rounded-3xl bg-zinc-900 p-5 text-white tabular">
              <div className="absolute -right-10 -top-10 size-40 rounded-full bg-emerald-400/20 blur-2xl" />
              <p className="text-xs font-medium uppercase tracking-wider text-zinc-400">Total · {monthLabel(month)}</p>
              <p className="mt-1 text-4xl font-bold tracking-tight">₹{formatNumber(bill.totalRupees)}</p>
              <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-xl bg-white/10 px-3 py-2">
                  <p className="text-[10px] uppercase tracking-wide text-sky-300">Water · by meter</p>
                  <p className="font-semibold">{formatPaise(bill.waterPoolPaise)}</p>
                  <p className="text-zinc-400">÷ {formatNumber(bill.totalLitres)} L = ₹{bill.pricePerLitre.toFixed(6)}/L</p>
                </div>
                <div className="rounded-xl bg-white/10 px-3 py-2">
                  <p className="text-[10px] uppercase tracking-wide text-violet-300">Common · equal</p>
                  <p className="font-semibold">{formatPaise(bill.commonPoolPaise)}</p>
                  <p className="text-zinc-400">÷ 12 = ₹{bill.commonPerFlat.toLocaleString("en-IN", { minimumFractionDigits: 3, maximumFractionDigits: 3 })}</p>
                </div>
              </div>
              {bill.totalRupees * 100 !== bill.exactTotalPaise && (
                <p className="mt-3 text-[11px] text-zinc-400">Exact {formatPaise(bill.exactTotalPaise)}; each flat is rounded to the rupee.</p>
              )}
            </section>

            {warnings.length > 0 && (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                <p className="mb-1 flex items-center gap-1.5 font-semibold">
                  <AlertTriangle size={16} /> Check before sending
                </p>
                <ul className="list-disc space-y-1 pl-5">
                  {warnings.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
              </div>
            )}

            <section className="overflow-hidden rounded-2xl border border-zinc-200/80 bg-white">
              <table className="w-full text-right text-sm tabular">
                <thead className="text-[10px] uppercase tracking-wide text-zinc-400">
                  <tr>
                    <th className="py-2.5 pl-4 text-left font-semibold">Flat</th>
                    <th className="px-1 font-semibold">Litres</th>
                    <th className="px-1 font-semibold">Water</th>
                    <th className="px-1 font-semibold">Prev</th>
                    <th className="pr-4 font-semibold">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {bill.lines.map((l) => (
                    <tr key={l.flatId}>
                      <td className="py-2.5 pl-4 text-left font-bold">{l.flatId}</td>
                      <td className="px-1 text-zinc-500">{formatNumber(l.litres)}</td>
                      <td className="px-1 text-zinc-500">{formatNumber(Math.round(l.waterPaise / 100))}</td>
                      <td className="px-1 text-zinc-500">
                        {l.prevPendingPaise ? formatNumber(Math.round(l.prevPendingPaise / 100)) : "–"}
                        {l.prevPendingOverridden && <span className="text-amber-600">*</span>}
                      </td>
                      <td className="pr-4 font-bold">₹{formatNumber(l.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="border-t border-zinc-100 px-4 py-2 text-xs text-zinc-500">Every flat also pays common ₹{bill.commonPerFlat.toLocaleString("en-IN", { minimumFractionDigits: 3, maximumFractionDigits: 3 })}.</p>
            </section>
            <FinalActions month={month} society={societyName} billText={text!} />
          </>
        ) : (
          <MonthSheet
            month={month}
            hasBill={!!bill}
            rows={sheetRows}
            sheetExpenses={sheetExpenses}
            extraExpenses={extraExpenses}
            society={societyName}
            billText={text}
          />
        )}
      </main>
    </>
  );
}
