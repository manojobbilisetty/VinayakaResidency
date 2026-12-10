import { notFound } from "next/navigation";
import { ResidentView } from "@/components/resident-view";
import { loadAll } from "@/lib/data";
import { tokenMatches } from "@/lib/resident";

export const metadata = { title: "Maintenance – residents", referrer: "no-referrer" as const, robots: { index: false, follow: false } };

/** Private resident link: /r/<token>. */
export default async function ResidentPage({ params, searchParams }: PageProps<"/r/[token]">) {
  const { token } = await params;
  const all = await loadAll();
  if (!tokenMatches(token, all.settings.residentToken)) notFound();
  const { m } = await searchParams;
  return <ResidentView all={all} asked={m} />;
}
