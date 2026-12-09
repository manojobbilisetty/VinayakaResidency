"use client";

import { useMemo, useState } from "react";
import { finalizeBill, saveMonthSheet } from "@/app/actions";
import { computeBill } from "@/lib/billing";
import { categoryLabel, isWaterCategory } from "@/lib/constants";
import { formatNumber, formatPaise, paiseToString, toPaise } from "@/lib/money";
import { monthLabel } from "@/lib/months";
import { BillShare } from "./bill-share";
import { btn, Card, input, ResultNote, useAction } from "./ui";

export interface SheetRow {
  flatId: string;
  from: number | null;
  to: number | null;
  override: string | null;
  fromAutoFilled: boolean;
  /** Computed carry-over from last month, in paise. */
  pendingPaise: number;
}
export interface SheetExpense {
  category: string;
  label: string;
  /** Current total for the month, in paise. */
  paise: number;
  /** false when the month has several entries for this line (edit on Spend). */
  editable: boolean;
  entries: number;
}


const amountText = (paise: number) => (paise === 0 ? "" : paiseToString(paise).replace(/\.00$/, ""));
const safePaise = (s: string) => {
  try {
    return Math.max(0, toPaise(s));
  } catch {
    return 0;
  }
};

export function MonthSheet({
  month,
  hasBill,
  rows,
  sheetExpenses,
  extraExpenses,
  society,
  billText,
}: {
  month: string;
  hasBill: boolean;
  rows: SheetRow[];
  sheetExpenses: SheetExpense[];
  extraExpenses: { category: string; paise: number }[];
  society: string;
  billText: string | null;
}) {
  const initialReadings = rows.map((r) => ({ flatId: r.flatId, from: r.from?.toString() ?? "", to: r.to?.toString() ?? "", override: r.override?.replace(/\.00$/, "") ?? "" }));
  const initialExp = sheetExpenses.map((e) => amountText(e.paise));
  const [readings, setReadings] = useState(initialReadings);
  const [exp, setExp] = useState(initialExp);
  const [showPending, setShowPending] = useState(rows.some((r) => r.override !== null));
  const save = useAction();
  const fin = useAction();

  const dirty = JSON.stringify(readings) !== JSON.stringify(initialReadings) || JSON.stringify(exp) !== JSON.stringify(initialExp);

  const setR = (i: number, k: "from" | "to" | "override", v: string) => setReadings((s) => s.map((r, j) => (j === i ? { ...r, [k]: v } : r)));

  const bill = useMemo(() => {
    const num = (s: string) => (/^\d+$/.test(s.trim()) ? Number(s) : null);
    return computeBill({
      flats: readings.map((r, i) => ({
        flatId: r.flatId,
        from: num(r.from),
        to: num(r.to),
        prevPendingPaise: rows[i].pendingPaise,
        prevPendingOverridePaise: r.override.trim() === "" ? null : safePaise(r.override),
      })),
      expenses: [
        ...sheetExpenses.map((e, i) => ({ category: e.category, amount: paiseToString(e.editable ? safePaise(exp[i]) : e.paise) })),
        ...extraExpenses.map((e) => ({ category: e.category, amount: paiseToString(e.paise) })),
      ],
    });
  }, [readings, exp, rows, sheetExpenses, extraExpenses]);

  const water = sheetExpenses.map((e, i) => ({ e, i })).filter(({ e }) => isWaterCategory(e.category));
  const common = sheetExpenses.map((e, i) => ({ e, i })).filter(({ e }) => !isWaterCategory(e.category));
  const extraWater = extraExpenses.filter((e) => isWaterCategory(e.category));
  const extraCommon = extraExpenses.filter((e) => !isWaterCategory(e.category));

  const expenseInput = ({ e, i }: { e: SheetExpense; i: number }) => (
    <label key={e.category} className="flex items-center justify-between gap-3 py-1">
      <span className="text-sm">
        {categoryLabel(e.category)}
        {!e.editable && <span className="block text-xs text-stone-500">{e.entries} entries · edit in Spend</span>}
      </span>
      <input
        className={`${input} w-32 text-right tabular ${e.editable ? "" : "bg-stone-100 text-stone-500"}`}
        inputMode="decimal"
        placeholder="0"
        value={e.editable ? exp[i] : amountText(e.paise)}
        readOnly={!e.editable}
        onChange={(ev) => setExp((s) => s.map((x, j) => (j === i ? ev.target.value : x)))}
        aria-label={categoryLabel(e.category)}
      />
    </label>
  );

  return (
    <div className="space-y-4">
      {/* 1. Meter readings */}
      <Card className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">1 · Meter readings</h2>
          <button type="button" className="text-sm text-amber-800 underline" onClick={() => setShowPending((s) => !s)}>
            {showPending ? "Hide pending" : "Edit pending"}
          </button>
        </div>
        <p className="text-xs text-stone-500">&ldquo;From&rdquo; comes from last month&apos;s &ldquo;To&rdquo;. Just fill in &ldquo;To&rdquo;.</p>
        <div className={`grid items-start gap-x-2 gap-y-2 text-sm ${showPending ? "grid-cols-[2.25rem_1fr_1fr_4.5rem]" : "grid-cols-[2.25rem_1fr_1fr]"}`}>
          <span className="text-xs font-semibold text-stone-500">Flat</span>
          <span className="text-xs font-semibold text-stone-500">From</span>
          <span className="text-xs font-semibold text-stone-500">To</span>
          {showPending && <span className="text-xs font-semibold text-stone-500">Pending ₹</span>}
          {readings.map((r, i) => {
            const litres = r.from !== "" && r.to !== "" ? Number(r.to) - Number(r.from) : null;
            const bad = litres !== null && (Number.isNaN(litres) || litres < 0);
            return (
              <div key={r.flatId} className="contents">
                <span className="pt-3 font-bold">{r.flatId}</span>
                <input className={`${input} px-2 tabular ${rows[i].fromAutoFilled && r.from === initialReadings[i].from ? "bg-stone-50 text-stone-600" : ""}`} inputMode="numeric" value={r.from} onChange={(e) => setR(i, "from", e.target.value)} aria-label={`${r.flatId} from`} />
                <div>
                  <input className={`${input} px-2 tabular ${bad ? "border-red-500 ring-2 ring-red-200" : ""}`} inputMode="numeric" value={r.to} onChange={(e) => setR(i, "to", e.target.value)} aria-label={`${r.flatId} to`} />
                  <span className={`block h-4 text-[11px] ${bad ? "text-red-700" : "text-stone-500"}`}>{litres === null ? "" : bad ? "To is less than From" : `${formatNumber(litres)} L`}</span>
                </div>
                {showPending && (
                  <input
                    className={`${input} px-2 tabular`}
                    inputMode="decimal"
                    value={r.override}
                    placeholder={String(rows[i].pendingPaise / 100)}
                    onChange={(e) => setR(i, "override", e.target.value)}
                    aria-label={`${r.flatId} previous pending`}
                  />
                )}
              </div>
            );
          })}
        </div>
        {showPending && <p className="text-xs text-stone-500">Pending fills itself from last month&apos;s unpaid amount. Type a number only to change it.</p>}
      </Card>

      {/* 2. Expenses */}
      <Card className="space-y-4">
        <h2 className="font-semibold">2 · Expenses for {monthLabel(month)}</h2>
        <div>
          <p className="mb-1 text-xs font-semibold uppercase text-sky-700">Water · split by meter</p>
          {water.map(expenseInput)}
          {extraWater.map((e) => (
            <p key={e.category} className="flex justify-between py-1 text-sm text-stone-600">
              <span>{e.category} <span className="text-xs">(from Spend)</span></span>
              <span className="tabular">{formatPaise(e.paise)}</span>
            </p>
          ))}
          <div className="mt-1 flex justify-between rounded-lg bg-sky-50 px-2 py-1.5 text-sm tabular">
            <span>Total {formatPaise(bill.waterPoolPaise)} ÷ {formatNumber(bill.totalLitres)} L</span>
            <strong>₹{bill.pricePerLitre.toFixed(6)}/L</strong>
          </div>
        </div>
        <div>
          <p className="mb-1 text-xs font-semibold uppercase text-violet-700">Common · shared by 12 flats</p>
          {common.map(expenseInput)}
          {extraCommon.map((e) => (
            <p key={e.category} className="flex justify-between py-1 text-sm text-stone-600">
              <span>{e.category} <span className="text-xs">(from Spend)</span></span>
              <span className="tabular">{formatPaise(e.paise)}</span>
            </p>
          ))}
          <div className="mt-1 flex justify-between rounded-lg bg-violet-50 px-2 py-1.5 text-sm tabular">
            <span>Total {formatPaise(bill.commonPoolPaise)} ÷ 12</span>
            <strong>₹{bill.commonPerFlat.toFixed(3)} per flat</strong>
          </div>
        </div>
      </Card>

      {/* 3. Result */}
      <Card className="space-y-2 p-0">
        <h2 className="px-4 pt-4 font-semibold">3 · Maintenance per flat</h2>
        <table className="w-full text-right text-xs tabular">
          <thead className="bg-stone-100 text-[10px] uppercase text-stone-600">
            <tr>
              <th className="py-2 pl-3 pr-1 text-left">Flat</th>
              <th className="px-1">Litres</th>
              <th className="px-1">Water</th>
              <th className="px-1">Common</th>
              <th className="px-1">Pending</th>
              <th className="pl-1 pr-3">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {bill.lines.map((l) => (
              <tr key={l.flatId}>
                <td className="py-1.5 pl-3 pr-1 text-left font-bold">{l.flatId}</td>
                <td className="px-1">{formatNumber(l.litres)}</td>
                <td className="px-1">{(l.waterPaise / 100).toFixed(2)}</td>
                <td className="px-1">{(l.commonPaise / 100).toFixed(2)}</td>
                <td className="px-1">{l.prevPendingPaise ? (l.prevPendingPaise / 100).toFixed(l.prevPendingPaise % 100 ? 2 : 0) : "0"}</td>
                <td className="pl-1 pr-3 text-sm font-bold">₹{formatNumber(l.total)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot className="bg-amber-50 font-semibold">
            <tr>
              <td className="py-2 pl-3 pr-1 text-left">Total</td>
              <td className="px-1">{formatNumber(bill.totalLitres)}</td>
              <td colSpan={3} />
              <td className="pl-1 pr-3 text-sm">₹{formatNumber(bill.totalRupees)}</td>
            </tr>
          </tfoot>
        </table>
        {bill.warnings.length > 0 && (
          <ul className="mx-4 mb-4 list-disc space-y-0.5 rounded-xl bg-amber-50 py-2 pl-8 pr-3 text-xs text-amber-900">
            {bill.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        )}
        <div className="h-2" />
      </Card>

      <div className={`${dirty ? "sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-20 shadow-lg" : ""} space-y-2 rounded-2xl border border-stone-200 bg-white/95 p-3 backdrop-blur`}>
        <button
          type="button"
          className={`${btn.primary} w-full`}
          disabled={save.pending || (!dirty && hasBill)}
          onClick={() => save.run(() => saveMonthSheet(month, readings, sheetExpenses.map((e, i) => ({ category: e.category, amount: e.editable ? exp[i] : amountText(e.paise) })).filter((_, i) => sheetExpenses[i].editable)))}
        >
          {save.pending ? "Saving…" : dirty || !hasBill ? `Save ${monthLabel(month)} sheet` : "✓ Saved"}
        </button>
        <ResultNote result={save.result} />
      </div>

      {hasBill && (
        <Card className="space-y-3">
          <h2 className="font-semibold">4 · Share &amp; finalize</h2>
          {dirty && <p className="text-sm text-amber-800">Save the sheet first: sharing uses the saved numbers.</p>}
          <BillShare month={month} society={society} billText={billText} disabled={dirty} />
          <button
            type="button"
            className={`${btn.secondary} w-full`}
            disabled={dirty || fin.pending}
            onClick={() => {
              const extra = bill.warnings.length ? `\n\nWarnings:\n• ${bill.warnings.join("\n• ")}` : "";
              if (confirm(`Finalize the ${monthLabel(month)} bill at ₹${formatNumber(bill.totalRupees)}? The amounts will be frozen.${extra}`)) fin.run(() => finalizeBill(month));
            }}
          >
            🔒 Finalize bill
          </button>
          <p className="text-xs text-stone-500">Finalizing freezes the amounts so later edits don&apos;t change what flats owe. You can reopen it.</p>
          <ResultNote result={fin.result} />
        </Card>
      )}
    </div>
  );
}
