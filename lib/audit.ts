import "server-only";
import { getDb, schema, type Tx } from "@/db";
import { requireViewer, type Viewer } from "./session";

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
    userEmail: viewer.user,
    action,
    entity,
    entityId: String(entityId),
    before: before ?? null,
    after: after ?? null,
  });
}

/** Check the session, then do the work and its audit rows in one transaction. */
export async function mutate<T>(fn: (tx: Tx, viewer: Viewer) => Promise<T>): Promise<T> {
  const viewer = await requireViewer();
  return getDb().transaction((tx) => fn(tx, viewer));
}
