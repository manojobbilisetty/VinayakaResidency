"use client";

import { AlertTriangle, ArrowLeft, ArrowRight, Check, ChevronDown, Droplets, Gauge, Lock, Receipt, Save, Users } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useMemo, useState } from "react";
import { finalizeBill, saveMonthSheet } from "@/app/actions";
import { computeBill, type BillLine } from "@/lib/billing";
import { categoryLabel, isWaterCategory } from "@/lib/constants";
import { formatNumber, formatPaise, paiseToString, toPaise } from "@/lib/money";
import { monthLabel } from "@/lib/months";
import { BillShare } from "./bill-share";
import { AnimatedNumber, btn, ResultNote, SlideToConfirm, spring, useAction } from "./ui";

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
const fmtRupees = (n: number) => `₹${formatNumber(Math.round(n))}`;
const fmtRate = (n: number) => `₹${n.toFixed(6)}`;
const fmtCommon = (n: number) => `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 3, maximumFractionDigits: 3 })}`;
const fmtPaise = (n: number) => formatPaise(Math.round(n));

const STEPS = [
  { label: "Meters", Icon: Gauge },
  { label: "Expenses", Icon: Receipt },
  { label: "Review", Icon: Check },
];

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
  const [step, setStep] = useState(hasBill ? 2 : 0);
  const [dir, setDir] = useState(1);
  const save = useAction();
  const fin = useAction();

  const dirty = JSON.stringify(readings) !== JSON.stringify(initialReadings) || JSON.stringify(exp) !== JSON.stringify(initialExp);
  const setR = (i: number, k: "from" | "to" | "override", v: string) => setReadings((s) => s.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  const go = (n: number) => {
    setDir(n > step ? 1 : -1);
    setStep(n);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Same inputs to the same pure function as before: the numbers match the Excel sheet exactly.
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

  const doSave = () =>
    save.run(() =>
      saveMonthSheet(
        month,
        readings,
        sheetExpenses.map((e, i) => ({ category: e.category, amount: e.editable ? exp[i] : amountText(e.paise) })).filter((_, i) => sheetExpenses[i].editable),
      ),
    );

  const filled = readings.filter((r) => r.to.trim() !== "").length;
  const carried = bill.lines.reduce((s, l) => s + l.prevPendingPaise, 0);

  return (
    <div className="space-y-4">
      {/* Stepper */}
      <div className="grid grid-cols-3 gap-1 rounded-2xl bg-zinc-200/60 p-1">
        {STEPS.map(({ label, Icon }, i) => (
          <button key={label} type="button" onClick={() => go(i)} className={`relative flex min-h-11 items-center justify-center gap-1.5 rounded-xl text-sm font-semibold ${step === i ? "text-zinc-900" : "text-zinc-500"}`} aria-current={step === i ? "step" : undefined}>
            {step === i && <motion.span layoutId="step-pill" transition={spring} className="absolute inset-0 rounded-xl bg-white shadow-sm" />}
            <span className={`relative flex size-5 items-center justify-center rounded-full text-[11px] ${i < step ? "bg-emerald-500 text-white" : step === i ? "bg-zinc-900 text-white" : "bg-zinc-300 text-zinc-600"}`}>
              {i < step ? <Check size={12} strokeWidth={3} /> : <Icon size={11} strokeWidth={2.6} />}
            </span>
            <span className="relative">{label}</span>
          </button>
        ))}
      </div>

      {/* Live strip */}
      <div className="grid grid-cols-3 divide-x divide-zinc-100 rounded-2xl border border-zinc-200/80 bg-white py-2.5 text-center">
        <LiveStat label="Per litre" value={bill.pricePerLitre} format={fmtRate} />
        <LiveStat label="Common / flat" value={bill.commonPerFlat} format={fmtCommon} />
        <LiveStat label="Total" value={bill.totalRupees} format={fmtRupees} strong />
      </div>

      <AnimatePresence mode="wait" custom={dir} initial={false}>
        <motion.div
          key={step}
          custom={dir}
          variants={{ enter: (d: number) => ({ x: d * 40, opacity: 0 }), center: { x: 0, opacity: 1 }, exit: (d: number) => ({ x: d * -40, opacity: 0 }) }}
          initial="enter"
          animate="center"
          exit="exit"
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          className="space-y-4"
        >
          {step === 0 && <MetersStep readings={readings} rows={rows} initial={initialReadings} lines={bill.lines} rate={bill.pricePerLitre} filled={filled} setR={setR} />}
          {step === 1 && (
            <ExpensesStep sheetExpenses={sheetExpenses} extraExpenses={extraExpenses} exp={exp} setExp={setExp} bill={bill} />
          )}
          {step === 2 && (
            <ReviewStep
              month={month}
              bill={bill}
              carried={carried}
              dirty={dirty}
              hasBill={hasBill}
              society={society}
              billText={billText}
              fin={fin}
            />
          )}
        </motion.div>
      </AnimatePresence>

      {/* Action bar */}
      <div className="sticky bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-20 space-y-2">
        <ResultNote result={save.result} />
        <div className="flex gap-2 rounded-[22px] border border-zinc-200/80 bg-white/90 p-2 shadow-[0_8px_30px_rgba(24,24,27,0.10)] backdrop-blur-xl">
          {step > 0 && (
            <button type="button" className={`${btn.secondary} w-12 shrink-0 px-0`} onClick={() => go(step - 1)} aria-label="Back">
              <ArrowLeft size={18} />
            </button>
          )}
          {(dirty || !hasBill) && (
            <button type="button" className={`${step === 2 ? btn.primary : btn.secondary} flex-1`} disabled={save.pending} onClick={doSave}>
              <Save size={17} /> {save.pending ? "Saving…" : "Save draft"}
            </button>
          )}
          {step < 2 ? (
            <button type="button" className={`${btn.primary} flex-1`} onClick={() => go(step + 1)}>
              {step === 0 ? "Expenses" : "Review"} <ArrowRight size={18} />
            </button>
          ) : (
            !dirty &&
            hasBill && (
              <span className="flex min-h-12 flex-1 items-center justify-center gap-1.5 text-sm font-medium text-emerald-700">
                <Check size={16} strokeWidth={3} /> Draft saved
              </span>
            )
          )}
        </div>
      </div>
    </div>
  );
}

function LiveStat({ label, value, format, strong }: { label: string; value: number; format: (n: number) => string; strong?: boolean }) {
  return (
    <div className="px-1">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-zinc-400">{label}</p>
      <AnimatedNumber value={value} format={format} className={`block text-sm font-bold ${strong ? "text-amber-600" : "text-zinc-800"}`} />
    </div>
  );
}

/* ───────── Step 1: meters ───────── */

type Reading = { flatId: string; from: string; to: string; override: string };

function MetersStep({
  readings,
  rows,
  initial,
  lines,
  rate,
  filled,
  setR,
}: {
  readings: Reading[];
  rows: SheetRow[];
  initial: Reading[];
  lines: BillLine[];
  rate: number;
  filled: number;
  setR: (i: number, k: "from" | "to" | "override", v: string) => void;
}) {
  const [showPending, setShowPending] = useState(rows.some((r) => r.override !== null));
  return (
    <>
      <div className="flex items-end justify-between px-1">
        <div>
          <h2 className="text-lg font-bold tracking-tight">Water meters</h2>
          <p className="text-sm text-zinc-500">Type this month&apos;s reading. Last month&apos;s fills in by itself.</p>
        </div>
        <span className="shrink-0 rounded-full bg-zinc-900 px-2.5 py-1 text-xs font-bold tabular text-white">{filled}/12</span>
      </div>

      <ul className="space-y-2">
        {readings.map((r, i) => {
          const litres = r.from !== "" && r.to !== "" ? Number(r.to) - Number(r.from) : null;
          const bad = litres !== null && (Number.isNaN(litres) || litres < 0);
          const line = lines[i];
          const autoFrom = rows[i].fromAutoFilled && r.from === initial[i].from;
          return (
            <li key={r.flatId} className={`rounded-2xl border bg-white p-3 transition-colors ${bad ? "border-rose-300" : "border-zinc-200/80"}`}>
              <div className="flex items-center gap-3">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-zinc-100 text-sm font-bold">{r.flatId}</span>
                <label className="w-20 shrink-0">
                  <span className="block text-[10px] font-semibold uppercase tracking-wide text-zinc-400">From{autoFrom && " · auto"}</span>
                  <input
                    className="w-full bg-transparent text-sm tabular text-zinc-500 focus:text-zinc-900 focus:outline-none"
                    inputMode="numeric"
                    value={r.from}
                    placeholder="—"
                    onChange={(e) => setR(i, "from", e.target.value)}
                    aria-label={`${r.flatId} from`}
                  />
                </label>
                <label className="min-w-0 flex-1">
                  <span className="block text-[10px] font-semibold uppercase tracking-wide text-zinc-400">To</span>
                  <input
                    className={`w-full rounded-lg border-b-2 bg-transparent pb-0.5 text-xl font-bold tabular focus:outline-none ${bad ? "border-rose-400" : "border-zinc-200 focus:border-amber-400"}`}
                    inputMode="numeric"
                    enterKeyHint="next"
                    value={r.to}
                    placeholder="Reading"
                    onChange={(e) => setR(i, "to", e.target.value)}
                    aria-label={`${r.flatId} to`}
                  />
                </label>
              </div>
              <AnimatePresence initial={false}>
                {litres !== null && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                    <div className="mt-2 flex items-center gap-2 text-xs">
                      {bad ? (
                        <span className="flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 font-semibold text-rose-700">
                          <AlertTriangle size={12} /> To is less than From
                        </span>
                      ) : (
                        <>
                          <span className="flex items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 font-semibold tabular text-sky-700">
                            <Droplets size={12} /> +{formatNumber(litres)} L
                          </span>
                          {rate > 0 && (
                            <span className="tabular text-zinc-500">
                              × ₹{rate.toFixed(4)} = <strong className="text-zinc-800">{formatPaise(line.waterPaise)}</strong>
                            </span>
                          )}
                        </>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
              {showPending && (
                <label className="mt-2 flex items-center justify-between gap-2 border-t border-dashed border-zinc-200 pt-2 text-xs text-zinc-500">
                  Previous pending ₹
                  <input
                    className="w-28 rounded-lg border border-zinc-200 px-2 py-1.5 text-right text-sm tabular text-zinc-900 focus:border-amber-400 focus:outline-none"
                    inputMode="decimal"
                    value={r.override}
                    placeholder={String(rows[i].pendingPaise / 100)}
                    onChange={(e) => setR(i, "override", e.target.value)}
                    aria-label={`${r.flatId} previous pending`}
                  />
                </label>
              )}
            </li>
          );
        })}
      </ul>
      <button type="button" className="w-full py-2 text-center text-sm font-medium text-zinc-500 underline-offset-2 active:text-zinc-900" onClick={() => setShowPending((s) => !s)}>
        {showPending ? "Hide previous pending" : "Change a flat's previous pending"}
      </button>
    </>
  );
}

/* ───────── Step 2: expenses ───────── */

function ExpensesStep({
  sheetExpenses,
  extraExpenses,
  exp,
  setExp,
  bill,
}: {
  sheetExpenses: SheetExpense[];
  extraExpenses: { category: string; paise: number }[];
  exp: string[];
  setExp: React.Dispatch<React.SetStateAction<string[]>>;
  bill: ReturnType<typeof computeBill>;
}) {
  const indexed = sheetExpenses.map((e, i) => ({ e, i }));
  const field = ({ e, i }: { e: SheetExpense; i: number }) => (
    <label key={e.category} className="flex min-h-14 items-center justify-between gap-3 px-4">
      <span className="text-[15px] font-medium">
        {categoryLabel(e.category)}
        {!e.editable && <span className="block text-xs font-normal text-zinc-500">{e.entries} entries · edit in Spend</span>}
      </span>
      <span className={`flex w-36 items-center rounded-xl border px-3 focus-within:border-amber-400 focus-within:ring-4 focus-within:ring-amber-100 ${e.editable ? "border-zinc-200 bg-white" : "border-transparent bg-zinc-100"}`}>
        <span className="text-zinc-400">₹</span>
        <input
          className="min-h-11 w-full bg-transparent px-1 text-right text-lg font-semibold tabular focus:outline-none read-only:text-zinc-500"
          inputMode="decimal"
          placeholder="0"
          value={e.editable ? exp[i] : amountText(e.paise)}
          readOnly={!e.editable}
          onChange={(ev) => setExp((s) => s.map((x, j) => (j === i ? ev.target.value : x)))}
          aria-label={categoryLabel(e.category)}
        />
      </span>
    </label>
  );
  const extra = (list: { category: string; paise: number }[]) =>
    list.map((e) => (
      <p key={e.category} className="flex min-h-12 items-center justify-between px-4 text-sm text-zinc-600">
        <span>
          {e.category} <span className="text-xs text-zinc-400">· from Spend</span>
        </span>
        <span className="font-semibold tabular">{formatPaise(e.paise)}</span>
      </p>
    ));

  return (
    <>
      <div className="px-1">
        <h2 className="text-lg font-bold tracking-tight">Monthly expenses</h2>
        <p className="text-sm text-zinc-500">Leave a line empty if there was no such expense.</p>
      </div>

      <section className="overflow-hidden rounded-2xl border border-zinc-200/80 bg-white">
        <h3 className="flex items-center gap-2 px-4 pb-1 pt-3 text-xs font-bold uppercase tracking-wide text-sky-700">
          <Droplets size={14} /> Water · split by litres used
        </h3>
        <div className="divide-y divide-zinc-100">
          {indexed.filter(({ e }) => isWaterCategory(e.category)).map(field)}
          {extra(extraExpenses.filter((e) => isWaterCategory(e.category)))}
        </div>
        <div className="flex items-center justify-between bg-sky-50 px-4 py-3 text-sm tabular text-sky-900">
          <span>
            <AnimatedNumber value={bill.waterPoolPaise} format={fmtPaise} /> ÷ {formatNumber(bill.totalLitres)} L
          </span>
          <strong>
            = <AnimatedNumber value={bill.pricePerLitre} format={fmtRate} />
            /L
          </strong>
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-zinc-200/80 bg-white">
        <h3 className="flex items-center gap-2 px-4 pb-1 pt-3 text-xs font-bold uppercase tracking-wide text-violet-700">
          <Users size={14} /> Common · shared equally by 12
        </h3>
        <div className="divide-y divide-zinc-100">
          {indexed.filter(({ e }) => !isWaterCategory(e.category)).map(field)}
          {extra(extraExpenses.filter((e) => !isWaterCategory(e.category)))}
        </div>
        <div className="flex items-center justify-between bg-violet-50 px-4 py-3 text-sm tabular text-violet-900">
          <span>
            <AnimatedNumber value={bill.commonPoolPaise} format={fmtPaise} /> ÷ 12
          </span>
          <strong>
            = <AnimatedNumber value={bill.commonPerFlat} format={fmtCommon} />
            /flat
          </strong>
        </div>
      </section>
    </>
  );
}

/* ───────── Step 3: review ───────── */

function ReviewStep({
  month,
  bill,
  carried,
  dirty,
  hasBill,
  society,
  billText,
  fin,
}: {
  month: string;
  bill: ReturnType<typeof computeBill>;
  carried: number;
  dirty: boolean;
  hasBill: boolean;
  society: string;
  billText: string | null;
  fin: ReturnType<typeof useAction>;
}) {
  const [openFlat, setOpenFlat] = useState<string | null>(null);
  return (
    <>
      <section className="relative overflow-hidden rounded-3xl bg-zinc-900 p-5 text-white">
        <div className="absolute -right-10 -top-10 size-40 rounded-full bg-amber-400/20 blur-2xl" />
        <p className="text-xs font-medium uppercase tracking-wider text-zinc-400">To collect · {monthLabel(month)}</p>
        <AnimatedNumber value={bill.totalRupees} format={fmtRupees} className="mt-1 block text-4xl font-bold tracking-tight" />
        <div className="mt-4 grid grid-cols-3 gap-2 text-xs tabular">
          <Mini label="Water" value={formatPaise(bill.waterPoolPaise)} />
          <Mini label="Common" value={formatPaise(bill.commonPoolPaise)} />
          <Mini label="Carried dues" value={formatPaise(carried)} />
        </div>
        {bill.totalRupees * 100 !== bill.exactTotalPaise && (
          <p className="mt-3 text-[11px] text-zinc-400">Exact {formatPaise(bill.exactTotalPaise)}; each flat is rounded to the rupee.</p>
        )}
      </section>

      {bill.warnings.length > 0 && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <p className="mb-1 flex items-center gap-1.5 font-semibold">
            <AlertTriangle size={16} /> Check before sending
          </p>
          <ul className="list-disc space-y-0.5 pl-5">
            {bill.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      <section className="overflow-hidden rounded-2xl border border-zinc-200/80 bg-white">
        <h3 className="px-4 pb-2 pt-3 text-sm font-semibold text-zinc-500">Per flat · tap for details</h3>
        <ul className="divide-y divide-zinc-100">
          {bill.lines.map((l) => (
            <li key={l.flatId}>
              <button type="button" className="flex min-h-12 w-full items-center gap-3 px-4 text-left active:bg-zinc-50" onClick={() => setOpenFlat((o) => (o === l.flatId ? null : l.flatId))} aria-expanded={openFlat === l.flatId}>
                <span className="w-9 font-bold">{l.flatId}</span>
                <span className="flex-1 text-xs tabular text-zinc-500">
                  {formatNumber(l.litres)} L{l.prevPendingPaise > 0 && <span className="ml-1.5 rounded bg-rose-50 px-1 font-medium text-rose-700">+dues</span>}
                </span>
                <span className="font-bold tabular">₹{formatNumber(l.total)}</span>
                <ChevronDown size={16} className={`text-zinc-300 transition ${openFlat === l.flatId ? "rotate-180" : ""}`} />
              </button>
              <AnimatePresence initial={false}>
                {openFlat === l.flatId && (
                  <motion.div initial={{ height: 0 }} animate={{ height: "auto" }} exit={{ height: 0 }} className="overflow-hidden">
                    <div className="space-y-1 bg-zinc-50 px-4 py-3 text-sm tabular">
                      <Line k={`Water · ${formatNumber(l.litres)} L${l.from !== null ? ` (${l.from} → ${l.to})` : ""}`} v={formatPaise(l.waterPaise)} />
                      <Line k="Common" v={formatPaise(l.commonPaise)} />
                      <Line k={`Previous pending${l.prevPendingOverridden ? " (edited)" : ""}`} v={formatPaise(l.prevPendingPaise)} />
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </li>
          ))}
        </ul>
      </section>

      {hasBill ? (
        <section className="space-y-3 rounded-2xl border border-zinc-200/80 bg-white p-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold">Share &amp; finalize</h3>
            <span className="flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700 ring-1 ring-amber-200">Draft · editable</span>
          </div>
          {dirty && <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">Save the draft first. Sharing and finalizing use the saved numbers.</p>}
          <BillShare month={month} society={society} billText={billText} disabled={dirty} />
          <div className="pt-1">
            <SlideToConfirm
              label={`Slide to finalize ₹${formatNumber(bill.totalRupees)}`}
              disabled={dirty || fin.pending}
              icon={<Lock size={18} />}
              onConfirm={() => fin.run(() => finalizeBill(month))}
            />
            <p className="mt-2 text-xs text-zinc-500">Finalizing freezes every flat&apos;s amount. You can reopen it later; it&apos;s recorded in history.</p>
          </div>
          <ResultNote result={fin.result} />
        </section>
      ) : (
        <p className="rounded-2xl border border-dashed border-zinc-300 p-4 text-center text-sm text-zinc-500">Save the draft to share the bill and finalize it.</p>
      )}
    </>
  );
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-white/10 px-2.5 py-2">
      <p className="text-[10px] uppercase tracking-wide text-zinc-400">{label}</p>
      <p className="font-semibold">{value}</p>
    </div>
  );
}

function Line({ k, v }: { k: string; v: string }) {
  return (
    <p className="flex justify-between gap-3">
      <span className="text-zinc-500">{k}</span>
      <span>{v}</span>
    </p>
  );
}
