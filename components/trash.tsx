"use client";

import { restoreRecord } from "@/app/actions";
import { btn, ResultNote, useAction } from "./ui";

type Entity = "payment" | "expense" | "reading" | "salary_entry" | "member";

export function RestoreButton({ entity, id }: { entity: string; id: string }) {
  const a = useAction();
  return (
    <div className="shrink-0 text-right">
      <button type="button" className={`${btn.secondary} min-h-10 px-3 text-sm`} disabled={a.pending} onClick={() => a.run(() => restoreRecord(entity as Entity, id))}>
        {a.pending ? "…" : "Restore"}
      </button>
      {a.result && !a.result.ok && <ResultNote result={a.result} />}
    </div>
  );
}
