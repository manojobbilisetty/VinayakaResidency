"use client";

import { useState } from "react";
import { deleteRecord, rotateResidentToken, saveMember, saveSettings } from "@/app/actions";
import { btn, Card, Chips, CopyButton, Field, input, ResultNote, useAction } from "./ui";

export function SettingsForm({ societyName, upiNumber, openingBalance }: { societyName: string; upiNumber: string; openingBalance: string }) {
  const [v, setV] = useState({ societyName, upiNumber, openingBalance: openingBalance.replace(/\.00$/, "") });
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

export function ResidentLink({ url }: { url: string | null }) {
  const a = useAction();
  return (
    <Card className="space-y-3">
      <h2 className="font-semibold">Resident link (read-only)</h2>
      <p className="text-sm text-stone-600">Share in the WhatsApp group. Shows amounts and paid status only: no names or phone numbers.</p>
      {url ? (
        <p className="break-all rounded-xl bg-stone-50 px-3 py-2 font-mono text-xs">{url}</p>
      ) : (
        <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">No link yet. Set RESIDENT_TOKEN or create one below.</p>
      )}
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
    </Card>
  );
}

export function Members({ members, adminEmail, me }: { members: { email: string; name: string | null; role: "admin" | "editor" }[]; adminEmail: string | null; me: string }) {
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState<"editor" | "admin">("editor");
  const add = useAction();
  const row = useAction();
  return (
    <Card className="space-y-3">
      <h2 className="font-semibold">Committee members</h2>
      <p className="text-sm text-stone-600">These Google accounts can sign in. Editors can do everything except this Settings page.</p>
      <ul className="divide-y divide-stone-100 rounded-xl border border-stone-200">
        {adminEmail && !members.some((m) => m.email === adminEmail) && (
          <li className="px-3 py-2 text-sm">
            <p className="font-medium break-all">{adminEmail}</p>
            <p className="text-xs text-stone-500">admin (from ADMIN_EMAIL, always allowed)</p>
          </li>
        )}
        {members.map((m) => (
          <li key={m.email} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
            <div className="min-w-0">
              <p className="font-medium break-all">{m.email}</p>
              <p className="text-xs text-stone-500">
                {m.name ? `${m.name} · ` : ""}
                {m.role}
                {m.email === adminEmail ? " · ADMIN_EMAIL" : ""}
              </p>
            </div>
            <div className="flex shrink-0 gap-1">
              {m.email !== adminEmail && (
                <button
                  type="button"
                  className="min-h-10 rounded-lg px-2 text-xs text-stone-700 active:bg-stone-100"
                  disabled={row.pending}
                  onClick={() => row.run(() => saveMember({ email: m.email, role: m.role === "admin" ? "editor" : "admin" }))}
                >
                  Make {m.role === "admin" ? "editor" : "admin"}
                </button>
              )}
              {m.email !== me && m.email !== adminEmail && (
                <button
                  type="button"
                  className="min-h-10 rounded-lg px-2 text-xs text-red-700 active:bg-red-50"
                  disabled={row.pending}
                  onClick={() => confirm(`Remove ${m.email}? They will no longer be able to sign in.`) && row.run(() => deleteRecord("member", m.email))}
                >
                  Remove
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
      <ResultNote result={row.result} />
      <form
        className="space-y-3 border-t border-stone-100 pt-3"
        onSubmit={(e) => {
          e.preventDefault();
          add.run(() => saveMember({ email, name, role }), () => {
            setEmail("");
            setName("");
          });
        }}
      >
        <h3 className="text-sm font-semibold">Add member</h3>
        <Field label="Google email">
          <input className={input} type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </Field>
        <Field label="Name (optional)">
          <input className={input} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Chips options={["editor", "admin"] as const} value={role} onChange={setRole} />
        <button className={`${btn.secondary} w-full`} disabled={add.pending}>
          Add member
        </button>
        <ResultNote result={add.result} />
      </form>
    </Card>
  );
}
