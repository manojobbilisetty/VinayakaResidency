export const FLAT_IDS = [
  "101", "102", "201", "202", "301", "302",
  "401", "402", "501", "502", "601", "602",
] as const;
export type FlatId = (typeof FLAT_IDS)[number];

export const WATER_CATEGORIES = ["Manjeera water", "Water tanker"] as const;
export const COMMON_CATEGORIES = [
  "Watchman salary",
  "Power bill",
  "Dust collection",
  "Cleaning",
  "Repairs",
  "Lift",
  "Plumbing",
  "Other",
] as const;
export const EXPENSE_CATEGORIES = [...WATER_CATEGORIES, ...COMMON_CATEGORIES] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export function isWaterCategory(category: string): boolean {
  return (WATER_CATEGORIES as readonly string[]).includes(category);
}

export const PAYMENT_MODES = ["PhonePe", "GPay", "Cash", "Bank", "Other UPI"] as const;
export type PaymentMode = (typeof PAYMENT_MODES)[number];

export const SALARY_TYPES = ["salary", "advance", "deduction", "bonus"] as const;
export type SalaryType = (typeof SALARY_TYPES)[number];

export const DEFAULT_SOCIETY_NAME = "Vinayaka Residency";
export const DEFAULT_UPI = "0000000000";

/** The expense lines on the monthly sheet, in the order of the Excel sheet. */
export const SHEET_CATEGORIES = [
  "Manjeera water",
  "Water tanker",
  "Watchman salary",
  "Power bill",
  "Dust collection",
  "Other",
] as const;

/** Display names that match the committee's Excel sheet. */
export const CATEGORY_LABELS: Record<string, string> = {
  "Manjeera water": "Manjeera",
  "Water tanker": "Water tankers",
  Other: "Other expenses",
};
export const categoryLabel = (c: string) => CATEGORY_LABELS[c] ?? c;
