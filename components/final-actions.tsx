"use client";

import { reopenBill } from "@/app/actions";
import { monthLabel } from "@/lib/months";
import { BillShare } from "./bill-share";
import { btn, Card, ResultNote, useAction } from "./ui";

export function FinalActions({ month, society, billText }: { month: string; society: string; billText: string }) {
  const a = useAction();
  return (
    <Card className="space-y-3">
      <h2 className="font-semibold">Share</h2>
      <BillShare month={month} society={society} billText={billText} />
      <button
        type="button"
        className={`${btn.danger} w-full`}
        disabled={a.pending}
        onClick={() => confirm(`Reopen the ${monthLabel(month)} bill to edit it? This is recorded in the history.`) && a.run(() => reopenBill(month))}
      >
        🔓 Reopen to edit
      </button>
      <ResultNote result={a.result} />
    </Card>
  );
}
