import Link from "next/link";
import { Building, type FlatRow } from "@/components/building";
import { PageHeader } from "@/components/page-header";
import { Card, CopyButton, Progress } from "@/components/ui";
import { loadAll, resolveMonth, summariseMonth } from "@/lib/data";
import { formatPaise } from "@/lib/money";
import { monthLabel } from "@/lib/months";
import { gate } from "@/lib/session";
import { reminderText, statementText } from "@/lib/whatsapp";

export default async function CollectionPage({ searchParams }: PageProps<"/">) {
  await gate();
  const all = await loadAll();
  const month = resolveMonth((await searchParams).m, all.ledger);
  const s = summariseMonth(all, month);
  const { societyName, upiNumber } = all.settings;
  const textRows = s.rows.map((r) => ({ flatId: r.flat.id, duePaise: r.duePaise, paidPaise: r.paidPaise, status: r.status }));

  const rows: FlatRow[] = s.rows.map((r) => ({
    flatId: r.flat.id,
    residentName: r.flat.residentName,
    phone: r.flat.phone,
    notes: r.flat.notes,
    line: r.line,
    payments: r.payments.map((p) => ({ id: p.id, amount: p.amount, paidOn: p.paidOn, mode: p.mode, reference: p.reference, note: p.note })),
    paidPaise: r.paidPaise,
    duePaise: r.duePaise,
    status: r.status,
    lastPaidOn: r.lastPaidOn,
  }));

  return (
    <>
      <PageHeader title="Collection" society={societyName} month={month} />
      <main className="mx-auto max-w-lg space-y-4 p-4">
        {!s.bill && (
          <Card className="border-amber-300 bg-amber-50 text-sm">
            No bill for {monthLabel(month)} yet.{" "}
            <Link href={`/bill?m=${month}`} className="font-semibold text-amber-800 underline">
              Enter meter readings
            </Link>{" "}
            to create it.
          </Card>
        )}
        {s.bill?.status === "draft" && s.bill.lines.length > 0 && (
          <p className="rounded-xl bg-stone-100 px-3 py-2 text-xs text-stone-600">Draft bill: amounts may still change until it is finalized.</p>
        )}

        <Building month={month} hasBill={!!s.bill} pricePerLitre={s.bill?.pricePerLitre ?? 0} society={societyName} upi={upiNumber} rows={rows} />

        <div className="grid grid-cols-2 gap-3 tabular">
          <Card className="col-span-2 bg-stone-800 text-white">
            <p className="text-sm text-stone-300">Balance in hand</p>
            <p className="text-3xl font-bold">{formatPaise(all.balancePaise)}</p>
          </Card>
          <Card>
            <p className="text-sm text-stone-500">Collected · {monthLabel(month)}</p>
            <p className="text-xl font-bold text-emerald-700">{formatPaise(s.collectedPaise)}</p>
          </Card>
          <Card>
            <p className="text-sm text-stone-500">Spent · {monthLabel(month)}</p>
            <p className="text-xl font-bold text-red-700">{formatPaise(s.spentPaise)}</p>
          </Card>
          <Card className="col-span-2 space-y-2">
            <div className="flex items-baseline justify-between">
              <p className="text-sm text-stone-500">Flats paid</p>
              <p className="text-xl font-bold">{s.paidCount}/12</p>
            </div>
            <Progress value={s.paidCount} max={12} />
            <div className="flex items-baseline justify-between pt-1">
              <p className="text-sm text-stone-500">Still to collect</p>
              <p className="text-xl font-bold text-amber-700">{formatPaise(s.toCollectPaise)}</p>
            </div>
          </Card>
        </div>

        {s.bill && (
          <div className="grid grid-cols-2 gap-3">
            <CopyButton label="💬 Copy reminder" text={reminderText(societyName, upiNumber, month, textRows)} />
            <CopyButton
              label="📄 Copy statement"
              text={statementText(societyName, month, textRows, s.expenses, s.collectedPaise, all.balancePaise)}
            />
          </div>
        )}
      </main>
    </>
  );
}
