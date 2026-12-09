import { Suspense } from "react";
import { BottomNav } from "@/components/nav";
import { gate } from "@/lib/session";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  await gate();
  return (
    <div className="pb-28">
      {children}
      <Suspense>
        <BottomNav />
      </Suspense>
    </div>
  );
}
