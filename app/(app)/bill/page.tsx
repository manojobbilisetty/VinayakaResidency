import { FinalActions } from "@/components/final-actions";
import { BillSummary, FlatAmounts, MonthSheet, type SheetExpense } from "@/components/month-sheet";
import { PageHeader } from "@/components/page-header";
import { AlertTriangle, Lock, LockOpen } from "lucide-react";
import { SHEET_CATEGORIES, isWaterCategory } from "@/lib/constants";
import { loadAll, pendingForMonth, readingFormRows, resolveMonth } from "@/lib/data";
import { formatPaise, toPaise } from "@/lib/money";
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
            <BillSummary month={month} bill={bill} carried={bill.lines.reduce((t, l) => t + l.prevPendingPaise, 0)} />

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

            <FlatAmounts lines={bill.lines} />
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
