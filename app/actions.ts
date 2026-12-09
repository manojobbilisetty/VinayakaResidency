"use server";

/**
 * Every write in the app goes through these server actions. Each one checks
 * the session/role first (via `mutate`), validates input, and writes the change
 * plus its audit_log row in a single transaction. Nothing is hard-deleted.
 */
import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { and, eq, isNull, sql } from "drizzle-orm";
import { schema, type Tx } from "@/db";
import { audit, mutate } from "@/lib/audit";
import { EXPENSE_CATEGORIES, FLAT_IDS, PAYMENT_MODES, SALARY_TYPES } from "@/lib/constants";
import { toSnapshot } from "@/lib/billing";
import { loadAll } from "@/lib/data";
import { formatPaise, normaliseAmount, toPaise } from "@/lib/money";
import { isMonth, monthLabel } from "@/lib/months";
import { NotAuthorisedError, requireEditor } from "@/lib/session";

export type ActionResult = { ok: true; message?: string } | { ok: false; error: string };

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const clean = (s: unknown) => {
  const v = typeof s === "string" ? s.trim() : "";
  return v === "" ? null : v;
};
function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new UserError(msg);
}
class UserError extends Error {}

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

type Entity = "payment" | "expense" | "reading" | "salary_entry" | "member";

const tables = {
  payment: schema.payments,
  expense: schema.expenses,
  reading: schema.meterReadings,
  salary_entry: schema.salaryEntries,
} as const;

async function setDeleted(tx: Tx, entity: Exclude<Entity, "member">, id: number, by: string | null) {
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

export async function deleteRecord(entity: Entity, id: string): Promise<ActionResult> {
  return run(async () => {
    if (entity === "member") {
      await mutate(
        async (tx, v) => {
          const [before] = await tx.select().from(schema.members).where(eq(schema.members.email, id));
          assert(before && !before.deletedAt, "Member not found");
          const [after] = await tx
            .update(schema.members)
            .set({ deletedAt: now(), deletedBy: v.email, updatedAt: now() })
            .where(eq(schema.members.email, id))
            .returning();
          await audit(tx, v, "delete", "member", id, before, after);
        },
        { admin: true },
      );
      return "Member removed";
    }
    assert(entity in tables, "Unknown record type");
    const numId = Number(id);
    await mutate(async (tx, v) => {
      if (entity === "reading") {
        const [r] = await tx.select().from(schema.meterReadings).where(eq(schema.meterReadings.id, numId));
        assert(r, "Record not found");
        assert(!(await isFinal(tx, r.month)), `The ${monthLabel(r.month)} bill is finalized. Reopen it first.`);
      }
      const { before, after } = await setDeleted(tx, entity, numId, v.email);
      assert(!before.deletedAt, "Already deleted");
      await audit(tx, v, "delete", entity, numId, before, after);
      // A salary payment and its Watchman salary expense go to the trash together.
      for (const linked of await linkedRows(tx, entity, numId)) {
        const r = await setDeleted(tx, linked.entity, linked.id, v.email);
        if (!r.before.deletedAt) await audit(tx, v, "delete", linked.entity, linked.id, r.before, r.after);
      }
      await assertAdvanceBalance(tx, entity, numId);
    });
    return "Moved to Trash. You can restore it from Trash & history.";
  });
}

/** Deleting an advance / restoring a deduction must not leave a negative advance balance. */
async function assertAdvanceBalance(tx: Tx, entity: Entity, id: number) {
  if (entity !== "salary_entry") return;
  const [s] = await tx.select().from(schema.salaryEntries).where(eq(schema.salaryEntries.id, id));
  if (s && (await outstandingAdvancePaise(tx, s.staffId)) < 0) {
    throw new UserError("That would make the advance balance negative. Delete the matching deduction first.");
  }
}

async function linkedRows(tx: Tx, entity: Entity, id: number): Promise<{ entity: "expense" | "salary_entry"; id: number }[]> {
  if (entity === "salary_entry") {
    const [s] = await tx.select().from(schema.salaryEntries).where(eq(schema.salaryEntries.id, id));
    return s?.expenseId ? [{ entity: "expense", id: s.expenseId }] : [];
  }
  if (entity === "expense") {
    const rows = await tx.select().from(schema.salaryEntries).where(eq(schema.salaryEntries.expenseId, id));
    return rows.map((r) => ({ entity: "salary_entry" as const, id: r.id }));
  }
  return [];
}

export async function restoreRecord(entity: Entity, id: string): Promise<ActionResult> {
  return run(async () => {
    if (entity === "member") {
      await mutate(
        async (tx, v) => {
          const [before] = await tx.select().from(schema.members).where(eq(schema.members.email, id));
          assert(before?.deletedAt, "Nothing to restore");
          const [after] = await tx
            .update(schema.members)
            .set({ deletedAt: null, deletedBy: null, updatedAt: now() })
            .where(eq(schema.members.email, id))
            .returning();
          await audit(tx, v, "restore", "member", id, before, after);
        },
        { admin: true },
      );
      return "Member restored";
    }
    assert(entity in tables, "Unknown record type");
    const numId = Number(id);
    await mutate(async (tx, v) => {
      if (entity === "reading") {
        const [r] = await tx.select().from(schema.meterReadings).where(eq(schema.meterReadings.id, numId));
        assert(r, "Record not found");
        assert(!(await isFinal(tx, r.month)), `The ${monthLabel(r.month)} bill is finalized. Reopen it first.`);
        const [clash] = await tx
          .select()
          .from(schema.meterReadings)
          .where(and(eq(schema.meterReadings.month, r.month), eq(schema.meterReadings.flatId, r.flatId), isNull(schema.meterReadings.deletedAt)));
        assert(!clash, `Flat ${r.flatId} already has a ${monthLabel(r.month)} reading. Edit that one instead.`);
      }
      const { before, after } = await setDeleted(tx, entity, numId, null);
      assert(before.deletedAt, "Nothing to restore");
      await audit(tx, v, "restore", entity, numId, before, after);
      for (const linked of await linkedRows(tx, entity, numId)) {
        const r = await setDeleted(tx, linked.entity, linked.id, null);
        if (r.before.deletedAt) await audit(tx, v, "restore", linked.entity, linked.id, r.before, r.after);
      }
      await assertAdvanceBalance(tx, entity, numId);
    });
    return "Restored";
  });
}

/* --------------------------------------------------------- meter readings */

export async function saveReadings(
  month: string,
  rows: { flatId: string; from: string; to: string; override: string }[],
): Promise<ActionResult> {
  return run(async () => {
    assert(isMonth(month), "Pick a month");
    const parsed = rows.map((r) => {
      assert((FLAT_IDS as readonly string[]).includes(r.flatId), "Unknown flat");
      const from = r.from.trim(), to = r.to.trim(), ov = r.override.trim();
      if (from === "" && to === "") return null;
      assert(/^\d+$/.test(from) && /^\d+$/.test(to), `Flat ${r.flatId}: enter whole-number readings for both From and To`);
      const f = Number(from), t = Number(to);
      assert(t >= f, `Flat ${r.flatId}: "To" (${t}) can't be less than "From" (${f})`);
      return { flatId: r.flatId, from: f, to: t, override: ov === "" ? null : normaliseAmount(ov, { allowZero: true }) };
    });
    let changed = 0;
    await mutate(async (tx, v) => {
      assert(!(await isFinal(tx, month)), `The ${monthLabel(month)} bill is finalized. Reopen it to change readings.`);
      const [bill] = await tx.select().from(schema.bills).where(eq(schema.bills.month, month));
      if (!bill) {
        const [b] = await tx.insert(schema.bills).values({ month, status: "draft" }).returning();
        await audit(tx, v, "create", "bill", month, null, b);
      }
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
            (existing.prevPendingOverride === null ? null : toPaise(existing.prevPendingOverride)) ===
              (r.override === null ? null : toPaise(r.override));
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
    });
    return changed ? `Saved ${changed} reading${changed === 1 ? "" : "s"}` : "No changes";
  });
}

/* ------------------------------------------------------------------ bills */

export async function finalizeBill(month: string): Promise<ActionResult> {
  return run(async () => {
    assert(isMonth(month), "Pick a month");
    await requireEditor();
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
      const values = { status: "final" as const, snapshot, finalizedAt: now(), finalizedBy: v.email, updatedAt: now(), deletedAt: null, deletedBy: null };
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
    return `${monthLabel(month)} bill reopened. Numbers will follow expenses and readings again.`;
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

const frozenNote = (month: string) =>
  ` Note: the ${monthLabel(month)} bill is finalized, so its numbers won't change unless you reopen it.`;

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
      // Keep a linked salary entry in step with its expense.
      const linked = await tx
        .select()
        .from(schema.salaryEntries)
        .where(and(eq(schema.salaryEntries.expenseId, id), isNull(schema.salaryEntries.deletedAt)));
      for (const s of linked) {
        const [sa] = await tx
          .update(schema.salaryEntries)
          .set({ amount: values.amount, month: values.month, paidOn: values.date, updatedAt: now() })
          .where(eq(schema.salaryEntries.id, s.id))
          .returning();
        await audit(tx, v, "update", "salary_entry", s.id, s, sa);
      }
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

/* ------------------------------------------------------------------ staff */

export async function updateStaff(
  id: number,
  input: { name: string; role: string; monthlySalary: string; phone?: string },
): Promise<ActionResult> {
  return run(async () => {
    const name = clean(input.name);
    assert(name, "Enter a name");
    const monthlySalary = normaliseAmount(input.monthlySalary, { allowZero: true });
    await mutate(async (tx, v) => {
      const [before] = await tx.select().from(schema.staff).where(eq(schema.staff.id, id));
      assert(before, "Staff not found");
      const [after] = await tx
        .update(schema.staff)
        .set({ name, role: clean(input.role) ?? "Watchman", monthlySalary, phone: clean(input.phone), updatedAt: now() })
        .where(eq(schema.staff.id, id))
        .returning();
      await audit(tx, v, "update", "staff", id, before, after);
    });
    return "Saved";
  });
}

async function outstandingAdvancePaise(tx: Tx, staffId: number) {
  const rows = await tx
    .select()
    .from(schema.salaryEntries)
    .where(and(eq(schema.salaryEntries.staffId, staffId), isNull(schema.salaryEntries.deletedAt)));
  return rows.reduce((s, r) => s + (r.type === "advance" ? toPaise(r.amount) : r.type === "deduction" ? -toPaise(r.amount) : 0), 0);
}

export async function addSalaryEntry(input: {
  staffId: number;
  month: string;
  type: string;
  amount: string;
  paidOn: string;
  note?: string;
  /** With type "salary": also recover this much of the outstanding advance. */
  deductAdvance?: string;
}): Promise<ActionResult> {
  return run(async () => {
    assert((SALARY_TYPES as readonly string[]).includes(input.type), "Unknown entry type");
    assert(isMonth(input.month), "Pick a month");
    assert(DATE_RE.test(input.paidOn), "Enter the date");
    const type = input.type as (typeof SALARY_TYPES)[number];
    const amount = normaliseAmount(input.amount);
    const deduct = input.deductAdvance && toPaise(input.deductAdvance) > 0 ? normaliseAmount(input.deductAdvance) : null;
    await mutate(async (tx, v) => {
      const [person] = await tx.select().from(schema.staff).where(eq(schema.staff.id, input.staffId));
      assert(person && !person.deletedAt, "Staff not found");
      const outstanding = await outstandingAdvancePaise(tx, person.id);
      if (type === "salary") {
        const [dup] = await tx
          .select()
          .from(schema.salaryEntries)
          .where(
            and(
              eq(schema.salaryEntries.staffId, person.id),
              eq(schema.salaryEntries.month, input.month),
              eq(schema.salaryEntries.type, "salary"),
              isNull(schema.salaryEntries.deletedAt),
            ),
          );
        assert(!dup, `${monthLabel(input.month)} salary is already recorded for ${person.name}`);
      }
      const deductPaise = type === "deduction" ? toPaise(amount) : deduct ? toPaise(deduct) : 0;
      assert(deductPaise <= outstanding, `Only ${formatPaise(outstanding)} advance is outstanding`);

      let expenseId: number | null = null;
      if (type === "salary" || type === "bonus") {
        const [exp] = await tx
          .insert(schema.expenses)
          .values({
            month: input.month,
            date: input.paidOn,
            category: "Watchman salary",
            amount,
            details: `${type === "salary" ? "Salary" : "Bonus"} – ${person.name}${clean(input.note) ? ` (${clean(input.note)})` : ""}`,
            paidBy: null,
            mode: null,
          })
          .returning();
        await audit(tx, v, "create", "expense", exp.id, null, exp);
        expenseId = exp.id;
      }
      const [entry] = await tx
        .insert(schema.salaryEntries)
        .values({ staffId: person.id, month: input.month, type, amount, paidOn: input.paidOn, note: clean(input.note), expenseId })
        .returning();
      await audit(tx, v, "create", "salary_entry", entry.id, null, entry);
      if (type === "salary" && deduct) {
        const [d] = await tx
          .insert(schema.salaryEntries)
          .values({ staffId: person.id, month: input.month, type: "deduction", amount: deduct, paidOn: input.paidOn, note: "Advance recovered from salary" })
          .returning();
        await audit(tx, v, "create", "salary_entry", d.id, null, d);
      }
    });
    if (type === "salary") {
      const handOver = toPaise(amount) - (deduct ? toPaise(deduct) : 0);
      return `Salary recorded and added to ${monthLabel(input.month)} expenses. Hand over ${formatPaise(handOver)}.`;
    }
    return "Saved";
  });
}

/* --------------------------------------------------------------- settings */

async function putSetting(tx: Tx, v: Parameters<typeof audit>[1], key: string, value: string) {
  const [before] = await tx.select().from(schema.settings).where(eq(schema.settings.key, key));
  if (before && before.value === value && !before.deletedAt) return;
  const [after] = await tx
    .insert(schema.settings)
    .values({ key, value })
    .onConflictDoUpdate({ target: schema.settings.key, set: { value, updatedAt: now(), deletedAt: null, deletedBy: null } })
    .returning();
  await audit(tx, v, before ? "update" : "create", "setting", key, before ?? null, after);
}

export async function saveSettings(input: { societyName: string; upiNumber: string; openingBalance: string }): Promise<ActionResult> {
  return run(async () => {
    const societyName = clean(input.societyName);
    assert(societyName, "Enter the society name");
    const upi = (clean(input.upiNumber) ?? "").replace(/[\s-]/g, "");
    assert(/^\d{10}$/.test(upi), "UPI / PhonePe number should be 10 digits");
    const openingBalance = normaliseAmount(input.openingBalance || "0", { allowZero: true });
    await mutate(
      async (tx, v) => {
        await putSetting(tx, v, "society_name", societyName);
        await putSetting(tx, v, "upi_number", upi);
        await putSetting(tx, v, "opening_balance", openingBalance);
      },
      { admin: true },
    );
    return "Settings saved";
  });
}

export async function rotateResidentToken(): Promise<ActionResult> {
  return run(async () => {
    const token = randomBytes(18).toString("base64url");
    await mutate((tx, v) => putSetting(tx, v, "resident_token", token), { admin: true });
    return "New resident link created. The old link no longer works.";
  });
}

export async function saveMember(input: { email: string; name?: string; role: string }): Promise<ActionResult> {
  return run(async () => {
    const email = (clean(input.email) ?? "").toLowerCase();
    assert(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email), "Enter a valid email");
    assert(input.role === "admin" || input.role === "editor", "Pick a role");
    const role = input.role as "admin" | "editor";
    await mutate(
      async (tx, v) => {
        const [before] = await tx.select().from(schema.members).where(eq(schema.members.email, email));
        const [after] = await tx
          .insert(schema.members)
          .values({ email, name: clean(input.name), role })
          .onConflictDoUpdate({
            target: schema.members.email,
            set: { name: sql`coalesce(excluded.name, ${schema.members.name})`, role, updatedAt: now(), deletedAt: null, deletedBy: null },
          })
          .returning();
        await audit(tx, v, before ? (before.deletedAt ? "restore" : "update") : "create", "member", email, before ?? null, after);
      },
      { admin: true },
    );
    return `${email} can now sign in as ${role}`;
  });
}
