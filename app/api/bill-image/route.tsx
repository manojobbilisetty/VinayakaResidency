/**
 * The monthly bill as a PNG, made for posting in the WhatsApp group.
 * GET /api/bill-image?m=YYYY-MM   (signed-in only)
 */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { categoryLabel, isWaterCategory } from "@/lib/constants";
import { loadAll, resolveMonth, summariseMonth } from "@/lib/data";
import { formatNumber, formatPaise, toPaise } from "@/lib/money";
import { monthLabel, shortDate } from "@/lib/months";
import { getViewer } from "@/lib/session";

const fontFile = (name: string) => readFile(join(process.cwd(), "assets/fonts", name));
const fontsPromise = Promise.all([
  fontFile("noto-sans-latin-400-normal.woff"),
  fontFile("noto-sans-latin-700-normal.woff"),
  fontFile("noto-sans-latin-ext-400-normal.woff"),
  fontFile("noto-sans-latin-ext-700-normal.woff"),
]);

const C = {
  ink: "#1c1917",
  muted: "#78716c",
  line: "#e7e5e4",
  paper: "#fffbf2",
  amber: "#f59e0b",
  amberSoft: "#fef3c7",
  water: "#0369a1",
  waterSoft: "#e0f2fe",
  common: "#6d28d9",
  commonSoft: "#ede9fe",
  green: "#047857",
  greenSoft: "#d1fae5",
  red: "#b91c1c",
};

const WIDTH = 1080;

export async function GET(req: Request) {
  if (!(await getViewer())) return new Response("Not authorised", { status: 401 });
  const all = await loadAll();
  const month = resolveMonth(new URL(req.url).searchParams.get("m") ?? undefined, all.ledger);
  const s = summariseMonth(all, month);
  const bill = s.bill;
  if (!bill) return new Response(`No bill for ${monthLabel(month)}`, { status: 404 });
  const { societyName, upiNumber } = all.settings;

  const byCat = new Map<string, number>();
  for (const e of s.expenses) byCat.set(e.category, (byCat.get(e.category) ?? 0) + toPaise(e.amount));
  const waterLines = [...byCat].filter(([c]) => isWaterCategory(c));
  const commonLines = [...byCat].filter(([c]) => !isWaterCategory(c));
  const expenseRows = Math.max(waterLines.length, commonLines.length);

  const ROW = 64;
  const height = 300 + 210 + 70 + ROW * 12 + 80 + 110 + expenseRows * 44 + 210;

  const [l400, l700, e400, e700] = await fontsPromise;

  const cols = [
    // widths add up to the table's inner width: 1080 − 2×56 margin − 2×2 border = 964
    { key: "flat", label: "Flat", w: 96 },
    { key: "litres", label: "Litres", w: 118 },
    { key: "water", label: "Water", w: 140 },
    { key: "common", label: "Common", w: 140 },
    { key: "pending", label: "Pending", w: 120 },
    { key: "amount", label: "Amount", w: 170 },
    { key: "status", label: "Status", w: 180 },
  ];
  const cell = (w: number, align: "flex-start" | "flex-end" | "center" = "flex-end") => ({
    width: w,
    display: "flex",
    justifyContent: align,
    alignItems: "center",
    paddingLeft: 12,
    paddingRight: 12,
  });
  const money2 = (paise: number) => (paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  return new ImageResponse(
    (
      <div style={{ width: WIDTH, height, display: "flex", flexDirection: "column", background: C.paper, color: C.ink, fontFamily: "Noto Sans, Noto Sans Ext", fontSize: 28 }}>
        {/* Header */}
        <div style={{ display: "flex", flexDirection: "column", background: C.ink, color: "white", padding: "48px 56px 40px", height: 300 }}>
          <div style={{ display: "flex", fontSize: 28, letterSpacing: 4, color: C.amber, fontWeight: 700 }}>{societyName.toUpperCase()}</div>
          <div style={{ display: "flex", fontSize: 64, fontWeight: 700, marginTop: 8 }}>{monthLabel(month, true)} maintenance</div>
          <div style={{ display: "flex", marginTop: 20, alignItems: "center" }}>
            <div style={{ display: "flex", background: bill.status === "final" ? C.amber : "#57534e", color: bill.status === "final" ? C.ink : "white", borderRadius: 999, padding: "6px 22px", fontSize: 26, fontWeight: 700 }}>
              {bill.status === "final" ? "Final bill" : "Draft – may change"}
            </div>
            <div style={{ display: "flex", marginLeft: 24, fontSize: 28, color: "#d6d3d1" }}>
              Total ₹{formatNumber(bill.totalRupees)} · {formatNumber(bill.totalLitres)} litres
            </div>
          </div>
        </div>

        {/* How it's calculated */}
        <div style={{ display: "flex", padding: "36px 56px 0", height: 210 }}>
          <div style={{ display: "flex", flexDirection: "column", flex: 1, background: C.waterSoft, borderRadius: 24, padding: "24px 28px", marginRight: 12 }}>
            <div style={{ display: "flex", color: C.water, fontWeight: 700, fontSize: 24 }}>WATER · BY METER</div>
            <div style={{ display: "flex", fontSize: 30, marginTop: 8 }}>
              {formatPaise(bill.waterPoolPaise)} ÷ {formatNumber(bill.totalLitres)} L
            </div>
            <div style={{ display: "flex", fontSize: 36, fontWeight: 700, marginTop: 4 }}>₹{bill.pricePerLitre.toFixed(4)} per litre</div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", flex: 1, background: C.commonSoft, borderRadius: 24, padding: "24px 28px", marginLeft: 12 }}>
            <div style={{ display: "flex", color: C.common, fontWeight: 700, fontSize: 24 }}>COMMON · SHARED BY 12</div>
            <div style={{ display: "flex", fontSize: 30, marginTop: 8 }}>{formatPaise(bill.commonPoolPaise)} ÷ 12 flats</div>
            <div style={{ display: "flex", fontSize: 36, fontWeight: 700, marginTop: 4 }}>₹{bill.commonPerFlat.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} per flat</div>
          </div>
        </div>

        {/* Table */}
        <div style={{ display: "flex", flexDirection: "column", margin: "28px 56px 0", background: "white", borderRadius: 24, border: `2px solid ${C.line}`, overflow: "hidden" }}>
          <div style={{ display: "flex", height: 70, background: "#f5f5f4", color: C.muted, fontSize: 24, fontWeight: 700 }}>
            {cols.map((c) => (
              <div key={c.key} style={cell(c.w, c.key === "flat" ? "flex-start" : c.key === "status" ? "center" : "flex-end")}>
                {c.label}
              </div>
            ))}
          </div>
          {s.rows.map((r, i) => {
            const l = r.line!;
            return (
              <div key={r.flat.id} style={{ display: "flex", height: ROW, borderTop: `1px solid ${C.line}`, background: i % 2 ? "#fafaf9" : "white" }}>
                <div style={{ ...cell(cols[0].w, "flex-start"), fontWeight: 700, fontSize: 30 }}>{r.flat.id}</div>
                <div style={{ ...cell(cols[1].w), color: C.muted }}>{formatNumber(l.litres)}</div>
                <div style={cell(cols[2].w)}>{money2(l.waterPaise)}</div>
                <div style={cell(cols[3].w)}>{money2(l.commonPaise)}</div>
                <div style={{ ...cell(cols[4].w), color: l.prevPendingPaise ? C.red : C.muted }}>{l.prevPendingPaise ? formatNumber(Math.round(l.prevPendingPaise / 100)) : "–"}</div>
                <div style={{ ...cell(cols[5].w), background: C.amberSoft, fontWeight: 700, fontSize: 32 }}>₹{formatNumber(l.total)}</div>
                <div style={cell(cols[6].w, "center")}>
                  {r.status === "paid" ? (
                    <div style={{ display: "flex", background: C.greenSoft, color: C.green, borderRadius: 999, padding: "2px 14px", fontSize: 22, fontWeight: 700, whiteSpace: "nowrap" }}>
                      Paid{r.lastPaidOn ? ` ${shortDate(r.lastPaidOn)}` : ""}
                    </div>
                  ) : r.status === "part" ? (
                    <div style={{ display: "flex", color: C.red, fontSize: 22, fontWeight: 700 }}>{formatPaise(r.duePaise)} left</div>
                  ) : (
                    <div style={{ display: "flex", color: C.muted, fontSize: 22 }}>Due</div>
                  )}
                </div>
              </div>
            );
          })}
          <div style={{ display: "flex", height: 80, borderTop: `2px solid ${C.ink}`, background: C.amberSoft, fontWeight: 700, fontSize: 32, alignItems: "center" }}>
            <div style={{ ...cell(cols[0].w + cols[1].w + cols[2].w + cols[3].w + cols[4].w, "flex-start") }}>Total maintenance</div>
            <div style={{ ...cell(cols[5].w), fontSize: 36 }}>₹{formatNumber(bill.totalRupees)}</div>
            <div style={{ ...cell(cols[6].w, "center"), fontSize: 22, color: C.green }}>
              {s.paidCount}/12 paid
            </div>
          </div>
        </div>

        {/* Expenses */}
        <div style={{ display: "flex", flexDirection: "column", margin: "28px 56px 0" }}>
          <div style={{ display: "flex", fontWeight: 700, fontSize: 30, marginBottom: 12 }}>Expenses this month · {formatPaise(s.spentPaise)}</div>
          <div style={{ display: "flex" }}>
            {[waterLines, commonLines].map((lines, k) => (
              <div key={k} style={{ display: "flex", flexDirection: "column", flex: 1, marginRight: k === 0 ? 24 : 0, marginLeft: k === 1 ? 24 : 0 }}>
                {lines.map(([c, v]) => (
                  <div key={c} style={{ display: "flex", justifyContent: "space-between", height: 44, alignItems: "center", borderBottom: `1px solid ${C.line}` }}>
                    <div style={{ display: "flex", color: k === 0 ? C.water : C.common }}>{categoryLabel(c)}</div>
                    <div style={{ display: "flex", fontWeight: 700 }}>{formatPaise(v)}</div>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>

        {/* Footer */}
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", margin: "auto 56px 48px", background: C.ink, color: "white", borderRadius: 24, padding: "28px 32px" }}>
          <div style={{ display: "flex", fontSize: 34 }}>
            Pay to PhonePe / GPay&nbsp;<span style={{ color: C.amber, fontWeight: 700 }}>{upiNumber}</span>
          </div>
          <div style={{ display: "flex", fontSize: 26, color: "#d6d3d1", marginTop: 6 }}>and share the confirmation in the group. Thank you!</div>
        </div>
      </div>
    ),
    {
      width: WIDTH,
      height,
      fonts: [
        { name: "Noto Sans", data: l400, weight: 400, style: "normal" },
        { name: "Noto Sans", data: l700, weight: 700, style: "normal" },
        { name: "Noto Sans Ext", data: e400, weight: 400, style: "normal" },
        { name: "Noto Sans Ext", data: e700, weight: 700, style: "normal" },
      ],
      headers: {
        "Cache-Control": "no-store",
        "Content-Disposition": `inline; filename="vinayaka-${month}.png"`,
      },
    },
  );
}
