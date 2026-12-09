import Link from "next/link";
import { notFound } from "next/navigation";
import { isWaterCategory } from "@/lib/constants";
import { loadAll, summariseMonth } from "@/lib/data";
import { formatNumber, formatPaise, toPaise } from "@/lib/money";
import { isMonth, monthLabel, shortDate } from "@/lib/months";
import { tokenMatches } from "@/lib/resident";

export const metadata = { title: "Maintenance – residents", referrer: "no-referrer" as const };

/** Public, read-only view for residents. No names, no phone numbers, no editing. */
export default async function ResidentPage({ params, searchParams }: PageProps<"/r/[token]">) {
  const { token } = await params;
  const all = await loadAll();
  if (!tokenMatches(token, all.settings.residentToken)) notFound();

  const months = [...all.ledger.keys()].sort();
  const asked = (await searchParams).m;
  const month = typeof asked === "string" && isMonth(asked) && all.ledger.has(asked) ? asked : months.at(-1);
  const { societyName, upiNumber } = all.settings;

  if (!month) {
    return (
      <main className="mx-auto max-w-lg p-6 text-center">
        <h1 className="text-xl font-bold">{societyName}</h1>
        <p className="mt-2 text-stone-600">No bills yet.</p>
      </main>
    );
  }
  const s = summariseMonth(all, month);
  const bill = s.bill!;
  const i = months.indexOf(month);
  const prev = months[i - 1];
  const next = months[i + 1];
  const byCat = new Map<string, number>();
  for (const e of s.expenses) byCat.set(e.category, (byCat.get(e.category) ?? 0) + toPaise(e.amount));

  return (
    <main className="mx-auto max-w-lg space-y-4 p-4 pb-10">
      <header className="text-center">
        <p className="text-xs font-semibold uppercase tracking-wide text-amber-700">{societyName}</p>
        <div className="mt-1 flex items-center justify-center gap-2">
          {prev ? (
            <Link href={`?m=${prev}`} className="flex size-11 items-center justify-center rounded-full text-2xl active:bg-stone-100" aria-label="Previous month">‹</Link>
          ) : (
            <span className="size-11" />
          )}
          <h1 className="min-w-40 text-xl font-bold">{monthLabel(month, true)}</h1>
          {next ? (
            <Link href={`?m=${next}`} className="flex size-11 items-center justify-center rounded-full text-2xl active:bg-stone-100" aria-label="Next month">›</Link>
          ) : (
            <span className="size-11" />
          )}
        </div>
        <p className="text-sm text-stone-600">{bill.status === "final" ? "Final bill" : "Draft: amounts may still change"}</p>
      </header>

      <section className="rounded-2xl border border-stone-200 bg-white p-4 text-sm shadow-sm tabular">
        <p>
          💧 Water {formatPaise(bill.waterPoolPaise)} ÷ {formatNumber(bill.totalLitres)} L = <strong>₹{bill.pricePerLitre.toFixed(4)}/L</strong>
        </p>
        <p className="mt-1">
          🏢 Common {formatPaise(bill.commonPoolPaise)} ÷ 12 = <strong>₹{bill.commonPerFlat.toFixed(2)}</strong> per flat
        </p>
      </section>

      <section className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
        <table className="w-full text-sm tabular">
          <thead className="bg-stone-100 text-left text-xs uppercase text-stone-600">
            <tr>
              <th className="px-3 py-2">Flat</th>
              <th className="px-2 text-right">Litres</th>
              <th className="px-2 text-right">Amount</th>
              <th className="px-3 text-right">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {s.rows.map((r) => (
              <tr key={r.flat.id}>
                <td className="px-3 py-2 font-bold">{r.flat.id}</td>
                <td className="px-2 text-right text-stone-600">{formatNumber(r.line?.litres ?? 0)}</td>
                <td className="px-2 text-right">
                  ₹{formatNumber(r.line?.total ?? 0)}
                  {r.line && r.line.prevPendingPaise > 0 && <span className="block text-[11px] text-stone-500">incl. pending {formatPaise(r.line.prevPendingPaise)}</span>}
                </td>
                <td className="px-3 text-right">
                  {r.status === "paid" ? (
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">Paid{r.lastPaidOn ? ` ${shortDate(r.lastPaidOn)}` : ""}</span>
                  ) : r.status === "part" ? (
                    <span className="rounded-full bg-orange-100 px-2 py-0.5 text-xs font-semibold text-orange-900">{formatPaise(r.duePaise)} left</span>
                  ) : (
                    <span className="rounded-full bg-stone-200 px-2 py-0.5 text-xs font-semibold text-stone-700">{formatPaise(r.duePaise)} due</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot className="bg-stone-50 font-semibold">
            <tr>
              <td className="px-3 py-2">Total</td>
              <td className="px-2 text-right">{formatNumber(bill.totalLitres)}</td>
              <td className="px-2 text-right">₹{formatNumber(bill.totalRupees)}</td>
              <td />
            </tr>
          </tfoot>
        </table>
      </section>

      <p className="rounded-2xl bg-amber-50 px-4 py-3 text-center text-sm">
        Pay to PhonePe / GPay <strong className="tabular">{upiNumber}</strong> and share the confirmation in the group.
      </p>

      <section className="space-y-2 rounded-2xl border border-stone-200 bg-white p-4 text-sm shadow-sm tabular">
        <h2 className="font-semibold">Statement</h2>
        <div className="flex justify-between">
          <span>Collected ({s.paidCount}/12 flats paid)</span>
          <strong className="text-emerald-700">{formatPaise(s.collectedPaise)}</strong>
        </div>
        <div className="border-t border-stone-100 pt-2">
          {[...byCat.entries()].map(([c, v]) => (
            <div key={c} className="flex justify-between">
              <span>
                {c} <span className="text-xs text-stone-400">{isWaterCategory(c) ? "split by meter" : "shared"}</span>
              </span>
              <span>{formatPaise(v)}</span>
            </div>
          ))}
          <div className="mt-1 flex justify-between font-semibold">
            <span>Expenses</span>
            <span className="text-red-700">{formatPaise(s.spentPaise)}</span>
          </div>
        </div>
        <div className="flex justify-between border-t border-stone-100 pt-2 text-base">
          <span className="font-semibold">Balance in hand</span>
          <strong>{formatPaise(all.balancePaise)}</strong>
        </div>
      </section>
    </main>
  );
}
