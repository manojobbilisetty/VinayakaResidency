import { notFound } from "next/navigation";
import { ResidentView } from "@/components/resident-view";
import { loadAll } from "@/lib/data";

export const metadata = { title: "Maintenance – residents", referrer: "no-referrer" as const, robots: { index: false, follow: false } };

/** Short public resident link: /pending. Switched on/off in Settings. */
export default async function PendingPage({ searchParams }: PageProps<"/pending">) {
  const all = await loadAll();
  if (!all.settings.publicLink) notFound();
  const { m } = await searchParams;
  return <ResidentView all={all} asked={m} />;
}
