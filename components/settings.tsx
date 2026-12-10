"use client";

import { useState } from "react";
import { rotateResidentToken, saveSettings, setPublicLink } from "@/app/actions";
import { btn, Card, CopyButton, Field, input, ResultNote, useAction } from "./ui";

export function SettingsForm({ societyName, upiNumber, upiId, openingBalance }: { societyName: string; upiNumber: string; upiId: string; openingBalance: string }) {
  const [v, setV] = useState({ societyName, upiNumber, upiId, openingBalance: openingBalance.replace(/\.00$/, "") });
  const a = useAction();
  return (
    <Card>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          a.run(() => saveSettings(v));
        }}
      >
        <h2 className="font-semibold">Society</h2>
        <Field label="Society name">
          <input className={input} value={v.societyName} onChange={(e) => setV({ ...v, societyName: e.target.value })} required />
        </Field>
        <Field label="UPI / PhonePe number" hint="Shown in WhatsApp messages">
          <input className={`${input} tabular`} inputMode="tel" value={v.upiNumber} onChange={(e) => setV({ ...v, upiNumber: e.target.value })} required />
        </Field>
        <Field label="UPI ID (optional)" hint="Like 9848012345@ybl. Adds a “Pay via UPI” button with the amount filled in on the resident page.">
          <input className={input} autoCapitalize="none" autoCorrect="off" value={v.upiId} onChange={(e) => setV({ ...v, upiId: e.target.value })} placeholder="name@bank" />
        </Field>
        <Field label="Opening balance ₹" hint="Cash in hand before the first month in this app">
          <input className={`${input} tabular`} inputMode="decimal" value={v.openingBalance} onChange={(e) => setV({ ...v, openingBalance: e.target.value })} />
        </Field>
        <button className={`${btn.primary} w-full`} disabled={a.pending}>
          Save settings
        </button>
        <ResultNote result={a.result} />
      </form>
    </Card>
  );
}

export function ResidentLink({ url, shortUrl, publicOn }: { url: string | null; shortUrl: string | null; publicOn: boolean }) {
  const a = useAction();
  const p = useAction();
  return (
    <Card className="space-y-3">
      <h2 className="font-semibold">Resident link (read-only)</h2>
      <p className="text-sm text-zinc-600">Share in the WhatsApp group. Shows amounts and paid status only: no names or phone numbers.</p>

      <div className="space-y-2 rounded-xl border border-zinc-200 p-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">Short link</h3>
          <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${publicOn ? "bg-emerald-50 text-emerald-700" : "bg-zinc-100 text-zinc-600"}`}>{publicOn ? "On" : "Off"}</span>
        </div>
        {shortUrl && <p className="break-all rounded-xl bg-zinc-50 px-3 py-2 font-mono text-sm">{shortUrl}</p>}
        <p className="text-xs text-zinc-500">Easy to type, but anyone who knows it can open it. Turn it off any time.</p>
        <div className="grid grid-cols-2 gap-2">
          {publicOn && shortUrl && <CopyButton label="Copy short link" text={shortUrl} />}
          <button
            type="button"
            className={publicOn ? btn.secondary : `${btn.primary} col-span-2`}
            disabled={p.pending}
            onClick={() => p.run(() => setPublicLink(!publicOn))}
          >
            {publicOn ? "Turn off" : "Turn on short link"}
          </button>
        </div>
        <ResultNote result={p.result} />
      </div>

      <div className="space-y-2 rounded-xl border border-zinc-200 p-3">
        <h3 className="text-sm font-semibold">Private link</h3>
        {url ? (
          <p className="break-all rounded-xl bg-zinc-50 px-3 py-2 font-mono text-xs">{url}</p>
        ) : (
          <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">No link yet. Set RESIDENT_TOKEN or create one below.</p>
        )}
        <p className="text-xs text-zinc-500">Hard to guess. If it gets shared too widely, make a new one.</p>
        <div className="grid grid-cols-2 gap-2">
          {url && <CopyButton label="Copy link" text={url} />}
          <button
            type="button"
            className={url ? btn.danger : `${btn.primary} col-span-2`}
            disabled={a.pending}
            onClick={() => (!url || confirm("Create a new link? The old link will stop working for everyone.")) && a.run(() => rotateResidentToken())}
          >
            {url ? "New link" : "Create link"}
          </button>
        </div>
        <ResultNote result={a.result} />
      </div>
    </Card>
  );
}
