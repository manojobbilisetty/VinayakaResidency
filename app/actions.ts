"use server";

/**
 * Every write in the app goes through these server actions. Each one checks
 * the session first (via `mutate`), validates input, and writes the change
 * plus its audit_log row in a single transaction. Nothing is hard-deleted.
 */
import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { and, eq, isNull } from "drizzle-orm";
import { schema, type Tx } from "@/db";
import { audit, mutate } from "@/lib/audit";
import { toSnapshot } from "@/lib/billing";
import { EXPENSE_CATEGORIES, FLAT_IDS, PAYMENT_MODES, SHEET_CATEGORIES } from "@/lib/constants";
import { loadAll } from "@/lib/data";
import { formatPaise, normaliseAmount, toPaise } from "@/lib/money";
import { defaultExpenseDate, isMonth, monthLabel } from "@/lib/months";
import { NotAuthorisedError, requireViewer, type Viewer } from "@/lib/session";

export type ActionResult = { ok: true; message?: string } | { ok: false; error: string };

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const clean = (s: unknown) => {
  const v = typeof s === "string" ? s.trim() : "";
  return v === "" ? null : v;
};
class UserError extends Error {}
function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new UserError(msg);
}

async function run(fn: () => Promise<string | void>): Promise<ActionResult> {
  try {
    const message = await fn();
    revalidatePath("/", "layout");
    return { ok: true, message: message || undefined };
  } catch (e) {
    if (e instanceof UserError || e instanceof NotAuthorisedError) return { ok: false, error: e.message };
    const err = e as { code?: string; cause?: { code?: string }; message?: string };
    const code = err.code ?? err.cause?.code;
    if (code === "23505") return { ok: false, error: "That record already exists." };
    if (code === "23514") return { ok: false, error: "That value is not allowed (check the numbers)." };
    if (err.message?.startsWith("Not a valid amount") || err.message?.startsWith("Amount")) return { ok: false, error: err.message };
    console.error(e);
    return { ok: false, error: "Something went wrong. Nothing was saved." };
  }
}

async function isFinal(tx: Tx, month: string) {
  const [b] = await tx.select().from(schema.bills).where(and(eq(schema.bills.month, month), isNull(schema.bills.deletedAt)));
  return b?.status === "final";
}

const now = () => new Date();

/* ---------------------------------------------------------------- payments */

export async function addPayment(input: {
  flatId: string;
  billMonth: string;
  amount: string;
  paidOn: string;
  mode: string;
  reference?: string;
  note?: string;
}): Promise<ActionResult> {
  return run(async () => {
    assert((FLAT_IDS as readonly string[]).includes(input.flatId), "Unknown flat");
    assert(isMonth(input.billMonth), "Pick a bill month");
    assert(DATE_RE.test(input.paidOn), "Enter the payment date");
    assert((PAYMENT_MODES as readonly string[]).includes(input.mode), "Pick a payment mode");
    const amount = normaliseAmount(input.amount);
    await mutate(async (tx, v) => {
      const [row] = await tx
        .insert(schema.payments)
        .values({
          flatId: input.flatId,
          billMonth: input.billMonth,
          amount,
          paidOn: input.paidOn,
          mode: input.mode,
          reference: clean(input.reference),
          note: clean(input.note),
        })
        .returning();
      await audit(tx, v, "create", "payment", row.id, null, row);
    });
    return `Payment of ${formatPaise(toPaise(amount))} recorded for flat ${input.flatId}`;
  });
}

/* ------------------------------------------------------------ soft delete */

type Entity = "payment" | "expense" | "reading";

const tables = {
  payment: schema.payments,
  expense: schema.expenses,
  reading: schema.meterReadings,
} as const;

async function setDeleted(tx: Tx, entity: Entity, id: number, by: string | null) {
  const t = tables[entity];
  const [before] = await tx.select().from(t).where(eq(t.id, id));
  assert(before, "Record not found");
  const [after] = await tx
    .update(t)
    .set({ deletedAt: by ? now() : null, deletedBy: by, updatedAt: now() })
    .where(eq(t.id, id))
    .returning();
  return { before, after };
}

async function assertReadingEditable(tx: Tx, id: number, restoring: boolean) {
  const [r] = await tx.select().from(schema.meterReadings).where(eq(schema.meterReadings.id, id));
  assert(r, "Record not found");
  assert(!(await isFinal(tx, r.month)), `The ${monthLabel(r.month)} bill is finalized. Reopen it first.`);
  if (restoring) {
    const [clash] = await tx
      .select()
      .from(schema.meterReadings)
      .where(and(eq(schema.meterReadings.month, r.month), eq(schema.meterReadings.flatId, r.flatId), isNull(schema.meterReadings.deletedAt)));
    assert(!clash, `Flat ${r.flatId} already has a ${monthLabel(r.month)} reading. Edit that one instead.`);
  }
}

export async function deleteRecord(entity: Entity, id: string): Promise<ActionResult> {
  return run(async () => {
    assert(entity in tables, "Unknown record type");
    const numId = Number(id);
    await mutate(async (tx, v) => {
      if (entity === "reading") await assertReadingEditable(tx, numId, false);
      const { before, after } = await setDeleted(tx, entity, numId, v.user);
      assert(!before.deletedAt, "Already deleted");
      await audit(tx, v, "delete", entity, numId, before, after);
    });
    return "Moved to Trash. You can restore it from Trash & history.";
  });
}

export async function restoreRecord(entity: Entity, id: string): Promise<ActionResult> {
  return run(async () => {
    assert(entity in tables, "Unknown record type");
    const numId = Number(id);
    await mutate(async (tx, v) => {
      if (entity === "reading") await assertReadingEditable(tx, numId, true);
      const { before, after } = await setDeleted(tx, entity, numId, null);
      assert(before.deletedAt, "Nothing to restore");
      await audit(tx, v, "restore", entity, numId, before, after);
    });
    return "Restored";
  });
}

/* ------------------------------------------------------------ month sheet */

export interface SheetReadingInput {
  flatId: string;
  from: string;
  to: string;
  override: string;
}

function parseReadings(rows: SheetReadingInput[]) {
  return rows.map((r) => {
    assert((FLAT_IDS as readonly string[]).includes(r.flatId), "Unknown flat");
    const from = r.from.trim(), to = r.to.trim(), ov = r.override.trim();
    if (from === "" && to === "") return null;
    assert(/^\d+$/.test(from) && /^\d+$/.test(to), `Flat ${r.flatId}: enter whole-number meter readings for both From and To`);
    const f = Number(from), t = Number(to);
    assert(t >= f, `Flat ${r.flatId}: "To" (${t}) can't be less than "From" (${f})`);
    return { flatId: r.flatId, from: f, to: t, override: ov === "" ? null : normaliseAmount(ov, { allowZero: true }) };
  });
}

async function ensureBill(tx: Tx, v: Viewer, month: string) {
  const [bill] = await tx.select().from(schema.bills).where(eq(schema.bills.month, month));
  if (!bill) {
    const [b] = await tx.insert(schema.bills).values({ month, status: "draft" }).returning();
    await audit(tx, v, "create", "bill", month, null, b);
  }
}

async function saveReadingsTx(tx: Tx, v: Viewer, month: string, parsed: ReturnType<typeof parseReadings>) {
  let changed = 0;
  for (const r of parsed) {
    if (!r) continue;
    const [existing] = await tx
      .select()
      .from(schema.meterReadings)
      .where(and(eq(schema.meterReadings.month, month), eq(schema.meterReadings.flatId, r.flatId), isNull(schema.meterReadings.deletedAt)));
    if (existing) {
      const same =
        existing.readingFrom === r.from &&
        existing.readingTo === r.to &&
        (existing.prevPendingOverride === null ? null : toPaise(existing.prevPendingOverride)) === (r.override === null ? null : toPaise(r.override));
      if (same) continue;
      const [after] = await tx
        .update(schema.meterReadings)
        .set({ readingFrom: r.from, readingTo: r.to, prevPendingOverride: r.override, updatedAt: now() })
        .where(eq(schema.meterReadings.id, existing.id))
        .returning();
      await audit(tx, v, "update", "reading", existing.id, existing, after);
    } else {
      const [row] = await tx
        .insert(schema.meterReadings)
        .values({ month, flatId: r.flatId, readingFrom: r.from, readingTo: r.to, prevPendingOverride: r.override })
        .returning();
      await audit(tx, v, "create", "reading", row.id, null, row);
    }
    changed++;
  }
  return changed;
}

/**
 * The monthly sheet: meter readings plus the six usual expense lines, saved
 * together. A blank or 0 expense removes that line (to Trash). Categories that
 * already have several entries this month are edited on the Spend screen.
 */
export async function saveMonthSheet(
  month: string,
  readings: SheetReadingInput[],
  expenses: { category: string; amount: string }[],
): Promise<ActionResult> {
  return run(async () => {
    assert(isMonth(month), "Pick a month");
    const parsed = parseReadings(readings);
    const exp = expenses.map((e) => {
      assert((SHEET_CATEGORIES as readonly string[]).includes(e.category), "Unknown expense line");
      const paise = toPaise(e.amount);
      assert(paise >= 0, `${e.category}: amount can't be negative`);
      return { category: e.category, paise, amount: paise > 0 ? normaliseAmount(e.amount) : null };
    });
    await mutate(async (tx, v) => {
      assert(!(await isFinal(tx, month)), `The ${monthLabel(month)} bill is finalized. Reopen it to make changes.`);
      const [existingBill] = await tx.select().from(schema.bills).where(eq(schema.bills.month, month));
      assert(existingBill || parsed.some(Boolean) || exp.some((e) => e.paise > 0), "Enter the meter readings or expenses first");
      await ensureBill(tx, v, month);
      await saveReadingsTx(tx, v, month, parsed);
      for (const e of exp) {
        const rows = await tx
          .select()
          .from(schema.expenses)
          .where(and(eq(schema.expenses.month, month), eq(schema.expenses.category, e.category), isNull(schema.expenses.deletedAt)));
        const current = rows.reduce((s, r) => s + toPaise(r.amount), 0);
        if (current === e.paise) continue;
        assert(rows.length <= 1, `${e.category} has ${rows.length} entries this month. Change them on the Spend screen.`);
        const row = rows[0];
        if (!row) {
          const [created] = await tx
            .insert(schema.expenses)
            .values({ month, date: defaultExpenseDate(month), category: e.category, amount: e.amount! })
            .returning();
          await audit(tx, v, "create", "expense", created.id, null, created);
        } else if (e.amount === null) {
          const { before, after } = await setDeleted(tx, "expense", row.id, v.user);
          await audit(tx, v, "delete", "expense", row.id, before, after);
        } else {
          const [after] = await tx.update(schema.expenses).set({ amount: e.amount, updatedAt: now() }).where(eq(schema.expenses.id, row.id)).returning();
          await audit(tx, v, "update", "expense", row.id, row, after);
        }
      }
    });
    return `${monthLabel(month)} sheet saved`;
  });
}

/* ------------------------------------------------------------------ bills */

export async function finalizeBill(month: string): Promise<ActionResult> {
  return run(async () => {
    assert(isMonth(month), "Pick a month");
    await requireViewer();
    const all = await loadAll();
    const bill = all.ledger.get(month);
    assert(bill, `There is no bill for ${monthLabel(month)} yet`);
    assert(bill.status === "draft", "This bill is already finalized");
    const blocking = bill.warnings.filter((w) => w.includes("meter reading missing") || w.includes("less than"));
    assert(blocking.length === 0, `Fix these first: ${blocking.join("; ")}`);
    const snapshot = toSnapshot(bill);
    await mutate(async (tx, v) => {
      const [before] = await tx.select().from(schema.bills).where(eq(schema.bills.month, month));
      assert(before?.status !== "final", "This bill is already finalized");
      const values = { status: "final" as const, snapshot, finalizedAt: now(), finalizedBy: v.user, updatedAt: now(), deletedAt: null, deletedBy: null };
      const [after] = before
        ? await tx.update(schema.bills).set(values).where(eq(schema.bills.month, month)).returning()
        : await tx.insert(schema.bills).values({ month, ...values }).returning();
      await audit(tx, v, "finalize", "bill", month, before ?? null, after);
    });
    return `${monthLabel(month)} bill finalized at ${formatPaise(bill.totalRupees * 100)}`;
  });
}

export async function reopenBill(month: string): Promise<ActionResult> {
  return run(async () => {
    assert(isMonth(month), "Pick a month");
    await mutate(async (tx, v) => {
      const [before] = await tx.select().from(schema.bills).where(eq(schema.bills.month, month));
      assert(before?.status === "final", "This bill is not finalized");
      const [after] = await tx
        .update(schema.bills)
        .set({ status: "draft", snapshot: null, finalizedAt: null, finalizedBy: null, updatedAt: now() })
        .where(eq(schema.bills.month, month))
        .returning();
      await audit(tx, v, "reopen", "bill", month, before, after);
    });
    return `${monthLabel(month)} bill reopened. You can edit the sheet again.`;
  });
}

/* --------------------------------------------------------------- expenses */

export interface ExpenseInput {
  date: string;
  month: string;
  category: string;
  amount: string;
  details?: string;
  paidBy?: string;
  mode?: string;
}

function parseExpense(input: ExpenseInput) {
  assert(DATE_RE.test(input.date), "Enter the date");
  assert(isMonth(input.month), "Pick the bill month");
  assert((EXPENSE_CATEGORIES as readonly string[]).includes(input.category), "Pick a category");
  return {
    date: input.date,
    month: input.month,
    category: input.category,
    amount: normaliseAmount(input.amount),
    details: clean(input.details),
    paidBy: clean(input.paidBy),
    mode: clean(input.mode),
  };
}

const frozenNote = (month: string) => ` Note: the ${monthLabel(month)} bill is finalized, so its numbers won't change unless you reopen it.`;

export async function addExpense(input: ExpenseInput): Promise<ActionResult> {
  return run(async () => {
    const values = parseExpense(input);
    let frozen = false;
    await mutate(async (tx, v) => {
      const [row] = await tx.insert(schema.expenses).values(values).returning();
      await audit(tx, v, "create", "expense", row.id, null, row);
      frozen = await isFinal(tx, values.month);
    });
    return `Expense added.${frozen ? frozenNote(values.month) : ""}`;
  });
}

export async function updateExpense(id: number, input: ExpenseInput): Promise<ActionResult> {
  return run(async () => {
    const values = parseExpense(input);
    let frozen = false;
    await mutate(async (tx, v) => {
      const [before] = await tx.select().from(schema.expenses).where(eq(schema.expenses.id, id));
      assert(before && !before.deletedAt, "Expense not found");
      const [after] = await tx.update(schema.expenses).set({ ...values, updatedAt: now() }).where(eq(schema.expenses.id, id)).returning();
      await audit(tx, v, "update", "expense", id, before, after);
      frozen = (await isFinal(tx, values.month)) || (await isFinal(tx, before.month));
    });
    return `Expense updated.${frozen ? frozenNote(values.month) : ""}`;
  });
}

/* ------------------------------------------------------------------ flats */

export async function updateFlat(flatId: string, input: { residentName?: string; phone?: string; notes?: string }): Promise<ActionResult> {
  return run(async () => {
    const phone = clean(input.phone)?.replace(/[\s-]/g, "") ?? null;
    assert(!phone || /^(\+?91)?\d{10}$/.test(phone), "Phone should be a 10-digit mobile number");
    await mutate(async (tx, v) => {
      const [before] = await tx.select().from(schema.flats).where(eq(schema.flats.id, flatId));
      assert(before, "Unknown flat");
      const [after] = await tx
        .update(schema.flats)
        .set({ residentName: clean(input.residentName), phone, notes: clean(input.notes), updatedAt: now() })
        .where(eq(schema.flats.id, flatId))
        .returning();
      await audit(tx, v, "update", "flat", flatId, before, after);
    });
    return `Flat ${flatId} updated`;
  });
}

/* --------------------------------------------------------------- settings */

async function putSetting(tx: Tx, v: Viewer, key: string, value: string) {
  const [before] = await tx.select().from(schema.settings).where(eq(schema.settings.key, key));
  if (before && before.value === value && !before.deletedAt) return;
  if (!before && value === "") return; // nothing to record for an optional setting left empty
  const [after] = await tx
    .insert(schema.settings)
    .values({ key, value })
    .onConflictDoUpdate({ target: schema.settings.key, set: { value, updatedAt: now(), deletedAt: null, deletedBy: null } })
    .returning();
  await audit(tx, v, before ? "update" : "create", "setting", key, before ?? null, after);
}

export async function saveSettings(input: { societyName: string; upiNumber: string; upiId?: string; openingBalance: string }): Promise<ActionResult> {
  return run(async () => {
    const societyName = clean(input.societyName);
    assert(societyName, "Enter the society name");
    const upi = (clean(input.upiNumber) ?? "").replace(/[\s-]/g, "");
    assert(/^\d{10}$/.test(upi), "UPI / PhonePe number should be 10 digits");
    const upiId = (clean(input.upiId) ?? "").replace(/\s/g, "").toLowerCase();
    assert(upiId === "" || /^[a-z0-9._-]{2,}@[a-z0-9]{2,}$/.test(upiId), "UPI ID looks like name@bank (e.g. 9848012345@ybl)");
    const openingBalance = normaliseAmount(input.openingBalance || "0", { allowZero: true });
    await mutate(async (tx, v) => {
      await putSetting(tx, v, "society_name", societyName);
      await putSetting(tx, v, "upi_number", upi);
      await putSetting(tx, v, "upi_id", upiId);
      await putSetting(tx, v, "opening_balance", openingBalance);
    });
    return "Settings saved";
  });
}

export async function setPublicLink(on: boolean): Promise<ActionResult> {
  return run(async () => {
    await mutate((tx, v) => putSetting(tx, v, "public_link", on ? "on" : "off"));
    return on ? "Short link is on." : "Short link is off. It now shows “not found”.";
  });
}

export async function rotateResidentToken(): Promise<ActionResult> {
  return run(async () => {
    const token = randomBytes(18).toString("base64url");
    await mutate((tx, v) => putSetting(tx, v, "resident_token", token));
    return "New resident link created. The old link no longer works.";
  });
}
