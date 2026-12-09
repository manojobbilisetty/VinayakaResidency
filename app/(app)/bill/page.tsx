import { FinalActions } from "@/components/final-actions";
import { MonthSheet, type SheetExpense } from "@/components/month-sheet";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui";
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

  return (
    <>
      <PageHeader title="Bill" society={societyName} month={month} />
      <main className="mx-auto max-w-lg space-y-4 p-4">
        <div className="flex items-center gap-2">
          {bill ? (
            bill.status === "final" ? (
              <span className="rounded-full bg-emerald-100 px-3 py-1 text-sm font-semibold text-emerald-800">
                🔒 Finalized{row?.finalizedAt ? ` ${row.finalizedAt.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" })}` : ""}
                
              </span>
            ) : (
              <span className="rounded-full bg-amber-100 px-3 py-1 text-sm font-semibold text-amber-800">Draft</span>
            )
          ) : (
            <span className="rounded-full bg-stone-200 px-3 py-1 text-sm font-semibold text-stone-700">No bill yet</span>
          )}
        </div>

        {bill?.status === "final" ? (
          <>
        <Card className="grid grid-cols-2 gap-4 tabular">
          <div>
            <p className="text-xs font-semibold uppercase text-sky-700">Water · split by meter</p>
            <p className="text-lg font-bold">{formatPaise(bill?.waterPoolPaise ?? liveWater)}</p>
            <p className="text-sm text-stone-600">
              ÷ {formatNumber(bill?.totalLitres ?? 0)} L = <strong>₹{(bill?.pricePerLitre ?? 0).toFixed(6)}</strong>/L
            </p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase text-violet-700">Common · shared equally</p>
            <p className="text-lg font-bold">{formatPaise(bill?.commonPoolPaise ?? liveCommon)}</p>
            <p className="text-sm text-stone-600">
              ÷ 12 = <strong>₹{((bill?.commonPoolPaise ?? liveCommon) / 1200).toFixed(3)}</strong>
            </p>
          </div>
        </Card>

        {warnings.length > 0 && (
          <Card className="border-amber-300 bg-amber-50">
            <p className="mb-1 font-semibold text-amber-900">⚠️ Check before sending</p>
            <ul className="list-disc space-y-1 pl-5 text-sm text-amber-900">
              {warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          </Card>
        )}

        {(
          <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white shadow-sm">
            <table className="w-full text-right text-xs tabular">
              <thead className="bg-stone-100 text-[10px] uppercase text-stone-600">
                <tr>
                  <th className="sticky left-0 bg-stone-100 py-2 pl-2 pr-1 text-left">Flat</th>
                  <th className="px-1">Litres</th>
                  <th className="px-1">Water</th>
                  <th className="px-1">Common</th>
                  <th className="px-1">Prev</th>
                  <th className="pl-1 pr-2">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {bill.lines.map((l) => (
                  <tr key={l.flatId}>
                    <td className="sticky left-0 bg-white py-2 pl-2 pr-1 text-left font-bold">{l.flatId}</td>
                    <td className="px-1">
                      {formatNumber(l.litres)}
                      <span className="block text-[9px] leading-tight text-stone-400">{l.from !== null ? `${l.from}→${l.to}` : "no reading"}</span>
                    </td>
                    <td className="px-1">{(l.waterPaise / 100).toFixed(2)}</td>
                    <td className="px-1">{(l.commonPaise / 100).toFixed(2)}</td>
                    <td className="px-1">
                      {(l.prevPendingPaise / 100).toFixed(l.prevPendingPaise % 100 ? 2 : 0)}
                      {l.prevPendingOverridden && <span title="Override" className="text-amber-600">*</span>}
                    </td>
                    <td className="pl-1 pr-2 font-bold">{formatNumber(l.total)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-stone-50 font-semibold">
                <tr>
                  <td className="sticky left-0 bg-stone-50 py-2 pl-2 pr-1 text-left">Total</td>
                  <td className="px-1">{formatNumber(bill.totalLitres)}</td>
                  <td className="px-1">{(bill.waterPoolPaise / 100).toFixed(0)}</td>
                  <td className="px-1">{(bill.commonPoolPaise / 100).toFixed(0)}</td>
                  <td className="px-1">{(bill.lines.reduce((s, l) => s + l.prevPendingPaise, 0) / 100).toFixed(0)}</td>
                  <td className="pl-1 pr-2">₹{formatNumber(bill.totalRupees)}</td>
                </tr>
              </tfoot>
            </table>
            {bill.totalRupees * 100 !== bill.exactTotalPaise && (
              <p className="px-3 py-2 text-xs text-stone-500">
                Exact total {formatPaise(bill.exactTotalPaise)}; rounding each flat to the rupee gives ₹{formatNumber(bill.totalRupees)}.
              </p>
            )}
          </div>
        )}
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
