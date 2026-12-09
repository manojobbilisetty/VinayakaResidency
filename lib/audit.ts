import "server-only";
import { getDb, schema, type Tx } from "@/db";
import { requireAdmin, requireEditor, type Viewer } from "./session";

export type AuditAction = "create" | "update" | "delete" | "restore" | "finalize" | "reopen";

/** Write one audit row. Always call inside the same transaction as the change. */
export async function audit(
  tx: Tx,
  viewer: Viewer,
  action: AuditAction,
  entity: string,
  entityId: string | number,
  before: unknown,
  after: unknown,
) {
  await tx.insert(schema.auditLog).values({
    userEmail: viewer.email,
    action,
    entity,
    entityId: String(entityId),
    before: before ?? null,
    after: after ?? null,
  });
}

/**
 * Run a change: check the role first, then do the work and its audit rows
 * in one transaction (all or nothing).
 */
export async function mutate<T>(
  fn: (tx: Tx, viewer: Viewer) => Promise<T>,
  opts: { admin?: boolean } = {},
): Promise<T> {
  const viewer = opts.admin ? await requireAdmin() : await requireEditor();
  return getDb().transaction((tx) => fn(tx, viewer));
}
