import { Suspense } from "react";
import { requireAdminPage } from "@/lib/require-admin-page";
import { AnGroupView } from "./_components/an-group-view";

export default async function AnGroupPage() {
  await requireAdminPage();
  return (
    <Suspense fallback={<div className="p-6 text-sm text-zinc-500">Loading...</div>}>
      <AnGroupView />
    </Suspense>
  );
}
