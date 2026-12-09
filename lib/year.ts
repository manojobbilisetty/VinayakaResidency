import { flatPayStatus, paidIndex, type MonthBill, type PayStatus } from "./billing";
import { FLAT_IDS } from "./constants";
import { toPaise } from "./money";

export type Cell = PayStatus | "none";

/** 12 flats × 12 months of paid/part/pending, plus In/Out per month. */
export function yearGrid(
  year: number,
  ledger: Map<string, MonthBill>,
  payments: { flatId: string; billMonth: string; amount: string }[],
  expenses: { month: string; amount: string }[],
) {
  const months = Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, "0")}`);
  const paid = paidIndex(payments);
  const rows = FLAT_IDS.map((flatId) => ({
    flatId,
    cells: months.map((m): Cell => {
      const line = ledger.get(m)?.lines.find((l) => l.flatId === flatId);
      if (!line) return "none";
      return flatPayStatus(line.total, paid.get(`${m}|${flatId}`) ?? 0).status;
    }),
  }));
  const totals = months.map((m) => ({
    month: m,
    inPaise: payments.filter((p) => p.billMonth === m).reduce((s, p) => s + toPaise(p.amount), 0),
    outPaise: expenses.filter((e) => e.month === m).reduce((s, e) => s + toPaise(e.amount), 0),
  }));
  return { months, rows, totals };
}
