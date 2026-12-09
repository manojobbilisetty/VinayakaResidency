/**
 * Money helpers. Amounts live in the database as numeric(12,2) and travel
 * through the app as strings ("1508.00") or whole paise (integers).
 * We never do arithmetic on floating-point rupees.
 */

/** Parse "1,508.5" / "1508.50" / 1508.5 into integer paise. Throws on junk. */
export function toPaise(value: string | number | null | undefined): number {
  if (value === null || value === undefined || value === "") return 0;
  const s = String(value).replace(/[,₹\s]/g, "");
  const m = /^(-)?(\d+)(?:\.(\d{0,2})\d*)?$/.exec(s);
  if (!m) throw new Error(`Not a valid amount: ${value}`);
  const [, neg, whole, frac = ""] = m;
  const paise = Number(whole) * 100 + Number((frac + "00").slice(0, 2));
  return neg ? -paise : paise;
}

/** Integer paise → "1508.00" (the string form numeric(12,2) expects). */
export function paiseToString(paise: number): string {
  const neg = paise < 0;
  const abs = Math.abs(Math.round(paise));
  const s = `${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
  return neg ? `-${s}` : s;
}

/** Validate and normalise a user-typed amount to a numeric(12,2) string. */
export function normaliseAmount(value: string | number, { allowZero = false } = {}): string {
  const paise = toPaise(value);
  if (paise < 0 || (!allowZero && paise === 0)) throw new Error("Amount must be more than zero");
  if (paise > 99_999_999_99) throw new Error("Amount is too large");
  return paiseToString(paise);
}

const inr0 = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const inr2 = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const num = new Intl.NumberFormat("en-IN");

/** ₹1,508 (or ₹1,508.50 when there are paise). Accepts paise. */
export function formatPaise(paise: number): string {
  return paise % 100 === 0 ? inr0.format(paise / 100) : inr2.format(paise / 100);
}
/** ₹1,508 for a rupee amount (number or numeric string). */
export function formatINR(rupees: number | string): string {
  return formatPaise(toPaise(typeof rupees === "number" ? rupees.toFixed(2) : rupees));
}
export function formatNumber(n: number): string {
  return num.format(n);
}
