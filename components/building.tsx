"use client";

import { Building2, Check, ChevronRight, History, List, MessageCircle, Trash2, UserRound } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState, type ReactNode } from "react";
import { addPayment, deleteRecord, updateFlat } from "@/app/actions";
import type { BillLine } from "@/lib/billing";
import { PAYMENT_MODES, type PaymentMode } from "@/lib/constants";
import { formatNumber, formatPaise, paiseToString, toPaise } from "@/lib/money";
import { monthLabel, shortDate, todayIST } from "@/lib/months";
import { flatReminderText, waLink } from "@/lib/whatsapp";
import { AnimatedNumber, btn, Chips, Field, input, Progress, ResultNote, Segmented, Sheet, useAction } from "./ui";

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
  isDraft: boolean;
  pricePerLitre: number;
  society: string;
  upi: string;
  rows: FlatRow[];
  collectedPaise: number;
  toCollectPaise: number;
  paidCount: number;
}

const FLOORS = [6, 5, 4, 3, 2, 1];
const rupees = (n: number) => formatPaise(Math.round(n));

export function CollectView(props: Props) {
  const { month, hasBill, rows, collectedPaise, toCollectPaise, paidCount, isDraft } = props;
  const [openId, setOpenId] = useState<string | null>(null);
  const [view, setView] = useState<"building" | "list">("building");
  const open = openId ? rows.find((r) => r.flatId === openId) ?? null : null;

  return (
    <>
      {/* Summary */}
      <div className="rounded-3xl border border-zinc-200/80 bg-white p-4">
        <div className="grid grid-cols-2 divide-x divide-zinc-100">
          <div className="pr-3">
            <p className="flex items-center gap-1.5 text-xs font-medium text-zinc-500">
              <span className="size-2 rounded-full bg-emerald-500" /> Collected
            </p>
            <AnimatedNumber value={collectedPaise} format={rupees} className="mt-0.5 block text-2xl font-bold tracking-tight text-zinc-900" />
          </div>
          <div className="pl-4">
            <p className="flex items-center gap-1.5 text-xs font-medium text-zinc-500">
              <span className="size-2 rounded-full bg-amber-400" /> Pending
            </p>
            <AnimatedNumber value={toCollectPaise} format={rupees} className="mt-0.5 block text-2xl font-bold tracking-tight text-zinc-900" />
          </div>
        </div>
        <div className="mt-3.5 space-y-1.5">
          <Progress value={collectedPaise} max={collectedPaise + toCollectPaise} className="bg-gradient-to-r from-emerald-500 to-emerald-400" />
          <p className="flex justify-between text-xs text-zinc-500">
            <span>
              <strong className="text-zinc-800">{paidCount}</strong> of 12 flats paid
            </span>
            {isDraft && <span className="rounded-full bg-amber-50 px-2 font-medium text-amber-700">Draft bill</span>}
          </p>
        </div>
      </div>

      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-zinc-500">{monthLabel(month)} · tap a flat</h2>
        <Segmented
          value={view}
          onChange={setView}
          options={[
            { value: "building", title: "Building view", label: <Building2 size={16} /> },
            { value: "list", title: "List view", label: <List size={16} /> },
          ]}
        />
      </div>

      <AnimatePresence mode="wait" initial={false}>
        {view === "building" ? (
          <motion.div key="b" initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.98 }} transition={{ duration: 0.18 }}>
            <Facade rows={rows} hasBill={hasBill} society={props.society} onOpen={setOpenId} />
          </motion.div>
        ) : (
          <motion.div key="l" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }} transition={{ duration: 0.18 }}>
            <FlatList rows={rows} hasBill={hasBill} onOpen={setOpenId} />
          </motion.div>
        )}
      </AnimatePresence>

      <Sheet
        open={!!open}
        onClose={() => setOpenId(null)}
        title={
          open && (
            <span className="flex items-center gap-2">
              Flat {open.flatId}
              {hasBill && <StatusPill status={open.status} />}
            </span>
          )
        }
      >
        {open && <FlatSheetBody key={open.flatId} row={open} {...props} />}
      </Sheet>
    </>
  );
}

/* ───────── Building facade ───────── */

const STARS = [
  [8, 10], [18, 26], [30, 8], [44, 18], [58, 6], [70, 22], [86, 12], [92, 30], [12, 42], [80, 44], [24, 58], [94, 56],
];

function Facade({ rows, hasBill, society, onOpen }: { rows: FlatRow[]; hasBill: boolean; society: string; onOpen: (id: string) => void }) {
  const byId = new Map(rows.map((r) => [r.flatId, r]));
  return (
    <div className="relative select-none overflow-hidden rounded-[28px] bg-[linear-gradient(180deg,#1e1b4b_0%,#3b2a6b_38%,#9a4a68_72%,#f2a65a_100%)] px-6 pt-10">
      {/* sky */}
      {STARS.map(([x, y], i) => (
        <span key={i} className="twinkle absolute size-[3px] rounded-full bg-white" style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${(i % 5) * 0.6}s` }} />
      ))}
      <div className="absolute right-7 top-6 size-9 rounded-full bg-amber-50 shadow-[0_0_30px_8px_rgba(255,247,220,0.35)]">
        <div className="absolute -right-1 -top-1 size-8 rounded-full bg-[#2c2459]" />
      </div>

      <div className="relative mx-auto max-w-[17rem]">
        {/* parapet + water tank */}
        <div className="mx-auto flex h-4 w-[40%] items-end justify-center">
          <div className="h-4 w-10 rounded-t-sm bg-[#3a302c]" />
        </div>
        <div className="h-3 rounded-t-md bg-[#2b2421]" />

        {/* facade */}
        <div className="border-x-[6px] border-[#2b2421] bg-[linear-gradient(180deg,#5b4b43,#4a3d37)] px-3 pt-3">
          {FLOORS.map((floor, fi) => (
            <div key={floor} className="mb-2.5">
              <div className="flex gap-3">
                {[1, 2].map((n) => {
                  const r = byId.get(`${floor}0${n}`);
                  return r ? <Window key={n} row={r} hasBill={hasBill} delay={(fi * 2 + n) * 0.04} onClick={() => onOpen(r.flatId)} /> : <div key={n} className="flex-1" />;
                })}
              </div>
              {/* floor slab */}
              <div className="mt-2.5 h-1 rounded-full bg-[#3a302c]" />
            </div>
          ))}

          {/* ground floor */}
          <div className="relative flex items-end justify-between pb-0 pt-1">
            <div className="mb-2 h-7 w-12 rounded-sm bg-[#3a302c]" />
            <div className="flex flex-col items-center">
              <p className="mb-1 rounded-sm bg-[#2b2421] px-2 py-0.5 text-[8px] font-bold uppercase tracking-[0.18em] text-amber-200/90">{society}</p>
              <div className="h-12 w-14 rounded-t-[14px] border-x-4 border-t-4 border-[#2b2421] bg-[linear-gradient(180deg,#fde68a,#f59e0b)] shadow-[0_0_24px_rgba(251,191,36,0.45)]" />
            </div>
            <div className="mb-2 h-7 w-12 rounded-sm bg-[#3a302c]" />
          </div>
        </div>
      </div>

      {/* ground + trees */}
      <div className="relative -mx-6 h-6 bg-[#2b2421]">
        <div className="absolute -top-8 left-5 size-10 rounded-full bg-[#2f3d2c]" />
        <div className="absolute -top-6 right-6 size-8 rounded-full bg-[#2f3d2c]" />
      </div>

      <div className="relative -mx-6 flex justify-center gap-4 bg-[#2b2421] pb-3 text-[11px] font-medium text-zinc-300">
        <Legend className="bg-amber-300 shadow-[0_0_8px_rgba(252,211,77,0.9)]" label="Paid" />
        <Legend className="bg-[linear-gradient(to_top,#fbbf24_50%,#334155_50%)]" label="Part" />
        <Legend className="bg-slate-700 ring-1 ring-slate-500" label="Pending" />
      </div>
    </div>
  );
}

function Legend({ className, label }: { className: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={`inline-block size-3 rounded-[3px] ${className}`} /> {label}
    </span>
  );
}

function Window({ row, hasBill, delay, onClick }: { row: FlatRow; hasBill: boolean; delay: number; onClick: () => void }) {
  const lit = hasBill && row.status === "paid";
  const part = hasBill && row.status === "part";
  const caption = !hasBill ? "No bill" : lit ? `Paid${row.lastPaidOn ? ` ${shortDate(row.lastPaidOn)}` : ""}` : `${formatPaise(row.duePaise)} due`;
  return (
    <motion.button
      type="button"
      onClick={onClick}
      whileTap={{ scale: 0.9 }}
      initial={false}
      animate={{ boxShadow: lit ? "0 0 26px 4px rgba(251,191,36,0.55)" : part ? "0 0 14px 1px rgba(251,191,36,0.3)" : "0 0 0 0 rgba(0,0,0,0)" }}
      transition={{ type: "spring", stiffness: 500, damping: 25, boxShadow: { duration: 0.8, delay } }}
      className="relative flex min-h-[4.25rem] flex-1 flex-col items-center justify-center overflow-hidden rounded-[10px] border-[3px] border-[#2b2421] bg-slate-700 px-1 text-center"
      aria-label={`Flat ${row.flatId}: ${caption}`}
    >
      {/* light */}
      {(lit || part) && (
        <motion.span
          className={`absolute inset-x-0 bottom-0 ${lit ? "top-0 bg-[linear-gradient(180deg,#fef3c7,#fcd34d_55%,#f59e0b)]" : "top-1/2 bg-[linear-gradient(180deg,#fcd34d,#f59e0b)]"}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.6, delay }}
        />
      )}
      {lit && (
        <>
          {/* curtains */}
          <motion.span className="absolute inset-y-0 left-0 w-[18%] bg-amber-600/35" initial={{ x: "40%" }} animate={{ x: 0 }} transition={{ duration: 0.7, delay: delay + 0.2 }} />
          <motion.span className="absolute inset-y-0 right-0 w-[18%] bg-amber-600/35" initial={{ x: "-40%" }} animate={{ x: 0 }} transition={{ duration: 0.7, delay: delay + 0.2 }} />
        </>
      )}
      {/* glass reflection */}
      <span className="absolute -left-4 top-0 h-full w-6 rotate-12 bg-white/10" />
      <span className={`relative text-base font-bold leading-none ${lit || part ? "text-zinc-900" : "text-slate-200"}`}>{row.flatId}</span>
      <span className={`relative mt-1 rounded px-1 text-[10px] font-semibold leading-tight ${lit ? "text-amber-900" : part ? "bg-slate-800/70 text-amber-100" : "text-slate-400"}`}>{caption}</span>
    </motion.button>
  );
}

/* ───────── List view ───────── */

function FlatList({ rows, hasBill, onOpen }: { rows: FlatRow[]; hasBill: boolean; onOpen: (id: string) => void }) {
  return (
    <ul className="divide-y divide-zinc-100 overflow-hidden rounded-3xl border border-zinc-200/80 bg-white">
      {rows.map((r) => (
        <li key={r.flatId}>
          <button type="button" onClick={() => onOpen(r.flatId)} className="flex min-h-16 w-full items-center gap-3 px-4 text-left active:bg-zinc-50">
            <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl text-sm font-bold ${!hasBill ? "bg-zinc-100 text-zinc-500" : r.status === "paid" ? "bg-amber-100 text-amber-900" : r.status === "part" ? "bg-amber-50 text-amber-800" : "bg-slate-100 text-slate-700"}`}>
              {r.flatId}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{r.residentName ?? `Flat ${r.flatId}`}</span>
              <span className="block text-xs text-zinc-500">
                {r.line ? `Bill ₹${formatNumber(r.line.total)}` : "No bill"}
                {r.paidPaise > 0 && ` · paid ${formatPaise(r.paidPaise)}`}
              </span>
            </span>
            {hasBill && (r.status === "paid" ? <StatusPill status="paid" /> : <span className="text-sm font-semibold tabular text-zinc-900">{formatPaise(r.duePaise)}</span>)}
            <ChevronRight size={16} className="text-zinc-300" />
          </button>
        </li>
      ))}
    </ul>
  );
}

export function StatusPill({ status }: { status: FlatRow["status"] }) {
  const s = {
    paid: ["bg-emerald-50 text-emerald-700 ring-emerald-200", "Paid"],
    part: ["bg-amber-50 text-amber-700 ring-amber-200", "Part paid"],
    pending: ["bg-rose-50 text-rose-700 ring-rose-200", "Pending"],
  }[status];
  return <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ${s[0]}`}>{status === "paid" && <Check size={12} strokeWidth={3} />}{s[1]}</span>;
}

/* ───────── Flat sheet ───────── */

function FlatSheetBody({ row, month, hasBill, pricePerLitre, society, upi }: { row: FlatRow } & Props) {
  const l = row.line;
  return (
    <>
      {hasBill && l ? (
        <section className="rounded-2xl border border-zinc-200/80 bg-white p-4 text-sm tabular">
          <div className="mb-3 flex items-end justify-between">
            <div>
              <p className="text-xs font-medium text-zinc-500">Still due · {monthLabel(month)}</p>
              <AnimatedNumber value={row.duePaise} format={rupees} className={`text-3xl font-bold tracking-tight ${row.duePaise ? "text-zinc-900" : "text-emerald-600"}`} />
            </div>
            <p className="text-right text-xs text-zinc-500">
              Bill <strong className="text-zinc-800">₹{formatNumber(l.total)}</strong>
              <br />
              Paid <strong className="text-emerald-700">{formatPaise(row.paidPaise)}</strong>
            </p>
          </div>
          <Progress value={row.paidPaise} max={l.total * 100} className="bg-emerald-500" />
          <div className="mt-4 space-y-2">
            <Row
              label={
                <>
                  Water · {formatNumber(l.litres)} L × ₹{pricePerLitre.toFixed(4)}
                  {l.from !== null && <span className="block text-xs text-zinc-400">Meter {l.from} → {l.to}</span>}
                </>
              }
              value={formatPaise(l.waterPaise)}
            />
            <Row label="Common · shared ÷ 12" value={formatPaise(l.commonPaise)} />
            <Row label={<>Previous pending{l.prevPendingOverridden && <span className="ml-1 rounded bg-amber-100 px-1 text-[10px] font-semibold text-amber-800">edited</span>}</>} value={formatPaise(l.prevPendingPaise)} />
            <div className="border-t border-dashed border-zinc-200 pt-2">
              <Row label={<span className="font-semibold text-zinc-900">Maintenance (rounded)</span>} value={<strong>₹{formatNumber(l.total)}</strong>} />
            </div>
          </div>
        </section>
      ) : (
        <p className="rounded-2xl bg-white p-4 text-sm text-zinc-600">No bill for {monthLabel(month)} yet. Fill the month on the Bill tab.</p>
      )}

      {row.duePaise > 0 && (
        <a href={waLink(row.phone, flatReminderText(society, upi, month, row.flatId, row.duePaise))} target="_blank" rel="noopener noreferrer" className={`${btn.whatsapp} w-full`}>
          <MessageCircle size={18} /> WhatsApp reminder{!row.phone && <span className="text-xs font-normal opacity-80">· no number</span>}
        </a>
      )}

      <AddPayment row={row} month={month} />
      <PaymentHistory row={row} />
      <ResidentForm row={row} />
    </>
  );
}

function Row({ label, value }: { label: ReactNode; value: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="text-zinc-500">{label}</span>
      <span className="shrink-0 text-right text-zinc-800">{value}</span>
    </div>
  );
}

function PaymentHistory({ row }: { row: FlatRow }) {
  const del = useAction();
  return (
    <section>
      <h3 className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-zinc-500">
        <History size={15} /> Payments
      </h3>
      {row.payments.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-zinc-200 p-4 text-center text-sm text-zinc-400">No payments yet for this bill</p>
      ) : (
        <ul className="divide-y divide-zinc-100 overflow-hidden rounded-2xl border border-zinc-200/80 bg-white">
          <AnimatePresence initial={false}>
            {row.payments.map((p) => (
              <motion.li key={p.id} layout initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="flex items-center justify-between gap-2 px-4 py-2.5 text-sm">
                <div className="min-w-0">
                  <div className="font-semibold tabular">{formatPaise(toPaise(p.amount))}</div>
                  <div className="truncate text-xs text-zinc-500">
                    {shortDate(p.paidOn, true)} · {p.mode}
                    {p.reference ? ` · ${p.reference}` : ""}
                    {p.note ? ` · ${p.note}` : ""}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={del.pending}
                  className="flex size-10 shrink-0 items-center justify-center rounded-full text-zinc-400 active:bg-rose-50 active:text-rose-600"
                  aria-label="Move payment to Trash"
                  onClick={() => confirm(`Move this ₹${p.amount} payment to Trash?`) && del.run(() => deleteRecord("payment", String(p.id)))}
                >
                  <Trash2 size={16} />
                </button>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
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
      className="space-y-3 rounded-2xl border border-zinc-200/80 bg-white p-4"
      onSubmit={(e) => {
        e.preventDefault();
        a.run(() => addPayment({ flatId: row.flatId, billMonth: month, amount, paidOn, mode, reference, note }), () => {
          setReference("");
          setNote("");
        });
      }}
    >
      <h3 className="font-semibold">Record payment</h3>
      <div className="flex items-center rounded-2xl border border-zinc-200 bg-zinc-50 px-4 focus-within:border-amber-400 focus-within:ring-4 focus-within:ring-amber-100">
        <span className="text-2xl font-semibold text-zinc-400">₹</span>
        <input className="min-h-16 w-full bg-transparent px-2 text-3xl font-bold tabular tracking-tight focus:outline-none" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" aria-label="Amount" required />
      </div>
      <Chips options={PAYMENT_MODES} value={mode} onChange={setMode} />
      <div className="grid grid-cols-[1fr_9.5rem] gap-2">
        <Field label="UTR / reference">
          <input className={input} value={reference} onChange={(e) => setReference(e.target.value)} placeholder="Optional" />
        </Field>
        <Field label="Paid on">
          <input className={input} type="date" value={paidOn} onChange={(e) => setPaidOn(e.target.value)} required />
        </Field>
      </div>
      <Field label="Note">
        <input className={input} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional" />
      </Field>
      <button className={`${btn.primary} w-full`} disabled={a.pending}>
        {a.pending ? "Saving…" : <><Check size={18} /> Save payment</>}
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
    <details className="group rounded-2xl border border-zinc-200/80 bg-white">
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-2 px-4 font-semibold [&::-webkit-details-marker]:hidden">
        <UserRound size={17} className="text-zinc-400" />
        <span className="flex-1">Resident details</span>
        <span className="truncate text-sm font-normal text-zinc-400">{row.residentName}</span>
        <ChevronRight size={16} className="text-zinc-300 transition group-open:rotate-90" />
      </summary>
      <form
        className="space-y-3 px-4 pb-4"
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
