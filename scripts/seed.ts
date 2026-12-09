/**
 * Seed / migrate existing data. Idempotent: safe to run again.
 *
 *   npm run db:seed
 *
 * - Always makes sure the 12 flats, default settings and the ADMIN_EMAIL member exist
 *   (never overwrites values someone already edited).
 * - Loads November 2026 (readings, expenses, payments, watchman) exactly once,
 *   guarded by the settings key "seeded:2026-11". Never deletes or updates rows.
 */
import { config } from "dotenv";
config({ path: [".env.local", ".env"], quiet: true });

import { and, eq, isNull } from "drizzle-orm";
import { getDb, schema, type Tx } from "../db";
import { DEFAULT_SOCIETY_NAME, DEFAULT_UPI, FLAT_IDS } from "../lib/constants";

const ACTOR = "seed-script";
const NOV = "2026-11";
const NOV_DATE = "2026-11-30"; // exact dates unknown; edit in the app if needed

const NOV_READINGS: [string, number, number][] = [
  ["101", 34327, 37845],
  ["102", 41209, 41727],
  ["201", 25169, 26410],
  ["202", 30485, 30990],
  ["301", 26657, 26889],
  ["302", 40135, 42157],
  ["401", 14771, 14850],
  ["402", 21076, 21837],
  ["501", 18675, 19483],
  ["502", 30139, 31221],
  ["601", 21539, 22855],
  ["602", 25406, 26397],
];

const NOV_EXPENSES: [string, string][] = [
  ["Manjeera water", "6500.00"],
  ["Water tanker", "3900.00"],
  // "Watchman salary" 6000 is created below together with its salary entry.
  ["Power bill", "5074.00"],
  ["Dust collection", "1200.00"],
  ["Other", "1000.00"],
];

const NOV_PAYMENTS: [string, string, string][] = [
  ["202", "1508.00", "2026-12-09"],
  ["501", "1749.00", "2026-12-09"],
];

async function log(tx: Tx, entity: string, entityId: string | number, after: unknown) {
  await tx.insert(schema.auditLog).values({ userEmail: ACTOR, action: "create", entity, entityId: String(entityId), before: null, after: after as object });
}

async function main() {
  const db = getDb();
  const summary: string[] = [];

  await db.transaction(async (tx) => {
    // Flats
    for (const id of FLAT_IDS) {
      const rows = await tx.insert(schema.flats).values({ id, floor: Number(id[0]) }).onConflictDoNothing().returning();
      if (rows[0]) await log(tx, "flat", id, rows[0]);
      if (rows[0]) summary.push(`flat ${id}`);
    }

    // Settings (only if missing)
    const defaults: [string, string][] = [
      ["society_name", DEFAULT_SOCIETY_NAME],
      ["upi_number", DEFAULT_UPI],
      ["opening_balance", "0.00"],
    ];
    if (process.env.RESIDENT_TOKEN) defaults.push(["resident_token", process.env.RESIDENT_TOKEN]);
    for (const [key, value] of defaults) {
      const rows = await tx.insert(schema.settings).values({ key, value }).onConflictDoNothing().returning();
      if (rows[0]) {
        await log(tx, "setting", key, rows[0]);
        summary.push(`setting ${key}`);
      }
    }

    // Admin member
    const admin = process.env.ADMIN_EMAIL?.trim().toLowerCase();
    if (admin) {
      const rows = await tx.insert(schema.members).values({ email: admin, role: "admin" }).onConflictDoNothing().returning();
      if (rows[0]) {
        await log(tx, "member", admin, rows[0]);
        summary.push(`admin ${admin}`);
      }
    } else {
      console.warn("ADMIN_EMAIL is not set: no admin member seeded.");
    }

    // November 2026, once
    const [marker] = await tx.select().from(schema.settings).where(eq(schema.settings.key, `seeded:${NOV}`));
    if (marker) {
      summary.push(`November 2026 already seeded on ${marker.value}; skipped`);
      return;
    }

    const [bill] = await tx.insert(schema.bills).values({ month: NOV, status: "draft" }).onConflictDoNothing().returning();
    if (bill) await log(tx, "bill", NOV, bill);

    for (const [flatId, from, to] of NOV_READINGS) {
      const [exists] = await tx
        .select()
        .from(schema.meterReadings)
        .where(and(eq(schema.meterReadings.month, NOV), eq(schema.meterReadings.flatId, flatId), isNull(schema.meterReadings.deletedAt)));
      if (exists) continue;
      const [row] = await tx.insert(schema.meterReadings).values({ month: NOV, flatId, readingFrom: from, readingTo: to }).returning();
      await log(tx, "reading", row.id, row);
    }
    summary.push("Nov 2026 meter readings");

    for (const [category, amount] of NOV_EXPENSES) {
      const [row] = await tx.insert(schema.expenses).values({ month: NOV, date: NOV_DATE, category, amount }).returning();
      await log(tx, "expense", row.id, row);
    }

    // Watchman + November salary (creates the Watchman salary expense, linked)
    let [watchman] = await tx.select().from(schema.staff).where(isNull(schema.staff.deletedAt)).limit(1);
    if (!watchman) {
      [watchman] = await tx.insert(schema.staff).values({ name: "Watchman (add name)", role: "Watchman", monthlySalary: "6000.00" }).returning();
      await log(tx, "staff", watchman.id, watchman);
    }
    const [salExp] = await tx
      .insert(schema.expenses)
      .values({ month: NOV, date: NOV_DATE, category: "Watchman salary", amount: "6000.00", details: `Salary – ${watchman.name}` })
      .returning();
    await log(tx, "expense", salExp.id, salExp);
    const [sal] = await tx
      .insert(schema.salaryEntries)
      .values({ staffId: watchman.id, month: NOV, type: "salary", amount: "6000.00", paidOn: NOV_DATE, expenseId: salExp.id })
      .returning();
    await log(tx, "salary_entry", sal.id, sal);
    summary.push("Nov 2026 expenses (₹23,674) and watchman");

    for (const [flatId, amount, paidOn] of NOV_PAYMENTS) {
      const [row] = await tx.insert(schema.payments).values({ flatId, billMonth: NOV, amount, paidOn, mode: "PhonePe" }).returning();
      await log(tx, "payment", row.id, row);
    }
    summary.push("Nov 2026 payments (202, 501)");

    const [m] = await tx.insert(schema.settings).values({ key: `seeded:${NOV}`, value: new Date().toISOString() }).returning();
    await log(tx, "setting", m.key, m);
  });

  console.log(summary.length ? `Seeded:\n  - ${summary.join("\n  - ")}` : "Nothing to do: everything was already there.");
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
