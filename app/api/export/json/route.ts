import { asc } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getViewer } from "@/lib/session";
import { todayIST } from "@/lib/months";

/** Every row of every table, deleted rows included, plus the audit log. */
export async function GET() {
  const viewer = await getViewer();
  if (!viewer) return new Response("Not authorised", { status: 401 });
  const db = getDb();
  const [flats, meterReadings, expenses, bills, payments, staff, salaryEntries, settings, members, auditLog] = await Promise.all([
    db.select().from(schema.flats).orderBy(asc(schema.flats.id)),
    db.select().from(schema.meterReadings).orderBy(asc(schema.meterReadings.id)),
    db.select().from(schema.expenses).orderBy(asc(schema.expenses.id)),
    db.select().from(schema.bills).orderBy(asc(schema.bills.month)),
    db.select().from(schema.payments).orderBy(asc(schema.payments.id)),
    db.select().from(schema.staff).orderBy(asc(schema.staff.id)),
    db.select().from(schema.salaryEntries).orderBy(asc(schema.salaryEntries.id)),
    db.select().from(schema.settings).orderBy(asc(schema.settings.key)),
    db.select().from(schema.members).orderBy(asc(schema.members.email)),
    db.select().from(schema.auditLog).orderBy(asc(schema.auditLog.id)),
  ]);
  const body = JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      exportedBy: viewer.email,
      tables: { flats, meter_readings: meterReadings, expenses, bills, payments, staff, salary_entries: salaryEntries, settings, members, audit_log: auditLog },
    },
    null,
    2,
  );
  return new Response(body, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="vinayaka-backup-${todayIST()}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
