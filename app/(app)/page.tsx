import Link from "next/link";
import { ArrowRight, Receipt, Wallet } from "lucide-react";
import { CollectView, type FlatRow } from "@/components/building";
import { PageHeader } from "@/components/page-header";
import { Card, CopyButton } from "@/components/ui";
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
      <PageHeader title="Collect" society={societyName} month={month} />
      <main className="mx-auto max-w-lg space-y-4 p-4">
        {!s.bill && (
          <Link href={`/bill?m=${month}`} className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm active:scale-[0.99]">
            <Receipt size={20} className="shrink-0 text-amber-600" />
            <span className="flex-1">
              No bill for {monthLabel(month)} yet. <strong className="text-amber-800">Fill the month sheet</strong> to create it.
            </span>
            <ArrowRight size={18} className="text-amber-600" />
          </Link>
        )}

        <CollectView
          month={month}
          hasBill={!!s.bill}
          isDraft={s.bill?.status === "draft"}
          pricePerLitre={s.bill?.pricePerLitre ?? 0}
          society={societyName}
          upi={upiNumber}
          rows={rows}
          collectedPaise={s.collectedPaise}
          toCollectPaise={s.toCollectPaise}
          paidCount={s.paidCount}
        />

        <div className="grid grid-cols-2 gap-3 tabular">
          <Card className="col-span-2 flex items-center justify-between bg-zinc-900 text-white">
            <div>
              <p className="text-xs font-medium text-zinc-400">Balance in hand</p>
              <p className="text-2xl font-bold tracking-tight">{formatPaise(all.balancePaise)}</p>
            </div>
            <Wallet size={28} className="text-amber-300" />
          </Card>
          <Card>
            <p className="text-xs font-medium text-zinc-500">Spent · {monthLabel(month)}</p>
            <p className="text-lg font-bold text-zinc-900">{formatPaise(s.spentPaise)}</p>
          </Card>
          <Card>
            <p className="text-xs font-medium text-zinc-500">Collected · {monthLabel(month)}</p>
            <p className="text-lg font-bold text-emerald-700">{formatPaise(s.collectedPaise)}</p>
          </Card>
        </div>

        {s.bill && (
          <div className="grid grid-cols-2 gap-3">
            <CopyButton label="Copy reminder" text={reminderText(societyName, upiNumber, month, textRows)} />
            <CopyButton label="Copy statement" text={statementText(societyName, month, textRows, s.expenses, s.collectedPaise, all.balancePaise)} />
          </div>
        )}
      </main>
    </>
  );
}
