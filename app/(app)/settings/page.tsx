import { headers } from "next/headers";
import { PageHeader } from "@/components/page-header";
import { ResidentLink, SettingsForm } from "@/components/settings";
import { btn, Card } from "@/components/ui";
import { getSettings, loadAll, resolveMonth } from "@/lib/data";
import { monthLabel } from "@/lib/months";
import { gate } from "@/lib/session";

export default async function SettingsPage({ searchParams }: PageProps<"/settings">) {
  await gate();
  const [settings, h, all] = await Promise.all([getSettings(), headers(), loadAll()]);
  const month = resolveMonth((await searchParams).m, all.ledger);
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? (host?.startsWith("localhost") ? "http" : "https");
  const url = settings.residentToken && host ? `${proto}://${host}/r/${settings.residentToken}` : null;
  const shortUrl = host ? `${proto}://${host}/pending` : null;
  return (
    <>
      <PageHeader title="Settings" society={settings.societyName} back="/more" />
      <main className="mx-auto max-w-lg space-y-4 p-4">
        <SettingsForm societyName={settings.societyName} upiNumber={settings.upiNumber} upiId={settings.upiId} openingBalance={settings.openingBalance} />
        <ResidentLink url={url} shortUrl={shortUrl} publicOn={settings.publicLink} />
        <Card className="space-y-2">
          <h2 className="font-semibold">Backups</h2>
          <p className="text-sm text-zinc-600">A full database dump is also saved to GitHub every night at 2 AM.</p>
          <a href={`/api/export/excel?m=${month}`} className={`${btn.secondary} w-full`}>
            Download Excel ({monthLabel(month)})
          </a>
          <a href="/api/export/json" className={`${btn.secondary} w-full`}>
            Download full backup (JSON)
          </a>
        </Card>
      </main>
    </>
  );
}
