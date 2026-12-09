"use client";

import { Droplets, Lock, Plus, Receipt, Trash2, Users, Wallet, Wrench } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { addExpense, deleteRecord, updateExpense, type ExpenseInput } from "@/app/actions";
import { categoryLabel, COMMON_CATEGORIES, isWaterCategory, SHEET_CATEGORIES, WATER_CATEGORIES } from "@/lib/constants";
import { formatPaise, toPaise } from "@/lib/money";
import { addMonths, monthLabel, monthOfDate, shortDate, todayIST } from "@/lib/months";
import { AnimatedNumber, btn, Field, input, ResultNote, Sheet, spring, useAction } from "./ui";

export interface ExpenseItem {
  id: number;
  month: string;
  date: string;
  category: string;
  amount: string;
  details: string | null;
  paidBy: string | null;
  mode: string | null;
}

const COLORS: Record<string, string> = {
  "Manjeera water": "#0ea5e9",
  "Water tanker": "#38bdf8",
  "Watchman salary": "#8b5cf6",
  "Power bill": "#f59e0b",
  "Dust collection": "#84cc16",
  Cleaning: "#14b8a6",
  Repairs: "#f97316",
  Lift: "#ec4899",
  Plumbing: "#6366f1",
  Other: "#a8a29e",
};

const GROUPS = [
  { key: "water", label: "Water", sub: "split by litres", color: "#0ea5e9" },
  { key: "common", label: "Monthly shared", sub: "÷ 12", color: "#8b5cf6" },
  { key: "oneoff", label: "Repairs & one-off", sub: "÷ 12", color: "#f97316" },
] as const;
const groupOf = (c: string) => (isWaterCategory(c) ? "water" : (SHEET_CATEGORIES as readonly string[]).includes(c) ? "common" : "oneoff");
const fmtTotal = (n: number) => formatPaise(Math.round(n));

export function Expenses({ month, items, frozen }: { month: string; items: ExpenseItem[]; frozen: boolean }) {
  const [editing, setEditing] = useState<ExpenseItem | "new" | null>(null);
  const total = items.reduce((s, e) => s + toPaise(e.amount), 0);
  const byCat = new Map<string, number>();
  for (const e of items) byCat.set(e.category, (byCat.get(e.category) ?? 0) + toPaise(e.amount));
  const cats = [...byCat.entries()].sort((a, b) => b[1] - a[1]);
  const groups = GROUPS.map((g) => ({ ...g, paise: items.filter((e) => groupOf(e.category) === g.key).reduce((s, e) => s + toPaise(e.amount), 0) }));

  return (
    <>
      <section className="rounded-3xl border border-zinc-200/80 bg-white p-4">
        <div className="flex items-center gap-4">
          <Donut parts={groups.map((g) => ({ value: g.paise, color: g.color }))}>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-zinc-400">Spent</p>
            <AnimatedNumber value={total} format={fmtTotal} className="text-base font-bold tracking-tight" />
          </Donut>
          <ul className="flex-1 space-y-2.5">
            {groups.map((g) => (
              <li key={g.key}>
                <p className="flex items-center justify-between gap-2 text-sm">
                  <span className="flex items-center gap-2 font-medium">
                    <span className="size-2.5 rounded-full" style={{ background: g.color }} />
                    {g.label}
                  </span>
                  <span className="font-semibold tabular">{formatPaise(g.paise)}</span>
                </p>
                <p className="pl-[18px] text-xs text-zinc-400">
                  {g.sub}
                  {total > 0 && ` · ${Math.round((g.paise / total) * 100)}%`}
                </p>
              </li>
            ))}
          </ul>
        </div>
        {cats.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-1.5 border-t border-zinc-100 pt-3">
            {cats.map(([c, v]) => (
              <span key={c} className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 px-2.5 py-1 text-xs text-zinc-600">
                <span className="size-2 rounded-full" style={{ background: COLORS[c] ?? "#a8a29e" }} />
                {categoryLabel(c)} <strong className="tabular text-zinc-800">{formatPaise(v)}</strong>
              </span>
            ))}
          </div>
        )}
      </section>

      {frozen ? (
        <p className="flex gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          <Lock size={16} className="mt-0.5 shrink-0" /> The {monthLabel(month)} bill is finalized. Changes here are saved but don&apos;t change that bill unless you reopen it.
        </p>
      ) : (
        <p className="flex gap-2 rounded-2xl bg-zinc-100 px-4 py-3 text-sm text-zinc-600">
          <Receipt size={16} className="mt-0.5 shrink-0" /> Everything here flows into the {monthLabel(month)} bill automatically.
        </p>
      )}

      {items.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-zinc-300 py-10 text-center">
          <Wallet size={28} className="mx-auto text-zinc-300" />
          <p className="mt-2 text-sm text-zinc-500">No expenses for {monthLabel(month)} yet</p>
        </div>
      ) : (
        <ul className="divide-y divide-zinc-100 overflow-hidden rounded-3xl border border-zinc-200/80 bg-white">
          <AnimatePresence initial={false}>
            {items.map((e) => (
              <motion.li key={e.id} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <button type="button" onClick={() => setEditing(e)} className="flex min-h-16 w-full items-center gap-3 px-4 py-2 text-left active:bg-zinc-50">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl" style={{ background: `${COLORS[e.category] ?? "#a8a29e"}1f`, color: COLORS[e.category] ?? "#78716c" }}>
                    {isWaterCategory(e.category) ? <Droplets size={18} /> : groupOf(e.category) === "oneoff" ? <Wrench size={18} /> : <Users size={18} />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{categoryLabel(e.category)}</span>
                    <span className="block truncate text-xs text-zinc-500">
                      {shortDate(e.date, true)}
                      {e.details ? ` · ${e.details}` : ""}
                      {e.paidBy ? ` · by ${e.paidBy}` : ""}
                    </span>
                  </span>
                  <span className="shrink-0 font-semibold tabular">{formatPaise(toPaise(e.amount))}</span>
                </button>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}

      {/* Floating add button, above the tab bar */}
      <motion.button
        type="button"
        onClick={() => setEditing("new")}
        whileTap={{ scale: 0.92 }}
        initial={{ scale: 0, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={spring}
        className="fixed bottom-[calc(6.25rem+env(safe-area-inset-bottom))] right-[max(1rem,calc(50%-15rem))] z-30 flex h-14 items-center gap-2 rounded-full bg-amber-400 pl-4 pr-5 font-semibold text-zinc-900 shadow-[0_10px_30px_rgba(245,158,11,0.45)]"
      >
        <Plus size={20} strokeWidth={2.6} /> Add expense
      </motion.button>

      <Sheet open={editing !== null} onClose={() => setEditing(null)} title={editing === "new" ? "Add expense" : "Edit expense"}>
        {editing !== null && (
          <ExpenseForm key={editing === "new" ? "new" : editing.id} item={editing === "new" ? null : editing} pageMonth={month} onDone={() => setEditing(null)} />
        )}
      </Sheet>
    </>
  );
}

function Donut({ parts, children }: { parts: { value: number; color: string }[]; children: React.ReactNode }) {
  const total = parts.reduce((s, p) => s + p.value, 0);
  const r = 42;
  const c = 2 * Math.PI * r;
  const starts = parts.map((_, i) => parts.slice(0, i).reduce((s, p) => s + (total ? (p.value / total) * c : 0), 0));
  return (
    <div className="relative size-32 shrink-0">
      <svg viewBox="0 0 100 100" className="size-full -rotate-90">
        <circle cx="50" cy="50" r={r} fill="none" stroke="#f4f4f5" strokeWidth="12" />
        {total > 0 &&
          parts.map((p, i) => {
            const len = (p.value / total) * c;
            const gap = p.value > 0 && len < c ? 1.2 : 0;
            return (
              <motion.circle
                key={i}
                cx="50"
                cy="50"
                r={r}
                fill="none"
                stroke={p.color}
                strokeWidth="12"
                strokeDashoffset={-starts[i]}
                initial={{ strokeDasharray: `0 ${c}` }}
                animate={{ strokeDasharray: `${Math.max(0, len - gap)} ${c}` }}
                transition={{ duration: 0.8, delay: i * 0.12, ease: [0.22, 1, 0.36, 1] }}
              />
            );
          })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center tabular">{children}</div>
    </div>
  );
}

function ExpenseForm({ item, pageMonth, onDone }: { item: ExpenseItem | null; pageMonth: string; onDone: () => void }) {
  const today = todayIST();
  const [v, setV] = useState<ExpenseInput>({
    date: item?.date ?? today,
    month: item?.month ?? monthOfDate(today),
    category: item?.category ?? "Manjeera water",
    amount: item?.amount.replace(/\.00$/, "") ?? "",
    details: item?.details ?? "",
    paidBy: item?.paidBy ?? "",
    mode: item?.mode ?? "",
  });
  const [monthTouched, setMonthTouched] = useState(!!item);
  const save = useAction();
  const del = useAction();
  const set = (k: keyof ExpenseInput, val: string) => setV((s) => ({ ...s, [k]: val }));
  const monthChoices = [-2, -1, 0, 1].map((d) => addMonths(monthOfDate(v.date || today), d));
  if (!monthChoices.includes(v.month)) monthChoices.unshift(v.month);

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        save.run(() => (item ? updateExpense(item.id, v) : addExpense(v)), onDone);
      }}
    >
      <div className="grid grid-cols-2 gap-3">
        <Field label="Date paid">
          <input
            className={input}
            type="date"
            value={v.date}
            required
            onChange={(e) => {
              set("date", e.target.value);
              if (!monthTouched && e.target.value) set("month", monthOfDate(e.target.value));
            }}
          />
        </Field>
        <Field label="For bill month" hint={v.month !== pageMonth ? `Not ${monthLabel(pageMonth)}` : undefined}>
          <select
            className={input}
            value={v.month}
            onChange={(e) => {
              setMonthTouched(true);
              set("month", e.target.value);
            }}
          >
            {monthChoices.map((m) => (
              <option key={m} value={m}>
                {monthLabel(m)}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <div className="flex items-center rounded-2xl border border-zinc-200 bg-white px-4 focus-within:border-amber-400 focus-within:ring-4 focus-within:ring-amber-100">
        <span className="text-2xl font-semibold text-zinc-400">₹</span>
        <input className="min-h-16 w-full bg-transparent px-2 text-3xl font-bold tabular tracking-tight focus:outline-none" inputMode="decimal" value={v.amount} onChange={(e) => set("amount", e.target.value)} placeholder="0" aria-label="Amount" required />
      </div>
      <div className="space-y-2">
        <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-sky-700"><Droplets size={13} /> Water · split by litres</p>
        <CategoryChips options={WATER_CATEGORIES} value={v.category} onChange={(c) => set("category", c)} />
        <p className="flex items-center gap-1.5 pt-1 text-xs font-bold uppercase tracking-wide text-violet-700"><Users size={13} /> Shared equally ÷ 12</p>
        <CategoryChips options={COMMON_CATEGORIES} value={v.category} onChange={(c) => set("category", c)} />
      </div>
      <Field label="Details (optional)">
        <input className={input} value={v.details} onChange={(e) => set("details", e.target.value)} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Paid by">
          <input className={input} value={v.paidBy} onChange={(e) => set("paidBy", e.target.value)} />
        </Field>
        <Field label="Mode">
          <input className={input} value={v.mode} onChange={(e) => set("mode", e.target.value)} list="expense-modes" />
          <datalist id="expense-modes">
            <option value="Cash" />
            <option value="UPI" />
            <option value="Bank" />
          </datalist>
        </Field>
      </div>
      <button className={`${btn.primary} w-full`} disabled={save.pending}>
        {save.pending ? "Saving…" : item ? "Save changes" : "Add expense"}
      </button>
      <ResultNote result={save.result} />
      {item && (
        <>
          <button
            type="button"
            className={`${btn.danger} w-full`}
            disabled={del.pending}
            onClick={() =>
              confirm(`Move this ${item.category} expense to Trash?`) &&
              del.run(() => deleteRecord("expense", String(item.id)), onDone)
            }
          >
            <Trash2 size={16} /> Move to Trash
          </button>
          <ResultNote result={del.result} />
        </>
      )}
    </form>
  );
}

function CategoryChips({ options, value, onChange }: { options: readonly string[]; value: string; onChange: (c: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((c) => (
        <button
          key={c}
          type="button"
          onClick={() => onChange(c)}
          aria-pressed={value === c}
          className={`min-h-10 rounded-full border px-3 text-sm font-medium transition active:scale-95 ${value === c ? "border-zinc-900 bg-zinc-900 text-white" : "border-zinc-200 bg-white text-zinc-600"}`}
        >
          {categoryLabel(c)}
        </button>
      ))}
    </div>
  );
}
