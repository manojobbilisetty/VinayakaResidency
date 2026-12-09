import { describe, expect, it } from "vitest";
import { computeBill, computeLedger, flatPayStatus, type BillFlatInput } from "./billing";
import { toPaise, paiseToString } from "./money";

// November 2026, straight from the committee's Excel sheet.
const NOV_READINGS: [string, number, number, number, string, number][] = [
  // flat, from,  to,    litres, sheet (unrounded), maintenance
  ["101", 34327, 37845, 3518, "3904.85", 3905],
  ["102", 41209, 41727, 518, "1518.25", 1518],
  ["201", 25169, 26410, 1241, "2093.42", 2093],
  ["202", 30485, 30990, 505, "1507.91", 1508],
  ["301", 26657, 26889, 232, "1290.73", 1291],
  ["302", 40135, 42157, 2022, "2714.73", 2715],
  ["401", 14771, 14850, 79, "1169.01", 1169],
  ["402", 21076, 21837, 761, "1711.57", 1712],
  ["501", 18675, 19483, 808, "1748.96", 1749],
  ["502", 30139, 31221, 1082, "1966.93", 1967],
  ["601", 21539, 22855, 1316, "2153.09", 2153],
  ["602", 25406, 26397, 991, "1894.54", 1895],
];

const NOV_EXPENSES = [
  { category: "Manjeera water", amount: "6500" },
  { category: "Water tanker", amount: "3900" },
  { category: "Watchman salary", amount: "6000" },
  { category: "Power bill", amount: "5074" },
  { category: "Dust collection", amount: "1200" },
  { category: "Other", amount: "1000" },
];

const novFlats = (): BillFlatInput[] =>
  NOV_READINGS.map(([flatId, from, to]) => ({ flatId, from, to, prevPendingPaise: 0 }));

describe("computeBill: November 2026 matches the Excel sheet", () => {
  const bill = computeBill({ flats: novFlats(), expenses: NOV_EXPENSES });

  it("splits the pools", () => {
    expect(bill.waterPoolPaise).toBe(toPaise("10400"));
    expect(bill.commonPoolPaise).toBe(toPaise("13274"));
    expect(bill.totalLitres).toBe(13073);
  });

  it("has the sheet's water price and common share", () => {
    expect(bill.pricePerLitre.toFixed(6)).toBe("0.795533");
    expect(bill.commonPerFlat.toFixed(3)).toBe("1106.167");
  });

  it.each(NOV_READINGS)("flat %s: %d → %d", (flatId, _from, _to, litres, sheet, maintenance) => {
    const line = bill.lines.find((l) => l.flatId === flatId)!;
    expect(line.litres).toBe(litres);
    expect(paiseToString(line.exactPaise)).toBe(sheet);
    expect(line.total).toBe(maintenance);
  });

  it("totals ₹23,675 rounded against the sheet's ₹23,674", () => {
    expect(bill.totalRupees).toBe(23675);
    expect(bill.exactTotalPaise).toBe(toPaise("23674"));
    expect(bill.warnings).toEqual([]);
  });
});

describe("computeBill: edge cases", () => {
  it("adds previous pending and lets an override win", () => {
    const flats = novFlats();
    flats[0].prevPendingPaise = toPaise("500");
    flats[1].prevPendingPaise = toPaise("700");
    flats[1].prevPendingOverridePaise = toPaise("200");
    const bill = computeBill({ flats, expenses: NOV_EXPENSES });
    expect(bill.lines[0].total).toBe(3905 + 500); // 3904.85 + 500 → 4405
    expect(bill.lines[1].prevPendingOverridden).toBe(true);
    expect(bill.lines[1].prevPendingPaise).toBe(toPaise("200"));
    expect(bill.lines[1].total).toBe(1718); // 1518.25 + 200
  });

  it("an override of 0 still wins over a computed pending", () => {
    const flats = novFlats();
    flats[2].prevPendingPaise = toPaise("900");
    flats[2].prevPendingOverridePaise = 0;
    const bill = computeBill({ flats, expenses: NOV_EXPENSES });
    expect(bill.lines[2].total).toBe(2093);
  });

  it("rounds halves up", () => {
    const flats: BillFlatInput[] = Array.from({ length: 12 }, (_, i) => ({
      flatId: String(i),
      from: 0,
      to: 0,
      prevPendingPaise: 0,
    }));
    // 6 ÷ 12 = ₹0.50 → ₹1
    const bill = computeBill({ flats, expenses: [{ category: "Other", amount: "6" }] });
    expect(bill.lines[0].total).toBe(1);
  });

  it("treats to < from and missing readings as 0 litres with a warning", () => {
    const flats = novFlats();
    flats[0].to = flats[0].from! - 1;
    flats[1].from = null;
    const bill = computeBill({ flats, expenses: NOV_EXPENSES });
    expect(bill.lines[0].litres).toBe(0);
    expect(bill.lines[1].litres).toBe(0);
    expect(bill.warnings).toContain('Flat 101: "to" reading is less than "from"');
    expect(bill.warnings).toContain("Flat 102: meter reading missing");
  });

  it("does not divide by zero when nobody used water", () => {
    const flats = novFlats().map((f) => ({ ...f, to: f.from }));
    const bill = computeBill({ flats, expenses: NOV_EXPENSES });
    expect(bill.pricePerLitre).toBe(0);
    expect(bill.lines.every((l) => l.waterPaise === 0)).toBe(true);
    expect(bill.warnings.some((w) => w.includes("total litres is 0"))).toBe(true);
  });
});

describe("computeLedger", () => {
  const readings = NOV_READINGS.map(([flatId, from, to]) => ({
    month: "2026-11",
    flatId,
    from,
    to,
    prevPendingOverride: null,
  }));
  const expenses = NOV_EXPENSES.map((e) => ({ ...e, month: "2026-11" }));
  // December: everybody uses 100 litres; same expenses.
  const decReadings = NOV_READINGS.map(([flatId, , to]) => ({
    month: "2026-12",
    flatId,
    from: to,
    to: to + 100,
    prevPendingOverride: null as string | null,
  }));
  const decExpenses = NOV_EXPENSES.map((e) => ({ ...e, month: "2026-12" }));
  const payments = [
    { flatId: "202", billMonth: "2026-11", amount: "1508.00" },
    { flatId: "501", billMonth: "2026-11", amount: "1000.00" }, // partial
    { flatId: "501", billMonth: "2026-11", amount: "749.00" }, //  …and the rest
    { flatId: "101", billMonth: "2026-11", amount: "905.00" }, // partial only
  ];

  it("carries unpaid November amounts into December", () => {
    const ledger = computeLedger({
      readings: [...readings, ...decReadings],
      expenses: [...expenses, ...decExpenses],
      payments,
      bills: [],
    });
    const dec = ledger.get("2026-12")!;
    const line = (id: string) => dec.lines.find((l) => l.flatId === id)!;
    expect(line("202").prevPendingPaise).toBe(0);
    expect(line("501").prevPendingPaise).toBe(0);
    expect(line("101").prevPendingPaise).toBe(toPaise("3000"));
    expect(line("102").prevPendingPaise).toBe(toPaise("1518"));
    // December: 1200 litres total, water 10400/1200 per L → 866.67 each; common 1106.17
    expect(line("202").total).toBe(1973); // 866.67 + 1106.17 = 1972.83
    expect(line("101").total).toBe(1973 + 3000);
  });

  it("never carries a negative pending when a flat overpays", () => {
    const ledger = computeLedger({
      readings: [...readings, ...decReadings],
      expenses: [...expenses, ...decExpenses],
      payments: [{ flatId: "102", billMonth: "2026-11", amount: "2000" }],
      bills: [],
    });
    expect(ledger.get("2026-12")!.lines.find((l) => l.flatId === "102")!.prevPendingPaise).toBe(0);
  });

  it("uses the frozen snapshot for a finalized month, even if expenses change", () => {
    const first = computeLedger({ readings, expenses, payments: [], bills: [] }).get("2026-11")!;
    const { month: _m, status: _s, source: _src, ...snapshot } = first;
    const ledger = computeLedger({
      readings,
      expenses: [...expenses, { month: "2026-11", category: "Repairs", amount: "12000" }],
      payments: [],
      bills: [{ month: "2026-11", status: "final", snapshot }],
    });
    const nov = ledger.get("2026-11")!;
    expect(nov.source).toBe("snapshot");
    expect(nov.totalRupees).toBe(23675);
  });

  it("honours a per-flat pending override", () => {
    const dec = decReadings.map((r) => (r.flatId === "102" ? { ...r, prevPendingOverride: "0" } : r));
    const ledger = computeLedger({
      readings: [...readings, ...dec],
      expenses: [...expenses, ...decExpenses],
      payments: [],
      bills: [],
    });
    const l = ledger.get("2026-12")!.lines.find((x) => x.flatId === "102")!;
    expect(l.prevPendingOverridden).toBe(true);
    expect(l.prevPendingComputedPaise).toBe(toPaise("1518"));
    expect(l.total).toBe(1973);
  });
});

describe("flatPayStatus", () => {
  it("classifies paid / part / pending", () => {
    expect(flatPayStatus(1508, toPaise("1508"))).toEqual({ duePaise: 0, status: "paid" });
    expect(flatPayStatus(1508, toPaise("1000"))).toEqual({ duePaise: 50800, status: "part" });
    expect(flatPayStatus(1508, 0)).toEqual({ duePaise: 150800, status: "pending" });
  });
});

describe("money", () => {
  it("parses amounts exactly", () => {
    expect(toPaise("1,508.5")).toBe(150850);
    expect(toPaise("0.07")).toBe(7);
    expect(toPaise(23674)).toBe(2367400);
    expect(paiseToString(150850)).toBe("1508.50");
    expect(() => toPaise("12abc")).toThrow();
  });
});
