"use client";

import { animate, AnimatePresence, motion, useDragControls, useMotionValue, useMotionValueEvent, useReducedMotion, useSpring, useTransform } from "motion/react";
import { Check, Copy, X } from "lucide-react";
import { useEffect, useId, useRef, useState, useSyncExternalStore, useTransition, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { ActionResult } from "@/app/actions";

export const spring = { type: "spring", stiffness: 420, damping: 34, mass: 0.8 } as const;

export const btn = {
  primary:
    "inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-zinc-900 px-5 font-semibold text-white shadow-sm transition active:scale-[0.97] disabled:opacity-40 disabled:active:scale-100",
  accent:
    "inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-amber-400 px-5 font-semibold text-zinc-900 shadow-sm transition active:scale-[0.97] disabled:opacity-40 disabled:active:scale-100",
  secondary:
    "inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-zinc-200 bg-white px-4 font-medium text-zinc-800 transition active:scale-[0.97] active:bg-zinc-50 disabled:opacity-40 disabled:active:scale-100",
  whatsapp:
    "inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 font-semibold text-white shadow-sm transition active:scale-[0.97] disabled:opacity-40",
  danger:
    "inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-rose-200 bg-white px-4 font-medium text-rose-700 transition active:scale-[0.97] active:bg-rose-50 disabled:opacity-40",
  ghost: "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-3 text-zinc-600 transition active:bg-zinc-100",
};

export const input =
  "w-full min-h-12 rounded-xl border border-zinc-200 bg-white px-3 text-zinc-900 placeholder:text-zinc-400 transition focus:border-amber-400 focus:outline-none focus:ring-4 focus:ring-amber-100";

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl border border-zinc-200/80 bg-white p-4 ${className}`}>{children}</div>;
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[13px] font-medium text-zinc-600">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-zinc-500">{hint}</span>}
    </label>
  );
}

/** Segmented choice with a sliding highlight. */
export function Chips<T extends string>({ options, value, onChange }: { options: readonly T[]; value: T; onChange: (v: T) => void }) {
  const id = useId();
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          key={o}
          type="button"
          onClick={() => onChange(o)}
          className={`relative min-h-10 rounded-full border px-3.5 text-sm font-medium transition ${value === o ? "border-zinc-900 text-white" : "border-zinc-200 bg-white text-zinc-600"}`}
        >
          {value === o && <motion.span layoutId={`chip-${id}`} transition={spring} className="absolute inset-0 rounded-full bg-zinc-900" />}
          <span className="relative">{o}</span>
        </button>
      ))}
    </div>
  );
}

/** Two- or three-way toggle with a sliding thumb. */
export function Segmented<T extends string>({ options, value, onChange }: { options: { value: T; label: ReactNode; title?: string }[]; value: T; onChange: (v: T) => void }) {
  const id = useId();
  return (
    <div className="inline-flex rounded-full bg-zinc-200/70 p-1">
      {options.map((o) => (
        <button key={o.value} type="button" aria-label={o.title} aria-pressed={value === o.value} onClick={() => onChange(o.value)} className={`relative flex min-h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium ${value === o.value ? "text-zinc-900" : "text-zinc-500"}`}>
          {value === o.value && <motion.span layoutId={`seg-${id}`} transition={spring} className="absolute inset-0 rounded-full bg-white shadow-sm" />}
          <span className="relative flex items-center gap-1.5">{o.label}</span>
        </button>
      ))}
    </div>
  );
}

const noop = () => () => {};

/** Bottom sheet: springs up, drag the handle (or swipe down) to close. */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode }) {
  const drag = useDragControls();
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
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  if (!mounted) return null;
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
          <motion.div className="absolute inset-0 bg-zinc-950/50 backdrop-blur-[2px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.div
            role="dialog"
            aria-modal="true"
            className="relative flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-[28px] bg-zinc-50 shadow-2xl sm:rounded-[28px]"
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={spring}
            drag="y"
            dragControls={drag}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={(_, info) => (info.offset.y > 120 || info.velocity.y > 600) && onClose()}
          >
            <div className="shrink-0 touch-none bg-white" onPointerDown={(e) => drag.start(e)}>
              <div className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-zinc-300" />
              <div className="flex items-center justify-between px-4 pb-3 pt-2">
                <div className="min-w-0 text-lg font-semibold">{title}</div>
                <button type="button" onClick={onClose} className="flex size-10 items-center justify-center rounded-full bg-zinc-100 text-zinc-600 active:scale-90" aria-label="Close">
                  <X size={18} />
                </button>
              </div>
            </div>
            <div className="space-y-4 overflow-y-auto border-t border-zinc-200/70 p-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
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
  return (
    <AnimatePresence initial={false}>
      {result && (result.ok ? result.message : true) && (
        <motion.p
          key={result.ok ? result.message : result.error}
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          className={`rounded-xl px-3 py-2 text-sm ${result.ok ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-800"}`}
          role={result.ok ? "status" : "alert"}
        >
          {result.ok ? result.message : result.error}
        </motion.p>
      )}
    </AnimatePresence>
  );
}

/** A number that springs to its new value. Formatting is up to the caller. */
export function AnimatedNumber({ value, format, className }: { value: number; format: (n: number) => string; className?: string }) {
  const reduce = useReducedMotion();
  const mv = useSpring(value, { stiffness: 140, damping: 22, mass: 0.6 });
  const [text, setText] = useState(() => format(value));
  useEffect(() => {
    // jump() also fires "change", which updates the text below.
    if (reduce) mv.jump(value);
    else mv.set(value);
  }, [value, reduce, mv]);
  useMotionValueEvent(mv, "change", (v) => setText(format(v)));
  return <span className={`tabular ${className ?? ""}`}>{text}</span>;
}

/** Copy text for WhatsApp; falls back to a selectable textarea. */
export function CopyButton({ text, label, className = btn.secondary, icon = true }: { text: string; label: ReactNode; className?: string; icon?: boolean }) {
  const [state, setState] = useState<"idle" | "copied" | "manual">("idle");
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (state === "manual") ref.current?.select();
    if (state === "copied") {
      const t = setTimeout(() => setState("idle"), 1800);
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
        {icon && (state === "copied" ? <Check size={18} /> : <Copy size={18} />)}
        {state === "copied" ? "Copied" : label}
      </button>
      {state === "manual" && (
        <div className="col-span-full w-full space-y-2">
          <p className="text-sm text-zinc-600">Copy didn&apos;t work here. Select the text below and copy it:</p>
          <textarea ref={ref} readOnly value={text} rows={10} className={`${input} py-2 font-mono text-sm`} onFocus={(e) => e.target.select()} />
          <button type="button" className={btn.ghost} onClick={() => setState("idle")}>
            Hide
          </button>
        </div>
      )}
    </div>
  );
}

export function Progress({ value, max, className = "bg-amber-400" }: { value: number; max: number; className?: string }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-200" role="progressbar" aria-valuenow={value} aria-valuemax={max}>
      <motion.div className={`h-full rounded-full ${className}`} initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ type: "spring", stiffness: 120, damping: 20 }} />
    </div>
  );
}

/** Drag the thumb to the end to confirm. Keyboard/screen readers: press Enter on the thumb twice. */
export function SlideToConfirm({ label, onConfirm, disabled, icon }: { label: string; onConfirm: () => void; disabled?: boolean; icon?: ReactNode }) {
  const track = useRef<HTMLDivElement>(null);
  const x = useMotionValue(0);
  const [armed, setArmed] = useState(false);
  const max = () => (track.current ? track.current.offsetWidth - 56 : 200);
  const fill = useTransform(x, (v) => v + 56);
  const textOpacity = useTransform(x, [0, 120], [1, 0]);
  const reset = () => animate(x, 0, spring);
  return (
    <div ref={track} className={`relative h-14 overflow-hidden rounded-2xl bg-zinc-100 ${disabled ? "opacity-40" : ""}`}>
      <motion.div className="absolute inset-y-0 left-0 rounded-2xl bg-emerald-500" style={{ width: fill }} />
      <motion.span style={{ opacity: textOpacity }} className="pointer-events-none absolute inset-0 flex items-center justify-center pl-12 text-sm font-semibold text-zinc-600">
        {armed ? "Press Enter again to finalize" : label}
      </motion.span>
      <motion.button
        type="button"
        disabled={disabled}
        aria-label={label}
        drag={disabled ? false : "x"}
        dragConstraints={track}
        dragElastic={0}
        dragMomentum={false}
        style={{ x }}
        onDragEnd={() => {
          if (x.get() >= max() - 8) {
            animate(x, max(), spring);
            onConfirm();
            setTimeout(reset, 900);
          } else reset();
        }}
        onKeyDown={(e) => {
          if (e.key !== "Enter" && e.key !== " ") return;
          e.preventDefault();
          if (armed) {
            setArmed(false);
            onConfirm();
          } else setArmed(true);
        }}
        onBlur={() => setArmed(false)}
        className="absolute left-0 top-0 z-10 flex size-14 cursor-grab touch-none items-center justify-center rounded-2xl bg-zinc-900 text-white shadow-md active:cursor-grabbing"
      >
        {icon}
      </motion.button>
    </div>
  );
}
