"use client";

import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import type { ActionResult } from "@/app/actions";

export const btn = {
  primary:
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 font-semibold text-stone-900 shadow-sm active:bg-amber-600 disabled:opacity-50",
  secondary:
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white px-4 font-medium text-stone-800 active:bg-stone-100 disabled:opacity-50",
  danger:
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-red-200 bg-white px-4 font-medium text-red-700 active:bg-red-50 disabled:opacity-50",
  ghost: "inline-flex min-h-11 items-center justify-center gap-1 rounded-xl px-3 text-stone-600 active:bg-stone-100",
};

export const input =
  "w-full min-h-11 rounded-xl border border-stone-300 bg-white px-3 text-stone-900 placeholder:text-stone-400 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-200";

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl border border-stone-200 bg-white p-4 shadow-sm ${className}`}>{children}</div>;
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-stone-700">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-stone-500">{hint}</span>}
    </label>
  );
}

export function Chips<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly T[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          key={o}
          type="button"
          onClick={() => onChange(o)}
          className={`min-h-10 rounded-full border px-3 text-sm font-medium ${
            value === o ? "border-amber-500 bg-amber-100 text-stone-900" : "border-stone-300 bg-white text-stone-600"
          }`}
        >
          {o}
        </button>
      ))}
    </div>
  );
}

/** Bottom sheet on phones, centred dialog on wider screens. */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-stone-900/40 sm:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        className="sheet-up max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white pb-[max(1rem,env(safe-area-inset-bottom))] sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-stone-100 bg-white/95 px-4 py-3 backdrop-blur">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button type="button" onClick={onClose} className={btn.ghost} aria-label="Close">
            ✕
          </button>
        </div>
        <div className="space-y-4 p-4">{children}</div>
      </div>
    </div>
  );
}

/** Run a server action with pending state and a result message. */
export function useAction() {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<ActionResult | null>(null);
  const run = (fn: () => Promise<ActionResult>, onOk?: () => void) =>
    start(async () => {
      const r = await fn();
      setResult(r);
      if (r.ok) onOk?.();
    });
  return { pending, result, run, clear: () => setResult(null) };
}

export function ResultNote({ result }: { result: ActionResult | null }) {
  if (!result) return null;
  return result.ok ? (
    result.message ? (
      <p className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800" role="status">
        {result.message}
      </p>
    ) : null
  ) : (
    <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">
      {result.error}
    </p>
  );
}

/** Copy text for WhatsApp; falls back to a selectable textarea. */
export function CopyButton({ text, label, className = btn.secondary }: { text: string; label: string; className?: string }) {
  const [state, setState] = useState<"idle" | "copied" | "manual">("idle");
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (state === "manual") ref.current?.select();
    if (state === "copied") {
      const t = setTimeout(() => setState("idle"), 2000);
      return () => clearTimeout(t);
    }
  }, [state]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
    } catch {
      setState("manual");
    }
  };
  return (
    <div className="contents">
      <button type="button" onClick={copy} className={className}>
        {state === "copied" ? "✓ Copied" : label}
      </button>
      {state === "manual" && (
        <div className="col-span-full w-full space-y-2">
          <p className="text-sm text-stone-600">Copy didn&apos;t work here. Select the text below and copy it:</p>
          <textarea ref={ref} readOnly value={text} rows={10} className={`${input} py-2 font-mono text-sm`} onFocus={(e) => e.target.select()} />
          <button type="button" className={btn.ghost} onClick={() => setState("idle")}>
            Hide
          </button>
        </div>
      )}
    </div>
  );
}

export function Progress({ value, max }: { value: number; max: number }) {
  const pct = max > 0 ? Math.round((value / max) * 100) : 0;
  return (
    <div className="h-2.5 w-full overflow-hidden rounded-full bg-stone-200" role="progressbar" aria-valuenow={value} aria-valuemax={max}>
      <div className="h-full rounded-full bg-amber-500 transition-all" style={{ width: `${pct}%` }} />
    </div>
  );
}
