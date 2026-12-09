import { and, asc, desc, isNull } from "drizzle-orm";
import { PageHeader } from "@/components/page-header";
import { StaffCard, type StaffView } from "@/components/staff";
import { getDb, schema } from "@/db";
import { loadAll, resolveMonth } from "@/lib/data";
import { toPaise } from "@/lib/money";
import { gate } from "@/lib/session";

export default async function StaffPage({ searchParams }: PageProps<"/staff">) {
  await gate();
  const all = await loadAll();
  const month = resolveMonth((await searchParams).m, all.ledger);
  const db = getDb();
  const [people, entries] = await Promise.all([
    db.select().from(schema.staff).where(and(isNull(schema.staff.deletedAt))).orderBy(asc(schema.staff.id)),
    db.select().from(schema.salaryEntries).where(isNull(schema.salaryEntries.deletedAt)).orderBy(desc(schema.salaryEntries.paidOn), desc(schema.salaryEntries.id)),
  ]);
  const views: StaffView[] = people.map((p) => {
    const mine = entries.filter((e) => e.staffId === p.id);
    const outstandingPaise = mine.reduce((s, e) => s + (e.type === "advance" ? toPaise(e.amount) : e.type === "deduction" ? -toPaise(e.amount) : 0), 0);
    return {
      id: p.id,
      name: p.name,
      role: p.role,
      monthlySalary: p.monthlySalary,
      phone: p.phone,
      outstandingPaise,
      entries: mine.map((e) => ({ id: e.id, month: e.month, type: e.type, amount: e.amount, paidOn: e.paidOn, note: e.note })),
    };
  });
  return (
    <>
      <PageHeader title="Staff" society={all.settings.societyName} month={month} />
      <main className="mx-auto max-w-lg space-y-4 p-4">
        {views.length === 0 ? <p className="text-stone-500">No staff yet. Run the seed script to add the watchman.</p> : views.map((s) => <StaffCard key={s.id} s={s} month={month} />)}
      </main>
    </>
  );
}
