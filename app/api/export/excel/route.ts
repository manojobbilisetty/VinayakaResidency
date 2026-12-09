import * as XLSX from "xlsx";
import { getViewer } from "@/lib/session";
import { loadAll, resolveMonth, summariseMonth } from "@/lib/data";
import { isWaterCategory } from "@/lib/constants";
import { toPaise } from "@/lib/money";
import { monthLabel } from "@/lib/months";
import { yearGrid } from "@/lib/year";

const r2 = (paise: number) => Math.round(paise) / 100;

export async function GET(req: Request) {
  if (!(await getViewer())) return new Response("Not authorised", { status: 401 });
  const all = await loadAll();
  const month = resolveMonth(new URL(req.url).searchParams.get("m") ?? undefined, all.ledger);
  const s = summariseMonth(all, month);
  const wb = XLSX.utils.book_new();

  // Bill (like the committee's sheet)
  const bill = s.bill;
  const billRows: (string | number)[][] = [
    [`${all.settings.societyName} – Maintenance ${monthLabel(month, true)}`, "", "", "", "", "", "", "", "", bill?.status === "final" ? "FINAL" : "DRAFT"],
    [],
    ["Water pool", bill ? r2(bill.waterPoolPaise) : 0, "Total litres", bill?.totalLitres ?? 0, "Price / litre", bill ? Number(bill.pricePerLitre.toFixed(6)) : 0],
    ["Common pool", bill ? r2(bill.commonPoolPaise) : 0, "Per flat", bill ? Number(bill.commonPerFlat.toFixed(3)) : 0],
    [],
    ["Flat", "From", "To", "Litres", "Water", "Common", "Prev pending", "Exact", "Maintenance", "Paid", "Due"],
    ...s.rows.map((r) => [
      r.flat.id,
      r.line?.from ?? "",
      r.line?.to ?? "",
      r.line?.litres ?? 0,
      r.line ? r2(r.line.waterPaise) : 0,
      r.line ? r2(r.line.commonPaise) : 0,
      r.line ? r2(r.line.prevPendingPaise) : 0,
      r.line ? r2(r.line.exactPaise) : 0,
      r.line?.total ?? 0,
      r2(r.paidPaise),
      r2(r.duePaise),
    ]),
    ["Total", "", "", bill?.totalLitres ?? 0, "", "", "", bill ? r2(bill.exactTotalPaise) : 0, bill?.totalRupees ?? 0, r2(s.collectedPaise), r2(s.toCollectPaise)],
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(billRows), "Bill");

  // Collections
  const pays = all.payments.filter((p) => p.billMonth === month);
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      pays.map((p) => ({ Flat: p.flatId, "Bill month": p.billMonth, Amount: r2(toPaise(p.amount)), "Paid on": p.paidOn, Mode: p.mode, "UTR / ref": p.reference ?? "", Note: p.note ?? "" })),
      { header: ["Flat", "Bill month", "Amount", "Paid on", "Mode", "UTR / ref", "Note"] },
    ),
    "Collections",
  );

  // Expenses
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      s.expenses.map((e) => ({
        Date: e.date,
        Month: e.month,
        Category: e.category,
        Split: isWaterCategory(e.category) ? "By meter" : "Equally",
        Amount: r2(toPaise(e.amount)),
        Details: e.details ?? "",
        "Paid by": e.paidBy ?? "",
        Mode: e.mode ?? "",
      })),
      { header: ["Date", "Month", "Category", "Split", "Amount", "Details", "Paid by", "Mode"] },
    ),
    "Expenses",
  );

  // Year view
  const year = Number(month.slice(0, 4));
  const g = yearGrid(year, all.ledger, all.payments, all.expenses);
  const label = { paid: "Paid", part: "Part", pending: "Pending", none: "" } as const;
  const yearRows: (string | number)[][] = [
    ["Flat", ...g.months.map((m) => monthLabel(m))],
    ...g.rows.map((r) => [r.flatId, ...r.cells.map((c) => label[c])]),
    [],
    ["In", ...g.totals.map((t) => r2(t.inPaise))],
    ["Out", ...g.totals.map((t) => r2(t.outPaise))],
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(yearRows), `Year ${year}`);

  const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="vinayaka-${month}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
