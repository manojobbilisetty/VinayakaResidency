/**
 * Database schema. Changes go through `npm run db:generate` (writes a
 * migration into /drizzle, committed to git) and `npm run db:migrate`.
 * Never `drizzle-kit push` against production.
 *
 * Every table has deleted_at / deleted_by: nothing is ever hard-deleted.
 * Money is numeric(12,2).
 */
import { sql } from "drizzle-orm";
import {
  check,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  boolean,
} from "drizzle-orm/pg-core";
import type { BillResult } from "@/lib/billing";

const money = (name: string) => numeric(name, { precision: 12, scale: 2, mode: "string" });

const softDelete = {
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  deletedBy: text("deleted_by"),
};
const stamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
};
const monthCheck = (name: string, col: unknown) => check(name, sql`${col} ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'`);

export const flats = pgTable("flats", {
  id: text("id").primaryKey(), // '101' .. '602'
  floor: integer("floor").notNull(),
  residentName: text("resident_name"),
  phone: text("phone"),
  notes: text("notes"),
  ...stamps,
  ...softDelete,
});

export const meterReadings = pgTable(
  "meter_readings",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    month: text("month").notNull(),
    flatId: text("flat_id").notNull().references(() => flats.id),
    readingFrom: integer("reading_from").notNull(),
    readingTo: integer("reading_to").notNull(),
    prevPendingOverride: money("prev_pending_override"),
    ...stamps,
    ...softDelete,
  },
  (t) => [
    uniqueIndex("meter_readings_month_flat_live_uq").on(t.month, t.flatId).where(sql`${t.deletedAt} is null`),
    check("meter_readings_to_gte_from", sql`${t.readingTo} >= ${t.readingFrom}`),
    check("meter_readings_from_nonneg", sql`${t.readingFrom} >= 0`),
    check("meter_readings_override_nonneg", sql`${t.prevPendingOverride} is null or ${t.prevPendingOverride} >= 0`),
    monthCheck("meter_readings_month_fmt", t.month),
  ],
);

export const expenses = pgTable(
  "expenses",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    month: text("month").notNull(),
    date: date("date", { mode: "string" }).notNull(),
    category: text("category").notNull(),
    amount: money("amount").notNull(),
    details: text("details"),
    paidBy: text("paid_by"),
    mode: text("mode"),
    ...stamps,
    ...softDelete,
  },
  (t) => [
    index("expenses_month_idx").on(t.month),
    check("expenses_amount_pos", sql`${t.amount} > 0`),
    monthCheck("expenses_month_fmt", t.month),
  ],
);

export const bills = pgTable(
  "bills",
  {
    month: text("month").primaryKey(),
    status: text("status", { enum: ["draft", "final"] }).notNull().default("draft"),
    finalizedAt: timestamp("finalized_at", { withTimezone: true }),
    finalizedBy: text("finalized_by"),
    snapshot: jsonb("snapshot").$type<BillResult>(),
    ...stamps,
    ...softDelete,
  },
  (t) => [
    check("bills_status_chk", sql`${t.status} in ('draft','final')`),
    check("bills_final_has_snapshot", sql`${t.status} = 'draft' or ${t.snapshot} is not null`),
    monthCheck("bills_month_fmt", t.month),
  ],
);

export const payments = pgTable(
  "payments",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    flatId: text("flat_id").notNull().references(() => flats.id),
    billMonth: text("bill_month").notNull(),
    amount: money("amount").notNull(),
    paidOn: date("paid_on", { mode: "string" }).notNull(),
    mode: text("mode").notNull(),
    reference: text("reference"),
    note: text("note"),
    ...stamps,
    ...softDelete,
  },
  (t) => [
    index("payments_month_flat_idx").on(t.billMonth, t.flatId),
    check("payments_amount_pos", sql`${t.amount} > 0`),
    check("payments_mode_chk", sql`${t.mode} in ('PhonePe','GPay','Cash','Bank','Other UPI')`),
    monthCheck("payments_month_fmt", t.billMonth),
  ],
);

/** Not used by the app any more (the watchman salary is a normal expense, and login is a single
 *  username/password). Kept so no migration has to drop a table. */
export const staff = pgTable(
  "staff",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    name: text("name").notNull(),
    role: text("role").notNull().default("Watchman"),
    monthlySalary: money("monthly_salary").notNull(),
    phone: text("phone"),
    active: boolean("active").notNull().default(true),
    ...stamps,
    ...softDelete,
  },
  (t) => [check("staff_salary_nonneg", sql`${t.monthlySalary} >= 0`)],
);

/** Not used by the app any more (the watchman salary is a normal expense, and login is a single
 *  username/password). Kept so no migration has to drop a table. */
export const salaryEntries = pgTable(
  "salary_entries",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    staffId: integer("staff_id").notNull().references(() => staff.id),
    month: text("month").notNull(),
    type: text("type", { enum: ["salary", "advance", "deduction", "bonus"] }).notNull(),
    amount: money("amount").notNull(),
    paidOn: date("paid_on", { mode: "string" }).notNull(),
    note: text("note"),
    /** The Watchman salary expense this entry created (salary / bonus). */
    expenseId: integer("expense_id").references(() => expenses.id),
    ...stamps,
    ...softDelete,
  },
  (t) => [
    index("salary_entries_staff_idx").on(t.staffId),
    check("salary_entries_amount_pos", sql`${t.amount} > 0`),
    check("salary_entries_type_chk", sql`${t.type} in ('salary','advance','deduction','bonus')`),
    monthCheck("salary_entries_month_fmt", t.month),
  ],
);

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  ...stamps,
  ...softDelete,
});

/** Not used by the app any more (the watchman salary is a normal expense, and login is a single
 *  username/password). Kept so no migration has to drop a table. */
export const members = pgTable(
  "members",
  {
    email: text("email").primaryKey(), // stored lower-case
    name: text("name"),
    role: text("role", { enum: ["admin", "editor"] }).notNull().default("editor"),
    ...stamps,
    ...softDelete,
  },
  (t) => [check("members_role_chk", sql`${t.role} in ('admin','editor')`)],
);

export const auditLog = pgTable(
  "audit_log",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
    userEmail: text("user_email").notNull(),
    action: text("action").notNull(), // create | update | delete | restore | finalize | reopen
    entity: text("entity").notNull(),
    entityId: text("entity_id").notNull(),
    before: jsonb("before"),
    after: jsonb("after"),
    ...softDelete, // present for uniformity; audit rows are never deleted
  },
  (t) => [index("audit_log_at_idx").on(t.at), index("audit_log_entity_idx").on(t.entity, t.entityId)],
);

export type Flat = typeof flats.$inferSelect;
export type MeterReading = typeof meterReadings.$inferSelect;
export type Expense = typeof expenses.$inferSelect;
export type Bill = typeof bills.$inferSelect;
export type Payment = typeof payments.$inferSelect;
export type Staff = typeof staff.$inferSelect;
export type SalaryEntry = typeof salaryEntries.$inferSelect;
export type Member = typeof members.$inferSelect;
export type AuditEntry = typeof auditLog.$inferSelect;
