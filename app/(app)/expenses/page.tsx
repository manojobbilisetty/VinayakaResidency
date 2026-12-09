import { Expenses, type ExpenseItem } from "@/components/expenses";
import { PageHeader } from "@/components/page-header";
import { loadAll, resolveMonth } from "@/lib/data";
import { gate } from "@/lib/session";

export default async function ExpensesPage({ searchParams }: PageProps<"/expenses">) {
  await gate();
  const all = await loadAll();
  const month = resolveMonth((await searchParams).m, all.ledger);
  const items: ExpenseItem[] = all.expenses
    .filter((e) => e.month === month)
    .map((e) => ({ id: e.id, month: e.month, date: e.date, category: e.category, amount: e.amount, details: e.details, paidBy: e.paidBy, mode: e.mode }));
  const frozen = all.bills.some((b) => b.month === month && b.status === "final");
  return (
    <>
      <PageHeader title="Spend" society={all.settings.societyName} month={month} />
      <main className="mx-auto max-w-lg space-y-4 p-4 pb-24">
        <Expenses month={month} items={items} frozen={frozen} />
      </main>
    </>
  );
}
