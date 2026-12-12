import { requireAdminPage } from "@/lib/require-admin-page";

export const metadata = { title: "Growth Plan 2027" };

// Admin only: the 2027 targets, sales funnel, roadmap and recommendations.
export default async function GrowthPlanPage() {
  await requireAdminPage();

  return (
    <div className="p-3 sm:p-4">
      <iframe
        src="/api/growth-plan"
        title="Afya Nyumbani 2027 growth plan"
        className="block w-full rounded-xl border border-zinc-200 bg-white shadow-sm"
        style={{ height: "calc(100dvh - 6rem)" }}
      />
    </div>
  );
}
