"use client";

import { useState, type ReactNode } from "react";
import { addPayment, deleteRecord, updateFlat } from "@/app/actions";
import type { BillLine } from "@/lib/billing";
import { PAYMENT_MODES, type PaymentMode } from "@/lib/constants";
import { formatNumber, formatPaise, paiseToString, toPaise } from "@/lib/money";
import { monthLabel, shortDate, todayIST } from "@/lib/months";
import { flatReminderText, waLink } from "@/lib/whatsapp";
import { btn, Chips, Field, input, ResultNote, Sheet, useAction } from "./ui";

export interface FlatRow {
  flatId: string;
  residentName: string | null;
  phone: string | null;
  notes: string | null;
  line: BillLine | null;
  payments: { id: number; amount: string; paidOn: string; mode: string; reference: string | null; note: string | null }[];
  paidPaise: number;
  duePaise: number;
  status: "paid" | "part" | "pending";
  lastPaidOn: string | null;
}

interface Props {
  month: string;
  hasBill: boolean;
  pricePerLitre: number;
  society: string;
  upi: string;
  rows: FlatRow[];
}

const FLOORS = [6, 5, 4, 3, 2, 1];

export function Building({ month, hasBill, pricePerLitre, society, upi, rows }: Props) {
  const [openId, setOpenId] = useState<string | null>(null);
  const byId = new Map(rows.map((r) => [r.flatId, r]));
  const open = openId ? byId.get(openId) ?? null : null;

  return (
    <>
      <div className="mx-auto w-full max-w-xs select-none">
        {/* roof */}
        <div className="-mx-2 h-7 bg-stone-700" style={{ clipPath: "polygon(0 100%, 100% 100%, 90% 0, 10% 0)" }} />
        <div className="rounded-b-md border-x-8 border-stone-700 bg-[#e8dcc4] px-3 pt-3 shadow-md">
          {FLOORS.map((floor) => (
            <div key={floor} className="mb-3 flex items-stretch gap-2">
              <span className="w-6 self-center text-right text-[11px] font-semibold text-stone-500">{floor}F</span>
              {[1, 2].map((n) => {
                const id = `${floor}0${n}`;
                const r = byId.get(id);
                return r ? <Window key={id} row={r} hasBill={hasBill} onClick={() => setOpenId(id)} /> : <div key={id} className="flex-1" />;
              })}
            </div>
          ))}
          {/* ground floor with door */}
          <div className="flex items-end justify-center gap-6 border-t-4 border-stone-500 pt-2">
            <div className="h-6 w-10 rounded-sm bg-stone-400/60" />
            <div className="h-12 w-12 rounded-t-full bg-stone-700" />
            <div className="h-6 w-10 rounded-sm bg-stone-400/60" />
          </div>
        </div>
        <div className="h-2 rounded-b bg-stone-400" />
        <div className="mt-2 flex justify-center gap-4 text-xs text-stone-600">
          <Legend className="bg-amber-300" label="Paid" />
          <Legend className="bg-[linear-gradient(to_top,#fcd34d_50%,#44403c_50%)]" label="Part" />
          <Legend className="bg-stone-700" label="Pending" />
        </div>
      </div>

      <Sheet open={!!open} onClose={() => setOpenId(null)} title={open ? `Flat ${open.flatId}${open.residentName ? ` · ${open.residentName}` : ""}` : ""}>
        {open && <FlatSheetBody key={open.flatId} row={open} month={month} hasBill={hasBill} pricePerLitre={pricePerLitre} society={society} upi={upi} />}
      </Sheet>
    </>
  );
}

function Legend({ className, label }: { className: string; label: string }) {
  return (
    <span className="flex items-center gap-1">
      <span className={`inline-block size-3 rounded-sm ${className}`} /> {label}
    </span>
  );
}

function Window({ row, hasBill, onClick }: { row: FlatRow; hasBill: boolean; onClick: () => void }) {
  const style =
    !hasBill
      ? "bg-stone-300 text-stone-600"
      : row.status === "paid"
        ? "bg-amber-300 text-stone-900 shadow-[0_0_16px_rgba(251,191,36,0.85)]"
        : row.status === "part"
          ? "bg-[linear-gradient(to_top,#fcd34d_50%,#44403c_50%)] text-white shadow-[0_0_8px_rgba(251,191,36,0.5)]"
          : "bg-stone-700 text-stone-100";
  const caption = !hasBill
    ? "No bill"
    : row.status === "paid"
      ? `Paid ${row.lastPaidOn ? shortDate(row.lastPaidOn) : ""}`
      : `${formatPaise(row.duePaise)} due`;
  return (
    <button
      type="button"
      onClick={onClick}
      className={`relative flex min-h-16 flex-1 flex-col items-center justify-center rounded-md border-4 border-white/80 px-1 text-center active:scale-95 ${style}`}
      aria-label={`Flat ${row.flatId}: ${caption}`}
    >
      <span className="relative text-base font-bold leading-none [text-shadow:0_1px_2px_rgba(0,0,0,0.25)]">{row.flatId}</span>
      <span className="relative mt-1 text-[11px] font-semibold leading-tight [text-shadow:0_1px_2px_rgba(0,0,0,0.25)]">{caption}</span>
    </button>
  );
}

function FlatSheetBody({ row, month, hasBill, pricePerLitre, society, upi }: { row: FlatRow } & Omit<Props, "rows">) {
  const l = row.line;
  return (
    <>
      {hasBill && l ? (
        <section className="rounded-2xl bg-stone-50 p-3 text-sm tabular">
          <h3 className="mb-2 font-semibold">{monthLabel(month)} bill</h3>
          <Row
            label={
              <>
                Water: {formatNumber(l.litres)} L × ₹{pricePerLitre.toFixed(4)}
                {l.from !== null && <span className="block text-xs text-stone-500">Meter {l.from} → {l.to}</span>}
              </>
            }
            value={formatPaise(l.waterPaise)}
          />
          <Row label="Common (shared ÷ 12)" value={formatPaise(l.commonPaise)} />
          <Row label={<>Previous pending{l.prevPendingOverridden && <span className="ml-1 rounded bg-amber-100 px-1 text-xs">override</span>}</>} value={formatPaise(l.prevPendingPaise)} />
          <div className="my-2 border-t border-stone-200" />
          <Row label={<strong>Maintenance (rounded)</strong>} value={<strong>₹{formatNumber(l.total)}</strong>} />
          <Row label="Paid" value={formatPaise(row.paidPaise)} />
          <Row label={<strong>Due</strong>} value={<strong className={row.duePaise ? "text-red-700" : "text-emerald-700"}>{formatPaise(row.duePaise)}</strong>} />
        </section>
      ) : (
        <p className="rounded-xl bg-stone-50 p-3 text-sm text-stone-600">No bill for {monthLabel(month)} yet. Enter meter readings on the Bill tab.</p>
      )}

      <PaymentHistory row={row} />
      <AddPayment row={row} month={month} />

      {row.duePaise > 0 && (
        <a
          href={waLink(row.phone, flatReminderText(society, upi, month, row.flatId, row.duePaise))}
          target="_blank"
          rel="noopener noreferrer"
          className={`${btn.secondary} w-full border-emerald-300 text-emerald-800`}
        >
          💬 WhatsApp reminder{row.phone ? "" : " (no phone saved)"}
        </a>
      )}

      <ResidentForm row={row} />
    </>
  );
}

function Row({ label, value }: { label: ReactNode; value: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 py-0.5">
      <span className="text-stone-600">{label}</span>
      <span className="shrink-0 text-right">{value}</span>
    </div>
  );
}

function PaymentHistory({ row }: { row: FlatRow }) {
  const del = useAction();
  if (row.payments.length === 0) return <p className="text-sm text-stone-500">No payments yet for this bill.</p>;
  return (
    <section>
      <h3 className="mb-1 text-sm font-semibold">Payments</h3>
      <ul className="divide-y divide-stone-100 rounded-2xl border border-stone-200">
        {row.payments.map((p) => (
          <li key={p.id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
            <div>
              <div className="font-semibold tabular">{formatPaise(toPaise(p.amount))}</div>
              <div className="text-xs text-stone-500">
                {shortDate(p.paidOn, true)} · {p.mode}
                {p.reference ? ` · ${p.reference}` : ""}
                {p.note ? ` · ${p.note}` : ""}
              </div>
            </div>
            <button
              type="button"
              disabled={del.pending}
              className="min-h-10 rounded-lg px-2 text-xs text-red-700 active:bg-red-50"
              onClick={() => confirm(`Move this ₹${p.amount} payment to Trash?`) && del.run(() => deleteRecord("payment", String(p.id)))}
            >
              Delete
            </button>
          </li>
        ))}
      </ul>
      <ResultNote result={del.result} />
    </section>
  );
}

function AddPayment({ row, month }: { row: FlatRow; month: string }) {
  const dueText = row.duePaise > 0 ? paiseToString(row.duePaise).replace(/\.00$/, "") : "";
  const [amount, setAmount] = useState(dueText);
  // After a payment is saved, pre-fill the new remaining due.
  const [shownDue, setShownDue] = useState(dueText);
  if (shownDue !== dueText) {
    setShownDue(dueText);
    setAmount(dueText);
  }
  const [paidOn, setPaidOn] = useState(todayIST());
  const [mode, setMode] = useState<PaymentMode>("PhonePe");
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const a = useAction();
  return (
    <form
      className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50/50 p-3"
      onSubmit={(e) => {
        e.preventDefault();
        a.run(() => addPayment({ flatId: row.flatId, billMonth: month, amount, paidOn, mode, reference, note }), () => {
          setReference("");
          setNote("");
        });
      }}
    >
      <h3 className="font-semibold">Add payment · {monthLabel(month)} bill</h3>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Amount ₹">
          <input className={`${input} tabular`} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} required />
        </Field>
        <Field label="Paid on">
          <input className={input} type="date" value={paidOn} onChange={(e) => setPaidOn(e.target.value)} required />
        </Field>
      </div>
      <Chips options={PAYMENT_MODES} value={mode} onChange={setMode} />
      <Field label="UTR / reference (optional)">
        <input className={input} value={reference} onChange={(e) => setReference(e.target.value)} />
      </Field>
      <Field label="Note (optional)">
        <input className={input} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <button className={`${btn.primary} w-full`} disabled={a.pending}>
        {a.pending ? "Saving…" : "Save payment"}
      </button>
      <ResultNote result={a.result} />
    </form>
  );
}

function ResidentForm({ row }: { row: FlatRow }) {
  const [name, setName] = useState(row.residentName ?? "");
  const [phone, setPhone] = useState(row.phone ?? "");
  const [notes, setNotes] = useState(row.notes ?? "");
  const a = useAction();
  return (
    <details className="rounded-2xl border border-stone-200 p-3">
      <summary className="min-h-8 cursor-pointer font-semibold">Resident details</summary>
      <form
        className="mt-3 space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          a.run(() => updateFlat(row.flatId, { residentName: name, phone, notes }));
        }}
      >
        <Field label="Name">
          <input className={input} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="WhatsApp number">
          <input className={input} inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="10-digit mobile" />
        </Field>
        <Field label="Notes">
          <input className={input} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
        <button className={`${btn.secondary} w-full`} disabled={a.pending}>
          Save resident details
        </button>
        <ResultNote result={a.result} />
      </form>
    </details>
  );
}
