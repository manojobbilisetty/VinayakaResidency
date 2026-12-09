"use client";

import { useState } from "react";
import { finalizeBill, reopenBill, saveReadings } from "@/app/actions";
import { monthLabel } from "@/lib/months";
import { btn, CopyButton, input, ResultNote, Sheet, useAction } from "./ui";

export interface ReadingRow {
  flatId: string;
  from: number | null;
  to: number | null;
  override: string | null;
  fromAutoFilled: boolean;
}

export function BillActions({
  month,
  status,
  hasBill,
  readings,
  billText,
  softWarnings,
}: {
  month: string;
  status: "draft" | "final" | null;
  hasBill: boolean;
  readings: ReadingRow[];
  billText: string | null;
  softWarnings: string[];
}) {
  const [editing, setEditing] = useState(false);
  const a = useAction();
  const final = status === "final";
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <button type="button" className={`${btn.primary} col-span-2`} onClick={() => setEditing(true)} disabled={final}>
          📝 {hasBill ? "Enter / edit meter readings" : "Enter meter readings"}
        </button>
        {hasBill && !final && (
          <button
            type="button"
            className={btn.secondary}
            disabled={a.pending}
            onClick={() => {
              const extra = softWarnings.length ? `\n\nWarnings:\n• ${softWarnings.join("\n• ")}` : "";
              if (confirm(`Finalize the ${monthLabel(month)} bill? The amounts will be frozen.${extra}`)) a.run(() => finalizeBill(month));
            }}
          >
            🔒 Finalize bill
          </button>
        )}
        {final && (
          <button
            type="button"
            className={btn.danger}
            disabled={a.pending}
            onClick={() => confirm(`Reopen the ${monthLabel(month)} bill? Amounts will follow the current readings and expenses again. This is logged.`) && a.run(() => reopenBill(month))}
          >
            🔓 Reopen bill
          </button>
        )}
        {billText && <CopyButton label="💬 Copy bill for WhatsApp" text={billText} />}
      </div>
      {final && <p className="text-xs text-stone-500">Meter readings are locked while the bill is finalized.</p>}
      <ResultNote result={a.result} />
      <Sheet open={editing} onClose={() => setEditing(false)} title={`Meter readings · ${monthLabel(month)}`}>
        <ReadingsForm month={month} rows={readings} onDone={() => setEditing(false)} />
      </Sheet>
    </div>
  );
}

function ReadingsForm({ month, rows, onDone }: { month: string; rows: ReadingRow[]; onDone: () => void }) {
  const [vals, setVals] = useState(
    rows.map((r) => ({ flatId: r.flatId, from: r.from?.toString() ?? "", to: r.to?.toString() ?? "", override: r.override ?? "", auto: r.fromAutoFilled })),
  );
  const a = useAction();
  const set = (i: number, k: "from" | "to" | "override", v: string) => setVals((s) => s.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        a.run(() => saveReadings(month, vals), onDone);
      }}
      className="space-y-3"
    >
      <p className="text-sm text-stone-600">&ldquo;From&rdquo; is filled from last month&apos;s &ldquo;To&rdquo;. Pending override is optional: leave it blank to use the computed pending.</p>
      <div className="grid grid-cols-[2.5rem_1fr_1fr_4.5rem] items-center gap-x-2 gap-y-2 text-sm">
        <span className="font-semibold text-stone-500">Flat</span>
        <span className="font-semibold text-stone-500">From</span>
        <span className="font-semibold text-stone-500">To</span>
        <span className="font-semibold text-stone-500" title="Previous pending override (₹)">Pend. ₹</span>
        {vals.map((r, i) => {
          const litres = r.from !== "" && r.to !== "" ? Number(r.to) - Number(r.from) : null;
          const bad = litres !== null && (Number.isNaN(litres) || litres < 0);
          return (
            <div key={r.flatId} className="contents">
              <span className="font-bold">{r.flatId}</span>
              <input className={`${input} px-2 tabular ${r.auto ? "bg-stone-50" : ""}`} inputMode="numeric" value={r.from} onChange={(e) => set(i, "from", e.target.value)} aria-label={`${r.flatId} from`} />
              <div>
                <input className={`${input} px-2 tabular ${bad ? "border-red-500 ring-2 ring-red-200" : ""}`} inputMode="numeric" value={r.to} onChange={(e) => set(i, "to", e.target.value)} aria-label={`${r.flatId} to`} />
                <span className={`block text-[11px] ${bad ? "text-red-700" : "text-stone-500"}`}>{litres === null ? " " : bad ? "To < From" : `${litres.toLocaleString("en-IN")} L`}</span>
              </div>
              <input className={`${input} px-2 tabular`} inputMode="decimal" value={r.override} onChange={(e) => set(i, "override", e.target.value)} placeholder="auto" aria-label={`${r.flatId} pending override`} />
            </div>
          );
        })}
      </div>
      <button className={`${btn.primary} w-full`} disabled={a.pending}>
        {a.pending ? "Saving…" : "Save readings"}
      </button>
      <ResultNote result={a.result} />
    </form>
  );
}
