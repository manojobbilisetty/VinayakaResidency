/**
 * Billing math for Vinayaka Residency. Pure functions only: no database,
 * no clock, no I/O. Matches the committee's Excel sheet:
 *
 *   water pool   = month's expenses in water categories
 *   common pool  = month's other expenses
 *   litres       = meter to − meter from
 *   price/litre  = water pool ÷ total litres of all flats
 *   water        = litres × price/litre
 *   common       = common pool ÷ 12
 *   maintenance  = round(water + common + previous pending) to the rupee
 *
 * All money is handled in integer paise, and the per-flat amount is computed
 * as one exact fraction (BigInt) before rounding, so there is no float drift.
 */
import { FLAT_IDS, isWaterCategory } from "./constants";
import { toPaise } from "./money";
import { prevMonth } from "./months";

export interface BillFlatInput {
  flatId: string;
  from: number | null;
  to: number | null;
  /** Computed carry-over from last month, in paise. */
  prevPendingPaise: number;
  /** Committee override in paise; wins over the computed value when set. */
  prevPendingOverridePaise?: number | null;
}

export interface BillExpenseInput {
  category: string;
  amount: string | number;
}

export interface BillInput {
  flats: BillFlatInput[];
  expenses: BillExpenseInput[];
  /** Common pool is split this many ways. Always 12 for this building. */
  flatCount?: number;
}

export interface BillLine {
  flatId: string;
  from: number | null;
  to: number | null;
  litres: number;
  waterPaise: number;
  commonPaise: number;
  prevPendingPaise: number;
  prevPendingComputedPaise: number;
  prevPendingOverridden: boolean;
  /** Unrounded maintenance, to the paisa (what the sheet shows before rounding). */
  exactPaise: number;
  /** Maintenance due, rounded to the nearest rupee. */
  total: number;
}

export interface BillResult {
  waterPoolPaise: number;
  commonPoolPaise: number;
  totalLitres: number;
  /** ₹ per litre, for display only. */
  pricePerLitre: number;
  /** ₹ per flat (unrounded), for display only. */
  commonPerFlat: number;
  lines: BillLine[];
  /** Sum of rounded per-flat totals, in rupees. */
  totalRupees: number;
  /** Exact sum before rounding, in paise. */
  exactTotalPaise: number;
  warnings: string[];
}

/** Round a non-negative fraction num/den to the nearest integer, halves up. */
function roundDiv(num: bigint, den: bigint): bigint {
  if (num < BigInt(0)) return -roundDiv(-num, den);
  return (BigInt(2) * num + den) / (BigInt(2) * den);
}

export function computeBill(input: BillInput): BillResult {
  const N = input.flatCount ?? FLAT_IDS.length;
  const warnings: string[] = [];

  let waterPoolPaise = 0;
  let commonPoolPaise = 0;
  for (const e of input.expenses) {
    const p = toPaise(e.amount);
    if (isWaterCategory(e.category)) waterPoolPaise += p;
    else commonPoolPaise += p;
  }

  const litresOf = (f: BillFlatInput): number => {
    if (f.from === null || f.to === null) return 0;
    if (f.to < f.from) return 0;
    return f.to - f.from;
  };
  for (const f of input.flats) {
    if (f.from === null || f.to === null) warnings.push(`Flat ${f.flatId}: meter reading missing`);
    else if (f.to < f.from) warnings.push(`Flat ${f.flatId}: "to" reading is less than "from"`);
  }

  const totalLitres = input.flats.reduce((s, f) => s + litresOf(f), 0);
  if (input.expenses.length === 0) warnings.push("No expenses entered for this month");
  else {
    if (waterPoolPaise === 0) warnings.push("No water expenses (Manjeera / tanker) this month");
    if (commonPoolPaise === 0) warnings.push("No shared expenses this month");
  }
  if (waterPoolPaise > 0 && totalLitres === 0) warnings.push("Water expenses exist but total litres is 0, so water cannot be split");

  const W = BigInt(waterPoolPaise);
  const C = BigInt(commonPoolPaise);
  const n = BigInt(N);
  const L = BigInt(totalLitres);
  const useWater = totalLitres > 0;

  const lines: BillLine[] = input.flats.map((f) => {
    const litres = litresOf(f);
    const overridden = f.prevPendingOverridePaise !== null && f.prevPendingOverridePaise !== undefined;
    const prev = overridden ? (f.prevPendingOverridePaise as number) : f.prevPendingPaise;
    const lit = BigInt(litres);
    const P = BigInt(prev);

    // exact maintenance in paise = lit·W/L + C/N + P  =  num / den
    const den = useWater ? n * L : n;
    const num = useWater ? lit * W * n + C * L + P * n * L : C + P * n;

    const exactPaise = Number(roundDiv(num, den));
    const total = Number(roundDiv(num, den * BigInt(100)));
    return {
      flatId: f.flatId,
      from: f.from,
      to: f.to,
      litres,
      waterPaise: useWater ? Number(roundDiv(lit * W, L)) : 0,
      commonPaise: Number(roundDiv(C, n)),
      prevPendingPaise: prev,
      prevPendingComputedPaise: f.prevPendingPaise,
      prevPendingOverridden: overridden,
      exactPaise,
      total,
    };
  });

  const sumPrev = lines.reduce((s, l) => s + l.prevPendingPaise, 0);
  return {
    waterPoolPaise,
    commonPoolPaise,
    totalLitres,
    pricePerLitre: useWater ? waterPoolPaise / 100 / totalLitres : 0,
    commonPerFlat: commonPoolPaise / 100 / N,
    lines,
    totalRupees: lines.reduce((s, l) => s + l.total, 0),
    exactTotalPaise: waterPoolPaise + commonPoolPaise + sumPrev,
    warnings,
  };
}

/* ------------------------------------------------------------------ */
/* Ledger: bills across months, carrying pending amounts forward.      */
/* ------------------------------------------------------------------ */

export interface LedgerReading {
  month: string;
  flatId: string;
  from: number | null;
  to: number | null;
  prevPendingOverride: string | number | null;
}
export interface LedgerExpense {
  month: string;
  category: string;
  amount: string | number;
}
export interface LedgerPayment {
  flatId: string;
  billMonth: string;
  amount: string | number;
}
export interface LedgerBillRow {
  month: string;
  status: "draft" | "final";
  snapshot: BillResult | null;
}

export interface MonthBill extends BillResult {
  month: string;
  status: "draft" | "final";
  /** "snapshot" when the numbers come from the frozen, finalized copy. */
  source: "live" | "snapshot";
}

export interface LedgerInput {
  flatIds?: readonly string[];
  readings: LedgerReading[];
  expenses: LedgerExpense[];
  payments: LedgerPayment[];
  bills: LedgerBillRow[];
}

/** A month "has a bill" if it has meter readings or a bills row. */
export function billMonths(input: Pick<LedgerInput, "readings" | "bills">): string[] {
  const set = new Set<string>();
  for (const r of input.readings) set.add(r.month);
  for (const b of input.bills) set.add(b.month);
  return [...set].sort();
}

/** Paid amount in paise per "month|flat". */
export function paidIndex(payments: LedgerPayment[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const p of payments) {
    const k = `${p.billMonth}|${p.flatId}`;
    m.set(k, (m.get(k) ?? 0) + toPaise(p.amount));
  }
  return m;
}

/**
 * Compute every month's bill in order. Finalized months use their snapshot;
 * draft months are computed live, with previous pending =
 * max(0, last month's total − payments against last month's bill).
 */
export function computeLedger(input: LedgerInput): Map<string, MonthBill> {
  const flatIds = input.flatIds ?? FLAT_IDS;
  const months = billMonths(input);
  const paid = paidIndex(input.payments);
  const billRow = new Map(input.bills.map((b) => [b.month, b]));
  const out = new Map<string, MonthBill>();

  for (const month of months) {
    const row = billRow.get(month);
    if (row?.status === "final" && row.snapshot) {
      out.set(month, { ...row.snapshot, month, status: "final", source: "snapshot" });
      continue;
    }
    const prev = out.get(prevMonth(month));
    const readings = new Map(input.readings.filter((r) => r.month === month).map((r) => [r.flatId, r]));
    const flats: BillFlatInput[] = flatIds.map((flatId) => {
      const r = readings.get(flatId);
      const prevLine = prev?.lines.find((l) => l.flatId === flatId);
      const prevPendingPaise = prevLine
        ? Math.max(0, prevLine.total * 100 - (paid.get(`${prev!.month}|${flatId}`) ?? 0))
        : 0;
      return {
        flatId,
        from: r?.from ?? null,
        to: r?.to ?? null,
        prevPendingPaise,
        prevPendingOverridePaise:
          r?.prevPendingOverride === null || r?.prevPendingOverride === undefined
            ? null
            : toPaise(r.prevPendingOverride),
      };
    });
    const bill = computeBill({
      flats,
      expenses: input.expenses.filter((e) => e.month === month),
      flatCount: flatIds.length,
    });
    out.set(month, { ...bill, month, status: "draft", source: "live" });
  }
  return out;
}

export type PayStatus = "paid" | "part" | "pending";

export function flatPayStatus(totalRupees: number, paidPaise: number): { duePaise: number; status: PayStatus } {
  const duePaise = Math.max(0, totalRupees * 100 - paidPaise);
  const status: PayStatus = duePaise === 0 ? "paid" : paidPaise > 0 ? "part" : "pending";
  return { duePaise, status };
}

/** The frozen copy stored in bills.snapshot when a bill is finalized. */
export function toSnapshot(bill: MonthBill): BillResult {
  const { month: _month, status: _status, source: _source, ...snapshot } = bill; // eslint-disable-line @typescript-eslint/no-unused-vars
  return snapshot;
}
