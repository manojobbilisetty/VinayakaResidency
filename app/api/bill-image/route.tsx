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
  ink: "#18181b",
  muted: "#71717a",
  faint: "#a1a1aa",
  line: "#e4e4e7",
  paper: "#f4f4f5",
  amber: "#fbbf24",
  amberDeep: "#b45309",
  water: "#0369a1",
  waterSoft: "#e0f2fe",
  common: "#6d28d9",
  commonSoft: "#ede9fe",
  green: "#047857",
  greenSoft: "#d1fae5",
  rose: "#be123c",
  roseSoft: "#ffe4e6",
  amberSoft: "#fef3c7",
};

const WIDTH = 1080;
const PAD = 56;
const CARD_H = 182;
const GAP = 20;

export async function GET(req: Request) {
  if (!(await getViewer())) return new Response("Not authorised", { status: 401 });
  const all = await loadAll();
  const month = resolveMonth(new URL(req.url).searchParams.get("m") ?? undefined, all.ledger);
  const s = summariseMonth(all, month);
  const bill = s.bill;
  if (!bill) return new Response(`No bill for ${monthLabel(month)}`, { status: 404 });
  const { societyName, upiNumber, upiId } = all.settings;

  const byCat = new Map<string, number>();
  for (const e of s.expenses) byCat.set(e.category, (byCat.get(e.category) ?? 0) + toPaise(e.amount));
  const expenseLines = [...byCat].sort((a, b) => Number(isWaterCategory(b[0])) - Number(isWaterCategory(a[0])) || b[1] - a[1]);

  const pairs: (typeof s.rows)[] = [];
  for (let i = 0; i < s.rows.length; i += 2) pairs.push(s.rows.slice(i, i + 2));

  const HEADER = 400;
  const RATES = 250;
  const GRID = 80 + pairs.length * (CARD_H + GAP);
  const EXPENSES = 140 + expenseLines.length * 56 + 70;
  const FOOTER = 270;
  const height = HEADER + RATES + GRID + EXPENSES + FOOTER;

  const [l400, l700, e400, e700] = await fontsPromise;
  const cardW = (WIDTH - PAD * 2 - GAP) / 2;
  const rupees2 = (n: number) => n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  return new ImageResponse(
    (
      <div style={{ width: WIDTH, height, display: "flex", flexDirection: "column", background: C.paper, color: C.ink, fontFamily: "Noto Sans, Noto Sans Ext", fontSize: 28 }}>
        {/* Header */}
        <div style={{ display: "flex", flexDirection: "column", background: C.ink, color: "white", padding: `52px ${PAD}px 0`, height: HEADER }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div style={{ display: "flex", fontSize: 28, letterSpacing: 5, color: C.amber, fontWeight: 700 }}>{societyName.toUpperCase()}</div>
            <div
              style={{
                display: "flex",
                borderRadius: 999,
                padding: "6px 22px",
                fontSize: 24,
                fontWeight: 700,
                background: bill.status === "final" ? "rgba(52,211,153,0.18)" : "rgba(251,191,36,0.18)",
                color: bill.status === "final" ? "#6ee7b7" : C.amber,
              }}
            >
              {bill.status === "final" ? "FINAL BILL" : "DRAFT · MAY CHANGE"}
            </div>
          </div>
          <div style={{ display: "flex", fontSize: 44, marginTop: 18, color: "#d4d4d8" }}>{monthLabel(month, true)} maintenance</div>
          <div style={{ display: "flex", fontSize: 112, fontWeight: 700, lineHeight: 1.1, letterSpacing: -2 }}>₹{formatNumber(bill.totalRupees)}</div>
          <div style={{ display: "flex", flexDirection: "column", marginTop: 18 }}>
            <div style={{ display: "flex", height: 14, borderRadius: 999, background: "rgba(255,255,255,0.14)", width: WIDTH - PAD * 2 }}>
              <div style={{ display: "flex", height: 14, borderRadius: 999, background: "#34d399", width: ((WIDTH - PAD * 2) * s.paidCount) / 12 }} />
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 26, color: "#a1a1aa", marginTop: 10 }}>
              <span>
                {s.paidCount} of 12 flats paid
              </span>
              <span>{formatNumber(bill.totalLitres)} litres used</span>
            </div>
          </div>
        </div>

        {/* How it's split */}
        <div style={{ display: "flex", padding: `40px ${PAD}px 0`, height: RATES }}>
          {[
            { title: "WATER · BY YOUR METER", fg: C.water, bg: C.waterSoft, big: `₹${bill.pricePerLitre.toFixed(4)}`, unit: "per litre", sub: `${formatPaise(bill.waterPoolPaise)} ÷ ${formatNumber(bill.totalLitres)} L` },
            { title: "COMMON · SHARED BY 12", fg: C.common, bg: C.commonSoft, big: `₹${rupees2(bill.commonPerFlat)}`, unit: "per flat", sub: `${formatPaise(bill.commonPoolPaise)} ÷ 12 flats` },
          ].map((b, k) => (
            <div key={k} style={{ display: "flex", flexDirection: "column", flex: 1, background: b.bg, borderRadius: 28, padding: "26px 30px", marginLeft: k ? GAP / 2 : 0, marginRight: k ? 0 : GAP / 2 }}>
              <div style={{ display: "flex", color: b.fg, fontWeight: 700, fontSize: 24, letterSpacing: 1 }}>{b.title}</div>
              <div style={{ display: "flex", alignItems: "baseline", marginTop: 10 }}>
                <span style={{ fontSize: 52, fontWeight: 700 }}>{b.big}</span>
                <span style={{ fontSize: 28, color: C.muted, marginLeft: 10 }}>{b.unit}</span>
              </div>
              <div style={{ display: "flex", fontSize: 28, color: C.muted, marginTop: 4 }}>{b.sub}</div>
            </div>
          ))}
        </div>

        {/* Flats */}
        <div style={{ display: "flex", flexDirection: "column", padding: `0 ${PAD}px`, height: GRID }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", height: 80, paddingBottom: 16 }}>
            <span style={{ fontSize: 32, fontWeight: 700 }}>Amount per flat</span>
            <span style={{ fontSize: 24, color: C.faint }}>water + common + previous pending</span>
          </div>
          {pairs.map((pair, pi) => (
            <div key={pi} style={{ display: "flex", marginBottom: GAP }}>
              {pair.map((r, k) => {
                const l = r.line!;
                const paid = r.status === "paid";
                const pill =
                  r.status === "paid"
                    ? { bg: C.greenSoft, fg: C.green, t: `Paid${r.lastPaidOn ? ` ${shortDate(r.lastPaidOn)}` : ""}` }
                    : r.status === "part"
                      ? { bg: C.amberSoft, fg: C.amberDeep, t: `${formatPaise(r.duePaise)} left` }
                      : { bg: C.roseSoft, fg: C.rose, t: "Due" };
                return (
                  <div
                    key={r.flat.id}
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      width: cardW,
                      height: CARD_H,
                      marginLeft: k ? GAP : 0,
                      background: "white",
                      borderRadius: 26,
                      border: `2px solid ${paid ? "#a7f3d0" : C.line}`,
                      padding: "22px 28px",
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span style={{ fontSize: 30, fontWeight: 700, color: C.muted }}>Flat {r.flat.id}</span>
                      <span style={{ display: "flex", background: pill.bg, color: pill.fg, borderRadius: 999, padding: "4px 16px", fontSize: 24, fontWeight: 700 }}>{pill.t}</span>
                    </div>
                    <div style={{ display: "flex", fontSize: 60, fontWeight: 700, letterSpacing: -1, lineHeight: 1.15, marginTop: 4 }}>₹{formatNumber(l.total)}</div>
                    <div style={{ display: "flex", fontSize: 28, color: C.muted }}>
                      {formatNumber(l.litres)} L{l.prevPendingPaise > 0 ? ` · incl. ${formatPaise(l.prevPendingPaise)} pending` : ""}
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
        </div>

        {/* Expenses, receipt style */}
        <div style={{ display: "flex", flexDirection: "column", margin: `20px ${PAD}px 0`, background: "white", borderRadius: 28, padding: "30px 34px", height: EXPENSES - 40 }}>
          <div style={{ display: "flex", fontSize: 32, fontWeight: 700, marginBottom: 14 }}>Expenses this month</div>
          {expenseLines.map(([c, v]) => (
            <div key={c} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", height: 56, borderBottom: `2px dashed ${C.line}` }}>
              <div style={{ display: "flex", alignItems: "center" }}>
                <div style={{ display: "flex", width: 14, height: 14, borderRadius: 99, background: isWaterCategory(c) ? C.water : C.common, marginRight: 14 }} />
                <span style={{ fontSize: 30 }}>{categoryLabel(c)}</span>
              </div>
              <span style={{ fontSize: 30, fontWeight: 700 }}>{formatPaise(v)}</span>
            </div>
          ))}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", height: 70, fontSize: 34, fontWeight: 700 }}>
            <span>Total</span>
            <span>{formatPaise(s.spentPaise)}</span>
          </div>
        </div>

        {/* Pay */}
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", margin: `auto ${PAD}px 52px`, background: C.amber, color: C.ink, borderRadius: 28, padding: "30px 32px" }}>
          <div style={{ display: "flex", fontSize: 28, fontWeight: 700, letterSpacing: 2 }}>PAY BY PHONEPE / GPAY</div>
          <div style={{ display: "flex", fontSize: 64, fontWeight: 700, letterSpacing: 2, marginTop: 2 }}>{upiNumber.replace(/(\d{5})(\d{5})/, "$1 $2")}</div>
          <div style={{ display: "flex", fontSize: 26, marginTop: 2 }}>{upiId ? `UPI ID ${upiId} · ` : ""}share the screenshot in the group. Thank you!</div>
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
