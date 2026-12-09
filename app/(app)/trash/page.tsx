import { PageHeader } from "@/components/page-header";
import { RestoreButton } from "@/components/trash";
import { Card } from "@/components/ui";
import { getSettings, loadAudit, loadTrash } from "@/lib/data";
import { gate } from "@/lib/session";

const fmtTime = (d: Date) =>
  d.toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

const SKIP = new Set(["updatedAt", "createdAt", "snapshot"]);

function changes(before: unknown, after: unknown): string[] {
  const b = (before ?? {}) as Record<string, unknown>;
  const a = (after ?? {}) as Record<string, unknown>;
  const keys = [...new Set([...Object.keys(b), ...Object.keys(a)])].filter((k) => !SKIP.has(k));
  const show = (v: unknown) => (v === null || v === undefined || v === "" ? "–" : typeof v === "object" ? JSON.stringify(v) : String(v));
  if (!before) return keys.filter((k) => a[k] !== null && a[k] !== undefined && k !== "deletedAt" && k !== "deletedBy").map((k) => `${k}: ${show(a[k])}`);
  return keys.filter((k) => JSON.stringify(b[k]) !== JSON.stringify(a[k])).map((k) => `${k}: ${show(b[k])} → ${show(a[k])}`);
}

const ACTION_STYLE: Record<string, string> = {
  create: "bg-emerald-100 text-emerald-800",
  update: "bg-sky-100 text-sky-800",
  delete: "bg-red-100 text-red-800",
  restore: "bg-amber-100 text-amber-800",
  finalize: "bg-violet-100 text-violet-800",
  reopen: "bg-orange-100 text-orange-800",
};

export default async function TrashPage() {
  await gate();
  const [settings, trash, log] = await Promise.all([getSettings(), loadTrash(), loadAudit(300)]);
  return (
    <>
      <PageHeader title="Trash & history" society={settings.societyName} back="/more" />
      <main className="mx-auto max-w-lg space-y-6 p-4">
        <section>
          <h2 className="mb-2 font-semibold">Trash</h2>
          {trash.length === 0 ? (
            <p className="text-sm text-zinc-500">Nothing deleted.</p>
          ) : (
            <ul className="divide-y divide-zinc-100 overflow-hidden rounded-3xl border border-zinc-200/80 bg-white">
              {trash.map((t) => (
                <li key={`${t.entity}-${t.id}`} className="flex items-center justify-between gap-3 px-3 py-2">
                  <div className="min-w-0 text-sm">
                    <p className="font-medium">{t.label}</p>
                    <p className="text-xs text-zinc-500">
                      Deleted {fmtTime(t.deletedAt)}
                      {t.deletedBy ? ` by ${t.deletedBy}` : ""}
                    </p>
                  </div>
                  <RestoreButton entity={t.entity} id={t.id} />
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <h2 className="mb-2 font-semibold">History</h2>
          <p className="mb-2 text-xs text-zinc-500">Every change, newest first (last 300).</p>
          {log.length === 0 ? (
            <Card className="text-sm text-zinc-500">No changes recorded yet.</Card>
          ) : (
            <ul className="space-y-2">
              {log.map((e) => {
                const diff = changes(e.before, e.after);
                return (
                  <li key={e.id} className="rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`rounded px-1.5 py-0.5 text-xs font-semibold ${ACTION_STYLE[e.action] ?? "bg-zinc-100"}`}>{e.action}</span>
                      <span className="font-medium">
                        {e.entity.replace("_", " ")} {e.entityId}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-zinc-500">
                      {fmtTime(e.at)} · {e.userEmail}
                    </p>
                    {diff.length > 0 && (
                      <details className="mt-1">
                        <summary className="cursor-pointer text-xs text-zinc-600">{diff.length} field{diff.length === 1 ? "" : "s"}</summary>
                        <ul className="mt-1 space-y-0.5 break-words font-mono text-xs text-zinc-700">
                          {diff.map((d) => (
                            <li key={d}>{d}</li>
                          ))}
                        </ul>
                      </details>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </main>
    </>
  );
}
