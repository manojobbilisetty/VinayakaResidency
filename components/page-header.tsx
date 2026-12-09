import { Suspense } from "react";
import { MonthSwitcher } from "./nav";

export function PageHeader({ title, society, month }: { title: string; society: string; month?: string }) {
  return (
    <header className="sticky top-0 z-30 border-b border-stone-200/70 bg-background/95 backdrop-blur">
      <div className="mx-auto flex max-w-lg items-center justify-between px-4 py-1.5">
        <div className="min-w-0">
          <p className="truncate text-xs font-medium uppercase tracking-wide text-amber-700">{society}</p>
          <h1 className="text-lg font-bold leading-tight">{title}</h1>
        </div>
        {month && (
          <Suspense>
            <MonthSwitcher month={month} />
          </Suspense>
        )}
      </div>
    </header>
  );
}
