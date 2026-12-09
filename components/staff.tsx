"use client";

import { useState } from "react";
import { addSalaryEntry, deleteRecord, updateStaff } from "@/app/actions";
import { formatPaise, toPaise } from "@/lib/money";
import { monthLabel, shortDate, todayIST } from "@/lib/months";
import { btn, Card, Field, input, ResultNote, Sheet, useAction } from "./ui";

export interface StaffView {
  id: number;
  name: string;
  role: string;
  monthlySalary: string;
  phone: string | null;
  outstandingPaise: number;
  entries: { id: number; month: string; type: "salary" | "advance" | "deduction" | "bonus"; amount: string; paidOn: string; note: string | null }[];
}

type Kind = "salary" | "advance" | "deduction" | "bonus";
const TITLES: Record<Kind, string> = { salary: "Pay salary", advance: "Record advance", deduction: "Record deduction", bonus: "Record bonus" };
const TYPE_STYLE: Record<Kind, string> = {
  salary: "bg-violet-100 text-violet-800",
  advance: "bg-amber-100 text-amber-800",
  deduction: "bg-sky-100 text-sky-800",
  bonus: "bg-emerald-100 text-emerald-800",
};

export function StaffCard({ s, month }: { s: StaffView; month: string }) {
  const [sheet, setSheet] = useState<Kind | "edit" | null>(null);
  const del = useAction();
  const paidThisMonth = s.entries.find((e) => e.type === "salary" && e.month === month);
  return (
    <>
      <Card className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-xs font-semibold uppercase text-stone-500">{s.role}</p>
            <p className="text-xl font-bold">{s.name}</p>
            {s.phone && (
              <a href={`tel:${s.phone}`} className="text-sm text-amber-800 underline">
                {s.phone}
              </a>
            )}
          </div>
          <button type="button" className={btn.ghost} onClick={() => setSheet("edit")}>
            Edit
          </button>
        </div>
        <div className="grid grid-cols-2 gap-3 tabular">
          <div className="rounded-xl bg-stone-50 p-3">
            <p className="text-xs text-stone-500">Monthly salary</p>
            <p className="text-lg font-bold">{formatPaise(toPaise(s.monthlySalary))}</p>
          </div>
          <div className={`rounded-xl p-3 ${s.outstandingPaise > 0 ? "bg-amber-50" : "bg-stone-50"}`}>
            <p className="text-xs text-stone-500">Advance outstanding</p>
            <p className={`text-lg font-bold ${s.outstandingPaise > 0 ? "text-amber-700" : ""}`}>{formatPaise(s.outstandingPaise)}</p>
          </div>
        </div>
        <p className={`rounded-xl px-3 py-2 text-sm ${paidThisMonth ? "bg-emerald-50 text-emerald-800" : "bg-stone-100 text-stone-700"}`}>
          {paidThisMonth
            ? `✓ ${monthLabel(month)} salary paid on ${shortDate(paidThisMonth.paidOn, true)}`
            : `${monthLabel(month)} salary not paid yet`}
        </p>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className={`${btn.primary} col-span-2`} onClick={() => setSheet("salary")} disabled={!!paidThisMonth}>
            Pay {monthLabel(month)} salary
          </button>
          <button type="button" className={btn.secondary} onClick={() => setSheet("advance")}>
            Advance
          </button>
          <button type="button" className={btn.secondary} onClick={() => setSheet("deduction")} disabled={s.outstandingPaise === 0}>
            Deduction
          </button>
          <button type="button" className={`${btn.secondary} col-span-2`} onClick={() => setSheet("bonus")}>
            Bonus
          </button>
        </div>
        {s.outstandingPaise > 0 && (
          <p className="text-xs text-stone-500">Advances are not expenses: balance in hand includes {formatPaise(s.outstandingPaise)} given as advance until it is deducted from salary.</p>
        )}
      </Card>

      <section>
        <h2 className="mb-2 font-semibold">History</h2>
        {s.entries.length === 0 ? (
          <p className="text-sm text-stone-500">Nothing recorded yet.</p>
        ) : (
          <ul className="divide-y divide-stone-100 rounded-2xl border border-stone-200 bg-white">
            {s.entries.map((e) => (
              <li key={e.id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                <div>
                  <span className={`mr-2 rounded px-1.5 py-0.5 text-xs font-semibold capitalize ${TYPE_STYLE[e.type]}`}>{e.type}</span>
                  <span className="font-semibold tabular">{formatPaise(toPaise(e.amount))}</span>
                  <div className="text-xs text-stone-500">
                    {monthLabel(e.month)} · {shortDate(e.paidOn, true)}
                    {e.note ? ` · ${e.note}` : ""}
                  </div>
                </div>
                <button
                  type="button"
                  className="min-h-10 rounded-lg px-2 text-xs text-red-700 active:bg-red-50"
                  disabled={del.pending}
                  onClick={() =>
                    confirm(`Move this ${e.type} entry to Trash?${e.type === "salary" || e.type === "bonus" ? " Its Watchman salary expense goes too." : ""}`) &&
                    del.run(() => deleteRecord("salary_entry", String(e.id)))
                  }
                >
                  Delete
                </button>
              </li>
            ))}
          </ul>
        )}
        <ResultNote result={del.result} />
      </section>

      <Sheet open={sheet !== null} onClose={() => setSheet(null)} title={sheet === "edit" ? "Edit staff" : sheet ? TITLES[sheet] : ""}>
        {sheet === "edit" && <EditStaff s={s} onDone={() => setSheet(null)} />}
        {sheet && sheet !== "edit" && <EntryForm key={sheet} kind={sheet} s={s} month={month} onDone={() => setSheet(null)} />}
      </Sheet>
    </>
  );
}

function EntryForm({ kind, s, month, onDone }: { kind: Kind; s: StaffView; month: string; onDone: () => void }) {
  const [amount, setAmount] = useState(
    kind === "salary" ? s.monthlySalary.replace(/\.00$/, "") : kind === "deduction" ? (s.outstandingPaise / 100).toString() : "",
  );
  const [paidOn, setPaidOn] = useState(todayIST());
  const [note, setNote] = useState("");
  const [deduct, setDeduct] = useState("");
  const a = useAction();
  let handOver: number | null = null;
  try {
    handOver = kind === "salary" ? toPaise(amount) - toPaise(deduct) : null;
  } catch {
    handOver = null;
  }
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        a.run(() => addSalaryEntry({ staffId: s.id, month, type: kind, amount, paidOn, note, deductAdvance: kind === "salary" ? deduct : undefined }), onDone);
      }}
    >
      <p className="text-sm text-stone-600">
        {kind === "salary" && `Adds a "Watchman salary" expense to ${monthLabel(month)}, so it is shared in that month's bill.`}
        {kind === "bonus" && `Also adds a "Watchman salary" expense to ${monthLabel(month)}.`}
        {kind === "advance" && "Money given ahead of salary. It shows as outstanding until deducted."}
        {kind === "deduction" && "Recovers an outstanding advance."}
      </p>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Amount ₹">
          <input className={`${input} tabular`} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} required />
        </Field>
        <Field label="Date">
          <input className={input} type="date" value={paidOn} onChange={(e) => setPaidOn(e.target.value)} required />
        </Field>
      </div>
      {kind === "salary" && s.outstandingPaise > 0 && (
        <Field label="Deduct from advance ₹" hint={`Outstanding advance: ${formatPaise(s.outstandingPaise)}`}>
          <input className={`${input} tabular`} inputMode="decimal" value={deduct} onChange={(e) => setDeduct(e.target.value)} placeholder="0" />
        </Field>
      )}
      <Field label="Note (optional)">
        <input className={input} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      {kind === "salary" && handOver !== null && (
        <p className="rounded-xl bg-stone-50 px-3 py-2 text-sm">
          Hand over: <strong className="tabular">{formatPaise(Math.max(0, handOver))}</strong>
        </p>
      )}
      <button className={`${btn.primary} w-full`} disabled={a.pending}>
        {a.pending ? "Saving…" : TITLES[kind]}
      </button>
      <ResultNote result={a.result} />
    </form>
  );
}

function EditStaff({ s, onDone }: { s: StaffView; onDone: () => void }) {
  const [name, setName] = useState(s.name);
  const [role, setRole] = useState(s.role);
  const [salary, setSalary] = useState(s.monthlySalary.replace(/\.00$/, ""));
  const [phone, setPhone] = useState(s.phone ?? "");
  const a = useAction();
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        a.run(() => updateStaff(s.id, { name, role, monthlySalary: salary, phone }), onDone);
      }}
    >
      <Field label="Name">
        <input className={input} value={name} onChange={(e) => setName(e.target.value)} required />
      </Field>
      <Field label="Role">
        <input className={input} value={role} onChange={(e) => setRole(e.target.value)} />
      </Field>
      <Field label="Monthly salary ₹">
        <input className={`${input} tabular`} inputMode="decimal" value={salary} onChange={(e) => setSalary(e.target.value)} required />
      </Field>
      <Field label="Phone">
        <input className={input} inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
      </Field>
      <button className={`${btn.primary} w-full`} disabled={a.pending}>
        Save
      </button>
      <ResultNote result={a.result} />
    </form>
  );
}
