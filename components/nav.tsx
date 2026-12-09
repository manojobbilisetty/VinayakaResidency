"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { addMonths, monthLabel } from "@/lib/months";

const TABS = [
  { href: "/", label: "Collect", icon: "🏢" },
  { href: "/bill", label: "Bill", icon: "🧾" },
  { href: "/expenses", label: "Spend", icon: "💸" },
  { href: "/staff", label: "Staff", icon: "🧑‍✈️" },
  { href: "/year", label: "Year", icon: "📅" },
  { href: "/more", label: "More", icon: "⋯" },
];

/** Bottom tab bar. Carries the chosen month (?m=) between tabs. */
export function BottomNav() {
  const path = usePathname();
  const m = useSearchParams().get("m");
  const q = m ? `?m=${m}` : "";
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-stone-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
      <ul className="mx-auto grid max-w-lg grid-cols-6">
        {TABS.map((t) => {
          const active = t.href === "/" ? path === "/" : path.startsWith(t.href) || (t.href === "/more" && (path.startsWith("/trash") || path.startsWith("/settings")));
          return (
            <li key={t.href}>
              <Link
                href={`${t.href}${q}`}
                className={`flex min-h-14 flex-col items-center justify-center text-[11px] font-medium ${active ? "text-amber-700" : "text-stone-500"}`}
                aria-current={active ? "page" : undefined}
              >
                <span className="text-lg leading-none" aria-hidden>
                  {t.icon}
                </span>
                {t.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** ‹ Nov 2026 › — always shows the month the page is showing; only moves when tapped. */
export function MonthSwitcher({ month }: { month: string }) {
  const router = useRouter();
  const path = usePathname();
  const go = (delta: number) => router.push(`${path}?m=${addMonths(month, delta)}`, { scroll: false });
  return (
    <div className="flex items-center gap-1">
      <button type="button" onClick={() => go(-1)} className="flex size-11 items-center justify-center rounded-full text-2xl text-stone-600 active:bg-stone-100" aria-label="Previous month">
        ‹
      </button>
      <span className="min-w-24 text-center font-semibold tabular">{monthLabel(month)}</span>
      <button type="button" onClick={() => go(1)} className="flex size-11 items-center justify-center rounded-full text-2xl text-stone-600 active:bg-stone-100" aria-label="Next month">
        ›
      </button>
    </div>
  );
}
