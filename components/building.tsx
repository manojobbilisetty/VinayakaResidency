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

/* ───────── Building (daytime) ───────── */

function Facade({ rows, hasBill, society, onOpen }: { rows: FlatRow[]; hasBill: boolean; society: string; onOpen: (id: string) => void }) {
  const byId = new Map(rows.map((r) => [r.flatId, r]));
  return (
    <div className="relative select-none overflow-hidden rounded-[28px] border border-sky-100 bg-[linear-gradient(180deg,#dbeafe_0%,#eff6ff_45%,#fdf8ee_100%)] px-5 pt-9">
      {/* sun + clouds */}
      <div className="absolute right-6 top-5 size-12 rounded-full bg-amber-300 shadow-[0_0_0_10px_rgba(252,211,77,0.25),0_0_40px_14px_rgba(252,211,77,0.35)]" />
      <Cloud className="drift-slow left-[-10%] top-6 w-20" />
      <Cloud className="drift-fast left-[55%] top-14 w-14 opacity-80" />

      <div className="relative mx-auto max-w-[17.5rem]">
        {/* roof */}
        <div className="mx-auto flex h-5 w-[34%] items-end justify-center gap-2">
          <div className="h-5 w-9 rounded-t-md bg-[#e9dcc6]" />
        </div>
        <div className="-mx-2 h-3.5 rounded-t-lg bg-[#d9775a]" />

        {/* facade */}
        <div className="border-x-[5px] border-[#ead9bd] bg-[#fffaf1] px-3 pt-3 shadow-[inset_0_-8px_16px_rgba(234,217,189,0.35)]">
          {FLOORS.map((floor, fi) => (
            <div key={floor} className="mb-2">
              <div className="flex gap-2.5">
                {[1, 2].map((n) => {
                  const r = byId.get(`${floor}0${n}`);
                  return r ? <Window key={n} row={r} hasBill={hasBill} delay={(fi * 2 + n) * 0.05} onClick={() => onOpen(r.flatId)} /> : <div key={n} className="flex-1" />;
                })}
              </div>
              {/* balcony rail */}
              <div className="mt-2 h-1.5 rounded-full bg-[#efe2cc]" />
            </div>
          ))}

          {/* entrance */}
          <div className="flex items-end justify-between pt-1">
            <Shrub />
            <div className="flex flex-col items-center">
              <p className="mb-1 rounded-md bg-[#d9775a] px-2 py-0.5 text-[8px] font-bold uppercase tracking-[0.18em] text-white">{society}</p>
              <div className="flex h-12 w-14 gap-0.5 rounded-t-xl border-x-4 border-t-4 border-[#ead9bd] bg-[#ead9bd]">
                <div className="flex-1 rounded-tl-lg bg-[#b7794a]" />
                <div className="flex-1 rounded-tr-lg bg-[#a86d42]" />
              </div>
            </div>
            <Shrub />
          </div>
        </div>
      </div>

      {/* lawn */}
      <div className="relative -mx-5 h-5 bg-[#bfe3b4]">
        <div className="absolute -top-9 left-4 size-12 rounded-full bg-[#86c27a]" />
        <div className="absolute -top-6 left-12 size-8 rounded-full bg-[#9fd18f]" />
        <div className="absolute -top-8 right-5 size-11 rounded-full bg-[#86c27a]" />
      </div>
      <div className="relative -mx-5 flex justify-center gap-4 bg-[#bfe3b4] pb-3 text-[11px] font-semibold text-emerald-950/70">
        <Legend className="bg-emerald-500" label="Paid" />
        <Legend className="bg-[linear-gradient(to_top,#fbbf24_50%,#fff_50%)] ring-1 ring-amber-300" label="Part" />
        <Legend className="bg-white ring-1 ring-rose-300" label="Pending" />
      </div>
    </div>
  );
}

function Cloud({ className }: { className: string }) {
  return (
    <div className={`absolute h-5 ${className}`} aria-hidden>
      <div className="absolute bottom-0 h-3.5 w-full rounded-full bg-white" />
      <div className="absolute bottom-1.5 left-[18%] size-5 rounded-full bg-white" />
      <div className="absolute bottom-1 left-[45%] size-4 rounded-full bg-white" />
    </div>
  );
}

function Shrub() {
  return (
    <div className="mb-0 flex h-8 w-12 items-end justify-center" aria-hidden>
      <div className="h-6 w-6 rounded-full bg-[#9fd18f]" />
      <div className="-ml-2 h-8 w-7 rounded-full bg-[#86c27a]" />
    </div>
  );
}

function Legend({ className, label }: { className: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={`inline-block size-3 rounded-[4px] ${className}`} /> {label}
    </span>
  );
}

function Window({ row, hasBill, delay, onClick }: { row: FlatRow; hasBill: boolean; delay: number; onClick: () => void }) {
  const paid = hasBill && row.status === "paid";
  const part = hasBill && row.status === "part";
  const totalPaise = (row.line?.total ?? 0) * 100;
  const fill = paid ? 1 : part && totalPaise ? Math.min(0.92, Math.max(0.12, row.paidPaise / totalPaise)) : 0;
  const caption = !hasBill ? "No bill" : paid ? `Paid${row.lastPaidOn ? ` ${shortDate(row.lastPaidOn)}` : ""}` : part ? `${formatPaise(row.duePaise)} left` : `${formatPaise(row.duePaise)} due`;
  return (
    <motion.button
      type="button"
      onClick={onClick}
      whileTap={{ scale: 0.92 }}
      transition={{ type: "spring", stiffness: 500, damping: 25 }}
      className={`relative flex min-h-[4.25rem] flex-1 flex-col items-center justify-center overflow-hidden rounded-xl border-2 bg-white px-1 text-center shadow-[0_2px_0_rgba(0,0,0,0.04)] ${
        paid ? "border-emerald-500" : part ? "border-amber-300" : hasBill ? "border-rose-200" : "border-dashed border-zinc-300"
      }`}
      aria-label={`Flat ${row.flatId}: ${caption}`}
    >
      {/* fill rises from the bottom as the flat pays */}
      {fill > 0 && (
        <motion.span
          className={`absolute inset-x-0 bottom-0 origin-bottom ${paid ? "bg-emerald-500" : "bg-amber-300"}`}
          style={{ height: `${fill * 100}%` }}
          initial={{ scaleY: 0 }}
          animate={{ scaleY: 1 }}
          transition={{ duration: 0.6, delay, ease: [0.22, 1, 0.36, 1] }}
        />
      )}
      <span className={`relative flex items-center gap-1 text-base font-bold leading-none ${paid ? "text-white" : "text-zinc-800"}`}>
        {paid && <Check size={14} strokeWidth={3.2} />}
        {row.flatId}
      </span>
      <span className={`relative mt-1 text-[10px] font-semibold leading-tight ${paid ? "text-emerald-50" : part ? "text-amber-900" : hasBill ? "text-rose-600" : "text-zinc-400"}`}>{caption}</span>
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
