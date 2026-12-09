/** Plain-text messages for WhatsApp. Pure functions; safe on client or server. */
import type { MonthBill } from "./billing";
import { formatNumber, formatPaise, toPaise } from "./money";
import { monthLabel } from "./months";

interface RowLike {
  flatId: string;
  duePaise: number;
  paidPaise: number;
  status: "paid" | "part" | "pending";
}

const rupees = (paise: number) => formatPaise(paise);

export function billText(society: string, upi: string, bill: MonthBill): string {
  const lines = [
    `*${society} – Maintenance ${monthLabel(bill.month, true)}*`,
    "",
    `Water: ${rupees(bill.waterPoolPaise)} ÷ ${formatNumber(bill.totalLitres)} L = ₹${bill.pricePerLitre.toFixed(4)}/L`,
    `Common: ${rupees(bill.commonPoolPaise)} ÷ 12 = ₹${bill.commonPerFlat.toFixed(2)} per flat`,
    "",
    ...bill.lines.map((l) => {
      const extra = [`${formatNumber(l.litres)} L`];
      if (l.prevPendingPaise > 0) extra.push(`incl. pending ${rupees(l.prevPendingPaise)}`);
      return `${l.flatId}: *₹${formatNumber(l.total)}* (${extra.join(", ")})`;
    }),
    "",
    `Total: ₹${formatNumber(bill.totalRupees)}`,
    "",
    `Pay to PhonePe / GPay ${upi} and share the confirmation here.`,
  ];
  return lines.join("\n");
}

export function reminderText(society: string, upi: string, month: string, rows: RowLike[]): string {
  const pending = rows.filter((r) => r.duePaise > 0);
  if (pending.length === 0) return `*${society}* – ${monthLabel(month, true)} maintenance is fully collected. Thank you all! 🙏`;
  return [
    `*${society} – Reminder*`,
    `${monthLabel(month, true)} maintenance still pending:`,
    "",
    ...pending.map((r) => `${r.flatId}: ${rupees(r.duePaise)}${r.status === "part" ? " (balance)" : ""}`),
    "",
    `Pay to PhonePe / GPay ${upi} and share the confirmation here. Thank you!`,
  ].join("\n");
}

export function flatReminderText(society: string, upi: string, month: string, flatId: string, duePaise: number): string {
  return `Hello, gentle reminder from ${society}: flat ${flatId} maintenance for ${monthLabel(month, true)} is ${rupees(duePaise)}. Please pay to PhonePe / GPay ${upi} and share the confirmation. Thank you!`;
}

export function statementText(
  society: string,
  month: string,
  rows: RowLike[],
  expenses: { category: string; amount: string; details: string | null }[],
  collectedPaise: number,
  balancePaise: number,
): string {
  const paidCount = rows.filter((r) => r.status === "paid").length;
  const spent = expenses.reduce((s, e) => s + toPaise(e.amount), 0);
  const pending = rows.filter((r) => r.duePaise > 0);
  return [
    `*${society} – Statement ${monthLabel(month, true)}*`,
    "",
    `Collected: ${rupees(collectedPaise)} (${paidCount}/12 flats paid)`,
    "",
    `Expenses: ${rupees(spent)}`,
    ...expenses.map((e) => `• ${e.category}${e.details ? ` – ${e.details}` : ""}: ${rupees(toPaise(e.amount))}`),
    "",
    pending.length ? `Pending: ${pending.map((r) => `${r.flatId} (${rupees(r.duePaise)})`).join(", ")}` : "Pending: none 🎉",
    "",
    `Balance in hand: ${rupees(balancePaise)}`,
  ].join("\n");
}

/** wa.me link. Indian 10-digit numbers get the 91 prefix. */
export function waLink(phone: string | null | undefined, text: string): string {
  const digits = (phone ?? "").replace(/\D/g, "");
  const num = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${num}?text=${encodeURIComponent(text)}`;
}
