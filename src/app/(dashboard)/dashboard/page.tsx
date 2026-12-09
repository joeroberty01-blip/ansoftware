import { getCurrentUser } from "@/lib/auth";
import { DashboardOverview } from "./_components/dashboard-overview";
import { StaffPortalDashboard } from "./_components/staff-portal-dashboard";
import { MarketingDashboard } from "./_components/marketing-dashboard";
import { getStaffByUserId } from "@/lib/repo/staff";

export default async function DashboardPage() {
  const user = await getCurrentUser();

  if (user?.role !== "ADMIN") {
    // The Marketing Officer has no patients: their own home page instead.
    if (user && (await getStaffByUserId(user.id))?.profession === "MARKETING") {
      return <MarketingDashboard />;
    }
    return <StaffPortalDashboard />;
  }

  return <DashboardOverview fullName={user.fullName} />;
}
