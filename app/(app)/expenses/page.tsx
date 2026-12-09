import { Expenses, type ExpenseItem } from "@/components/expenses";
import { PageHeader } from "@/components/page-header";
import { getDb, schema } from "@/db";
import { isNotNull, isNull, and } from "drizzle-orm";
import { loadAll, resolveMonth } from "@/lib/data";
import { gate } from "@/lib/session";

export default async function ExpensesPage({ searchParams }: PageProps<"/expenses">) {
  await gate();
  const all = await loadAll();
  const month = resolveMonth((await searchParams).m, all.ledger);
  const linked = await getDb()
    .select({ expenseId: schema.salaryEntries.expenseId })
    .from(schema.salaryEntries)
    .where(and(isNotNull(schema.salaryEntries.expenseId), isNull(schema.salaryEntries.deletedAt)));
  const linkedIds = new Set(linked.map((l) => l.expenseId));
  const items: ExpenseItem[] = all.expenses
    .filter((e) => e.month === month)
    .map((e) => ({ id: e.id, month: e.month, date: e.date, category: e.category, amount: e.amount, details: e.details, paidBy: e.paidBy, mode: e.mode, linkedToSalary: linkedIds.has(e.id) }));
  const frozen = all.bills.some((b) => b.month === month && b.status === "final");
  return (
    <>
      <PageHeader title="Expenses" society={all.settings.societyName} month={month} />
      <main className="mx-auto max-w-lg space-y-4 p-4">
        <Expenses month={month} items={items} frozen={frozen} />
      </main>
    </>
  );
}
