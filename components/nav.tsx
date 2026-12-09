"use client";

import { CalendarDays, ChevronLeft, ChevronRight, Building2, Receipt, Wallet } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { addMonths, monthLabel } from "@/lib/months";
import { spring } from "./ui";

const TABS = [
  { href: "/bill", label: "Bill", Icon: Receipt },
  { href: "/", label: "Collect", Icon: Building2 },
  { href: "/expenses", label: "Spend", Icon: Wallet },
  { href: "/year", label: "Year", Icon: CalendarDays },
];

/** Bottom tab bar with a sliding pill. Carries the chosen month (?m=) between tabs. */
export function BottomNav() {
  const path = usePathname();
  const m = useSearchParams().get("m");
  const q = m ? `?m=${m}` : "";
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <ul className="mx-auto grid max-w-md grid-cols-4 rounded-[22px] border border-zinc-200/80 bg-white/90 p-1.5 shadow-[0_8px_30px_rgba(24,24,27,0.12)] backdrop-blur-xl">
        {TABS.map(({ href, label, Icon }) => {
          const active = href === "/" ? path === "/" : path.startsWith(href);
          return (
            <li key={href}>
              <Link
                href={`${href}${q}`}
                className={`relative flex min-h-13 flex-col items-center justify-center gap-0.5 rounded-2xl text-[11px] font-semibold transition-colors active:scale-95 ${active ? "text-white" : "text-zinc-500"}`}
                aria-current={active ? "page" : undefined}
              >
                {active && <motion.span layoutId="tab-pill" transition={spring} className="absolute inset-0 rounded-2xl bg-zinc-900" />}
                <Icon size={20} strokeWidth={active ? 2.4 : 2} className="relative" aria-hidden />
                <span className="relative">{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** ‹ Nov 2026 › — shows the month on screen; moves only when tapped. */
export function MonthSwitcher({ month }: { month: string }) {
  const router = useRouter();
  const path = usePathname();
  const go = (delta: number) => router.push(`${path}?m=${addMonths(month, delta)}`, { scroll: false });
  return (
    <div className="flex items-center rounded-full border border-zinc-200 bg-white p-0.5">
      <button type="button" onClick={() => go(-1)} className="flex size-9 items-center justify-center rounded-full text-zinc-600 active:scale-90 active:bg-zinc-100" aria-label="Previous month">
        <ChevronLeft size={18} />
      </button>
      <motion.span key={month} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="min-w-[4.75rem] text-center text-sm font-semibold tabular">
        {monthLabel(month)}
      </motion.span>
      <button type="button" onClick={() => go(1)} className="flex size-9 items-center justify-center rounded-full text-zinc-600 active:scale-90 active:bg-zinc-100" aria-label="Next month">
        <ChevronRight size={18} />
      </button>
    </div>
  );
}
