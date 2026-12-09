"use client";

import { Eye, Share2 } from "lucide-react";
import { useState } from "react";
import { monthLabel } from "@/lib/months";
import { btn, CopyButton } from "./ui";

/** Share the bill image straight to WhatsApp (phone share sheet), or download it. */
export function BillShare({ month, society, billText, disabled }: { month: string; society: string; billText: string | null; disabled?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const url = `/api/bill-image?m=${month}`;
  const fileName = `${society.replace(/\s+/g, "-").toLowerCase()}-${month}.png`;

  const getFile = async () => {
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) throw new Error(await res.text());
    return new File([await res.blob()], fileName, { type: "image/png" });
  };

  const download = (file: File) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(file);
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  };

  const share = async () => {
    setBusy(true);
    setError(null);
    try {
      const file = await getFile();
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: `${society} – ${monthLabel(month, true)}` });
      } else {
        download(file);
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") setError("Couldn't make the image. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const link = "inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-zinc-600 active:bg-zinc-100";
  return (
    <div className="space-y-1.5">
      <button type="button" className={`${btn.whatsapp} min-h-14 w-full text-[17px]`} disabled={disabled || busy} onClick={share}>
        <Share2 size={20} /> {busy ? "Making image…" : "Share on WhatsApp"}
      </button>
      <div className="flex items-center justify-center gap-1">
        <a href={disabled ? undefined : url} target="_blank" rel="noopener" className={`${link} ${disabled ? "pointer-events-none opacity-50" : ""}`}>
          <Eye size={16} /> Preview image
        </a>
        {billText && (
          <>
            <span className="text-zinc-300">·</span>
            <CopyButton label="Copy as text" text={billText} className={link} />
          </>
        )}
      </div>
      {error && <p className="text-sm text-rose-700">{error}</p>}
    </div>
  );
}
