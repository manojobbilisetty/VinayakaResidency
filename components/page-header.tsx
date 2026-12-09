import { ChevronLeft, Settings } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { MonthSwitcher } from "./nav";

/** Sticky top bar: society + title, month switcher, and the gear (More) or a back link. */
export function PageHeader({ title, society, month, back }: { title: string; society: string; month?: string; back?: string }) {
  return (
    <header className="sticky top-0 z-30 border-b border-zinc-200/60 bg-background/85 backdrop-blur-xl">
      <div className="mx-auto flex max-w-lg items-center gap-2 px-4 py-2">
        {back && (
          <Link href={back} className="-ml-2 flex size-10 items-center justify-center rounded-full text-zinc-700 active:bg-zinc-200" aria-label="Back">
            <ChevronLeft size={22} />
          </Link>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-amber-600">{society}</p>
          <h1 className="truncate text-xl font-bold leading-tight tracking-tight">{title}</h1>
        </div>
        {month && (
          <Suspense>
            <MonthSwitcher month={month} />
          </Suspense>
        )}
        {!back && (
          <Link href={month ? `/more?m=${month}` : "/more"} className="flex size-10 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-600 active:scale-90" aria-label="Settings and more">
            <Settings size={18} />
          </Link>
        )}
      </div>
    </header>
  );
}
