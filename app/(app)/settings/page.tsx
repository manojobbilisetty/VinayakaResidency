import { asc, isNull } from "drizzle-orm";
import { headers } from "next/headers";
import { PageHeader } from "@/components/page-header";
import { Members, ResidentLink, SettingsForm } from "@/components/settings";
import { Card } from "@/components/ui";
import { getDb, schema } from "@/db";
import { getSettings, loadAll, resolveMonth } from "@/lib/data";
import { monthLabel } from "@/lib/months";
import { gate } from "@/lib/session";

export default async function SettingsPage({ searchParams }: PageProps<"/settings">) {
  const viewer = await gate({ admin: true });
  const [settings, members, h, all] = await Promise.all([
    getSettings(),
    getDb().select().from(schema.members).where(isNull(schema.members.deletedAt)).orderBy(asc(schema.members.email)),
    headers(),
    loadAll(),
  ]);
  const month = resolveMonth((await searchParams).m, all.ledger);
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? (host?.startsWith("localhost") ? "http" : "https");
  const url = settings.residentToken && host ? `${proto}://${host}/r/${settings.residentToken}` : null;
  return (
    <>
      <PageHeader title="Settings" society={settings.societyName} />
      <main className="mx-auto max-w-lg space-y-4 p-4">
        <Members
          members={members.map((m) => ({ email: m.email, name: m.name, role: m.role }))}
          adminEmail={process.env.ADMIN_EMAIL?.trim().toLowerCase() ?? null}
          me={viewer.email}
        />
        <SettingsForm societyName={settings.societyName} upiNumber={settings.upiNumber} openingBalance={settings.openingBalance} />
        <ResidentLink url={url} />
        <Card className="space-y-2">
          <h2 className="font-semibold">Backups</h2>
          <p className="text-sm text-stone-600">A full database dump is also saved to GitHub every night at 2 AM.</p>
          <a href={`/api/export/excel?m=${month}`} className="flex min-h-11 items-center justify-center rounded-xl border border-stone-300 bg-white font-medium">
            📊 Download Excel ({monthLabel(month)})
          </a>
          <a href="/api/export/json" className="flex min-h-11 items-center justify-center rounded-xl border border-stone-300 bg-white font-medium">
            💾 Download full backup (JSON)
          </a>
        </Card>
      </main>
    </>
  );
}
