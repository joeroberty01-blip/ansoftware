import { requireAdminPage } from "@/lib/require-admin-page";
import { GrowthPlanClient } from "./_components/growth-plan-client";

export const metadata = { title: "Growth Plan 2027" };

// Admin only: 2027 targets, sales funnel, roadmap, staffing and recommendations.
export default async function GrowthPlanPage() {
  await requireAdminPage();
  return <GrowthPlanClient />;
}
