"use client";

import { useState } from "react";
import { addExpense, deleteRecord, updateExpense, type ExpenseInput } from "@/app/actions";
import { COMMON_CATEGORIES, WATER_CATEGORIES, isWaterCategory } from "@/lib/constants";
import { formatPaise, toPaise } from "@/lib/money";
import { addMonths, monthLabel, monthOfDate, shortDate, todayIST } from "@/lib/months";
import { btn, Card, Field, input, ResultNote, Sheet, useAction } from "./ui";

export interface ExpenseItem {
  id: number;
  month: string;
  date: string;
  category: string;
  amount: string;
  details: string | null;
  paidBy: string | null;
  mode: string | null;
  linkedToSalary: boolean;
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

export function Expenses({ month, items, frozen }: { month: string; items: ExpenseItem[]; frozen: boolean }) {
  const [editing, setEditing] = useState<ExpenseItem | "new" | null>(null);
  const total = items.reduce((s, e) => s + toPaise(e.amount), 0);
  const byCat = new Map<string, number>();
  for (const e of items) byCat.set(e.category, (byCat.get(e.category) ?? 0) + toPaise(e.amount));
  const cats = [...byCat.entries()].sort((a, b) => b[1] - a[1]);
  const water = items.filter((e) => isWaterCategory(e.category)).reduce((s, e) => s + toPaise(e.amount), 0);

  return (
    <>
      <Card className="space-y-3 tabular">
        <div className="flex items-baseline justify-between">
          <p className="text-sm text-stone-500">Spent · {monthLabel(month)}</p>
          <p className="text-2xl font-bold">{formatPaise(total)}</p>
        </div>
        {total > 0 && (
          <div className="flex h-4 w-full overflow-hidden rounded-full bg-stone-100">
            {cats.map(([c, v]) => (
              <div key={c} style={{ width: `${(v / total) * 100}%`, background: COLORS[c] ?? "#a8a29e" }} title={`${c}: ${formatPaise(v)}`} />
            ))}
          </div>
        )}
        <ul className="grid grid-cols-1 gap-1 text-sm">
          {cats.map(([c, v]) => (
            <li key={c} className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <span className="inline-block size-3 rounded-sm" style={{ background: COLORS[c] ?? "#a8a29e" }} />
                {c}
                <span className="text-xs text-stone-400">{isWaterCategory(c) ? "split by meter" : "shared equally"}</span>
              </span>
              <span className="font-medium">{formatPaise(v)}</span>
            </li>
          ))}
        </ul>
        {total > 0 && (
          <p className="border-t border-stone-100 pt-2 text-xs text-stone-500">
            Water {formatPaise(water)} (split by meter) · Shared {formatPaise(total - water)} (÷ 12)
          </p>
        )}
      </Card>

      {frozen && (
        <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">
          🔒 The {monthLabel(month)} bill is finalized. Changes here are saved but won&apos;t change that bill unless it&apos;s reopened.
        </p>
      )}

      <button type="button" className={`${btn.primary} w-full`} onClick={() => setEditing("new")}>
        + Add expense
      </button>

      {items.length === 0 ? (
        <p className="py-6 text-center text-stone-500">No expenses for {monthLabel(month)} yet.</p>
      ) : (
        <ul className="divide-y divide-stone-100 rounded-2xl border border-stone-200 bg-white">
          {items.map((e) => (
            <li key={e.id}>
              <button type="button" onClick={() => setEditing(e)} className="flex min-h-14 w-full items-center justify-between gap-3 px-3 py-2 text-left active:bg-stone-50">
                <span className="min-w-0">
                  <span className="flex items-center gap-2 font-medium">
                    <span className="inline-block size-2.5 shrink-0 rounded-full" style={{ background: COLORS[e.category] ?? "#a8a29e" }} />
                    {e.category}
                  </span>
                  <span className="block truncate text-xs text-stone-500">
                    {shortDate(e.date, true)}
                    {e.details ? ` · ${e.details}` : ""}
                    {e.paidBy ? ` · paid by ${e.paidBy}` : ""}
                  </span>
                </span>
                <span className="shrink-0 font-semibold tabular">{formatPaise(toPaise(e.amount))}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <Sheet open={editing !== null} onClose={() => setEditing(null)} title={editing === "new" ? "Add expense" : "Edit expense"}>
        {editing !== null && (
          <ExpenseForm key={editing === "new" ? "new" : editing.id} item={editing === "new" ? null : editing} pageMonth={month} onDone={() => setEditing(null)} />
        )}
      </Sheet>
    </>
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
      {item?.linkedToSalary && (
        <p className="rounded-xl bg-violet-50 px-3 py-2 text-sm text-violet-900">Created from the Staff screen. Changes here update that salary entry too.</p>
      )}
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
      <Field label="Category" hint={isWaterCategory(v.category) ? "Split by meter (litres)" : "Shared equally ÷ 12"}>
        <select className={input} value={v.category} onChange={(e) => set("category", e.target.value)}>
          <optgroup label="Water · split by meter">
            {WATER_CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </optgroup>
          <optgroup label="Shared equally">
            {COMMON_CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </optgroup>
        </select>
      </Field>
      <Field label="Amount ₹">
        <input className={`${input} tabular`} inputMode="decimal" value={v.amount} onChange={(e) => set("amount", e.target.value)} required />
      </Field>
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
              confirm(`Move this ${item.category} expense to Trash?${item.linkedToSalary ? " The linked salary entry goes too." : ""}`) &&
              del.run(() => deleteRecord("expense", String(item.id)), onDone)
            }
          >
            Delete
          </button>
          <ResultNote result={del.result} />
        </>
      )}
    </form>
  );
}
