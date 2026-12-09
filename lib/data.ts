import "server-only";
import { asc, desc, isNull, isNotNull } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { Expense, Flat, MeterReading, Payment } from "@/db/schema";
import { computeLedger, flatPayStatus, paidIndex, type BillLine, type MonthBill, type PayStatus } from "./billing";
import { DEFAULT_SOCIETY_NAME, DEFAULT_UPI, FLAT_IDS } from "./constants";
import { formatPaise, toPaise } from "./money";
import { currentMonthIST, isMonth, prevMonth } from "./months";

export interface AppSettings {
  societyName: string;
  upiNumber: string;
  openingBalance: string;
  residentToken: string;
}

export async function getSettings(): Promise<AppSettings> {
  const rows = await getDb().select().from(schema.settings).where(isNull(schema.settings.deletedAt));
  const m = new Map(rows.map((r) => [r.key, r.value]));
  return {
    societyName: m.get("society_name") || DEFAULT_SOCIETY_NAME,
    upiNumber: m.get("upi_number") || DEFAULT_UPI,
    openingBalance: m.get("opening_balance") || "0",
    residentToken: m.get("resident_token") || process.env.RESIDENT_TOKEN || "",
  };
}

/** Everything the screens need. The data set is tiny (12 flats), so we load it all. */
export async function loadAll() {
  const db = getDb();
  const live = <T extends { deletedAt: unknown }>(t: T) => isNull(t.deletedAt as never);
  const [flats, readings, expenses, payments, bills, settings] = await Promise.all([
    db.select().from(schema.flats).where(live(schema.flats)).orderBy(asc(schema.flats.id)),
    db.select().from(schema.meterReadings).where(live(schema.meterReadings)),
    db.select().from(schema.expenses).where(live(schema.expenses)).orderBy(asc(schema.expenses.date), asc(schema.expenses.id)),
    db.select().from(schema.payments).where(live(schema.payments)).orderBy(asc(schema.payments.paidOn), asc(schema.payments.id)),
    db.select().from(schema.bills).where(live(schema.bills)),
    getSettings(),
  ]);

  const ledger = computeLedger({
    flatIds: FLAT_IDS,
    readings: readings.map((r) => ({
      month: r.month,
      flatId: r.flatId,
      from: r.readingFrom,
      to: r.readingTo,
      prevPendingOverride: r.prevPendingOverride,
    })),
    expenses,
    payments,
    bills: bills.map((b) => ({ month: b.month, status: b.status, snapshot: b.snapshot ?? null })),
  });

  const balancePaise =
    toPaise(settings.openingBalance) +
    payments.reduce((s, p) => s + toPaise(p.amount), 0) -
    expenses.reduce((s, e) => s + toPaise(e.amount), 0);

  return { flats, readings, expenses, payments, bills, settings, ledger, balancePaise };
}
export type AllData = Awaited<ReturnType<typeof loadAll>>;

/** The latest month that has a bill, else the current month (IST). */
export function defaultMonth(ledger: Map<string, MonthBill>): string {
  const months = [...ledger.keys()].sort();
  return months.at(-1) ?? currentMonthIST();
}

export function resolveMonth(param: string | string[] | undefined, ledger: Map<string, MonthBill>): string {
  const m = Array.isArray(param) ? param[0] : param;
  return isMonth(m) ? m : defaultMonth(ledger);
}

export interface FlatMonthRow {
  flat: Flat;
  line: BillLine | null;
  payments: Payment[];
  paidPaise: number;
  duePaise: number;
  status: PayStatus;
  lastPaidOn: string | null;
}

export interface MonthSummary {
  month: string;
  bill: MonthBill | null;
  rows: FlatMonthRow[];
  expenses: Expense[];
  collectedPaise: number;
  spentPaise: number;
  paidCount: number;
  toCollectPaise: number;
}

export function summariseMonth(all: AllData, month: string): MonthSummary {
  const bill = all.ledger.get(month) ?? null;
  const paid = paidIndex(all.payments);
  const rows: FlatMonthRow[] = all.flats.map((flat) => {
    const line = bill?.lines.find((l) => l.flatId === flat.id) ?? null;
    const pays = all.payments.filter((p) => p.billMonth === month && p.flatId === flat.id);
    const paidPaise = paid.get(`${month}|${flat.id}`) ?? 0;
    const { duePaise, status } = line
      ? flatPayStatus(line.total, paidPaise)
      : { duePaise: 0, status: (paidPaise > 0 ? "paid" : "pending") as PayStatus };
    return { flat, line, payments: pays, paidPaise, duePaise, status, lastPaidOn: pays.at(-1)?.paidOn ?? null };
  });
  const expenses = all.expenses.filter((e) => e.month === month);
  return {
    month,
    bill,
    rows,
    expenses,
    collectedPaise: rows.reduce((s, r) => s + r.paidPaise, 0),
    spentPaise: expenses.reduce((s, e) => s + toPaise(e.amount), 0),
    paidCount: bill ? rows.filter((r) => r.status === "paid").length : 0,
    toCollectPaise: bill ? rows.reduce((s, r) => s + r.duePaise, 0) : 0,
  };
}

/** Rows for the meter-reading editor: saved values, or "from" = last month's "to". */
export function readingFormRows(readings: MeterReading[], month: string) {
  const prev = prevMonth(month);
  return FLAT_IDS.map((flatId) => {
    const cur = readings.find((r) => r.month === month && r.flatId === flatId);
    const last = readings.find((r) => r.month === prev && r.flatId === flatId);
    return {
      flatId,
      from: cur?.readingFrom ?? last?.readingTo ?? null,
      to: cur?.readingTo ?? null,
      override: cur?.prevPendingOverride ?? null,
      fromAutoFilled: !cur && !!last,
    };
  });
}

/** Deleted rows across tables, newest first, for the Trash screen. */
export async function loadTrash() {
  const db = getDb();
  const del = <T extends { deletedAt: unknown }>(t: T) => isNotNull(t.deletedAt as never);
  const [payments, expenses, readings, salary, members] = await Promise.all([
    db.select().from(schema.payments).where(del(schema.payments)),
    db.select().from(schema.expenses).where(del(schema.expenses)),
    db.select().from(schema.meterReadings).where(del(schema.meterReadings)),
    db.select().from(schema.salaryEntries).where(del(schema.salaryEntries)),
    db.select().from(schema.members).where(del(schema.members)),
  ]);
  type Item = { entity: string; id: string; label: string; deletedAt: Date; deletedBy: string | null };
  const items: Item[] = [
    ...payments.map((p) => ({ entity: "payment", id: String(p.id), label: `Payment · flat ${p.flatId} · ${formatPaise(toPaise(p.amount))} · ${p.billMonth} bill`, deletedAt: p.deletedAt!, deletedBy: p.deletedBy })),
    ...expenses.map((e) => ({ entity: "expense", id: String(e.id), label: `Expense · ${e.category} · ${formatPaise(toPaise(e.amount))} · ${e.month}`, deletedAt: e.deletedAt!, deletedBy: e.deletedBy })),
    ...readings.map((r) => ({ entity: "reading", id: String(r.id), label: `Meter reading · flat ${r.flatId} · ${r.month} · ${r.readingFrom}→${r.readingTo}`, deletedAt: r.deletedAt!, deletedBy: r.deletedBy })),
    ...salary.map((s) => ({ entity: "salary_entry", id: String(s.id), label: `Staff ${s.type} · ${formatPaise(toPaise(s.amount))} · ${s.month}`, deletedAt: s.deletedAt!, deletedBy: s.deletedBy })),
    ...members.map((m) => ({ entity: "member", id: m.email, label: `Member · ${m.email} (${m.role})`, deletedAt: m.deletedAt!, deletedBy: m.deletedBy })),
  ];
  return items.sort((a, b) => b.deletedAt.getTime() - a.deletedAt.getTime());
}

export async function loadAudit(limit = 200) {
  return getDb().select().from(schema.auditLog).orderBy(desc(schema.auditLog.id)).limit(limit);
}
