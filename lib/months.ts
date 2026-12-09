/** Months are "YYYY-MM" strings everywhere. */
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

export function isMonth(s: unknown): s is string {
  return typeof s === "string" && MONTH_RE.test(s);
}

export function addMonths(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  const idx = y * 12 + (m - 1) + delta;
  return `${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, "0")}`;
}

export function prevMonth(month: string): string {
  return addMonths(month, -1);
}

const NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function monthLabel(month: string, long = false): string {
  const [y, m] = month.split("-").map(Number);
  return `${(long ? LONG : NAMES)[m - 1]} ${y}`;
}

/** "2026-12-09" → "2026-12" */
export function monthOfDate(date: string): string {
  return date.slice(0, 7);
}

/** "2026-12-09" → "9 Dec" (or "9 Dec 2026" with year) */
export function shortDate(date: string, withYear = false): string {
  const [y, m, d] = date.split("-").map(Number);
  return `${d} ${NAMES[m - 1]}${withYear ? ` ${y}` : ""}`;
}

/** Today's date in India as YYYY-MM-DD. */
export function todayIST(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
}

export function currentMonthIST(): string {
  return todayIST().slice(0, 7);
}

/** Date for an expense entered on a month's sheet: today if it's that month, else the month's last day (or first, for future months). */
export function defaultExpenseDate(month: string): string {
  const today = todayIST();
  const cur = today.slice(0, 7);
  if (month === cur) return today;
  if (month > cur) return `${month}-01`;
  const [y, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${month}-${String(last).padStart(2, "0")}`;
}
