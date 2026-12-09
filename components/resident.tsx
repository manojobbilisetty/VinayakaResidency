"use client";

import { Check, ChevronDown, Droplets, IndianRupee, Users } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { formatNumber, formatPaise } from "@/lib/money";
import { monthLabel, shortDate } from "@/lib/months";
import { btn, CopyButton } from "./ui";

export interface ResidentRow {
  flatId: string;
  litres: number;
  waterPaise: number;
  commonPaise: number;
  prevPendingPaise: number;
  total: number;
  duePaise: number;
  status: "paid" | "part" | "pending";
  lastPaidOn: string | null;
}

/** UPI deep link; opens PhonePe / GPay / Paytm with the amount filled in. */
export function upiLink(upiId: string, payee: string, paise: number | null, note: string) {
  const q = new URLSearchParams({ pa: upiId, pn: payee, cu: "INR", tn: note });
  if (paise) q.set("am", (paise / 100).toFixed(2));
  return `upi://pay?${q.toString().replace(/\+/g, "%20").replace(/%40/g, "@")}`;
}

export function ResidentFlats({ rows, month, society, upiId, upiNumber }: { rows: ResidentRow[]; month: string; society: string; upiId: string; upiNumber: string }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <ul className="divide-y divide-zinc-100 overflow-hidden rounded-3xl border border-zinc-200/80 bg-white">
      {rows.map((r) => (
        <li key={r.flatId}>
          <button type="button" onClick={() => setOpen((o) => (o === r.flatId ? null : r.flatId))} aria-expanded={open === r.flatId} className="flex min-h-16 w-full items-center gap-3 px-4 text-left active:bg-zinc-50">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-zinc-100 text-sm font-bold">{r.flatId}</span>
            <span className="flex-1">
              <span className="block font-bold tabular">₹{formatNumber(r.total)}</span>
              <span className="block text-xs text-zinc-500 tabular">
                {formatNumber(r.litres)} L{r.prevPendingPaise > 0 && ` · incl. pending ${formatPaise(r.prevPendingPaise)}`}
              </span>
            </span>
            <Badge row={r} />
            <ChevronDown size={16} className={`text-zinc-300 transition ${open === r.flatId ? "rotate-180" : ""}`} />
          </button>
          <AnimatePresence initial={false}>
            {open === r.flatId && (
              <motion.div initial={{ height: 0 }} animate={{ height: "auto" }} exit={{ height: 0 }} className="overflow-hidden">
                <div className="space-y-3 bg-zinc-50 px-4 py-3">
                  <div className="space-y-1 text-sm tabular">
                    <Line k={`Water · ${formatNumber(r.litres)} L`} v={formatPaise(r.waterPaise)} />
                    <Line k="Common share" v={formatPaise(r.commonPaise)} />
                    {r.prevPendingPaise > 0 && <Line k="Previous pending" v={formatPaise(r.prevPendingPaise)} />}
                  </div>
                  {r.duePaise > 0 && (
                    <div className="grid grid-cols-2 gap-2">
                      {upiId ? (
                        <a href={upiLink(upiId, society, r.duePaise, `Flat ${r.flatId} ${monthLabel(month)}`)} className={`${btn.primary} col-span-2`}>
                          <IndianRupee size={17} /> Pay {formatPaise(r.duePaise)} via UPI
                        </a>
                      ) : null}
                      <CopyButton label={`Copy ${upiNumber}`} text={upiNumber} className={`${btn.secondary} ${upiId ? "" : "col-span-2"}`} />
                      {upiId && <CopyButton label="Copy UPI ID" text={upiId} className={btn.secondary} />}
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </li>
      ))}
    </ul>
  );
}

function Badge({ row }: { row: ResidentRow }) {
  if (row.status === "paid")
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
        <Check size={12} strokeWidth={3} /> Paid{row.lastPaidOn ? ` ${shortDate(row.lastPaidOn)}` : ""}
      </span>
    );
  if (row.status === "part") return <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700 ring-1 ring-amber-200">{formatPaise(row.duePaise)} left</span>;
  return <span className="rounded-full bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-700 ring-1 ring-rose-200">Due</span>;
}

function Line({ k, v }: { k: string; v: string }) {
  return (
    <p className="flex justify-between gap-3">
      <span className="text-zinc-500">{k}</span>
      <span>{v}</span>
    </p>
  );
}

export function RateCards({ waterPaise, litres, rate, commonPaise, perFlat }: { waterPaise: number; litres: number; rate: number; commonPaise: number; perFlat: number }) {
  return (
    <div className="grid grid-cols-2 gap-2 tabular">
      <div className="rounded-2xl border border-zinc-200/80 bg-white p-3">
        <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-sky-700">
          <Droplets size={13} /> Water
        </p>
        <p className="mt-1 text-lg font-bold">₹{rate.toFixed(4)}<span className="text-sm font-medium text-zinc-500">/L</span></p>
        <p className="text-xs text-zinc-500">{formatPaise(waterPaise)} ÷ {formatNumber(litres)} L</p>
      </div>
      <div className="rounded-2xl border border-zinc-200/80 bg-white p-3">
        <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-violet-700">
          <Users size={13} /> Common
        </p>
        <p className="mt-1 text-lg font-bold">₹{perFlat.toFixed(2)}<span className="text-sm font-medium text-zinc-500">/flat</span></p>
        <p className="text-xs text-zinc-500">{formatPaise(commonPaise)} ÷ 12</p>
      </div>
    </div>
  );
}
