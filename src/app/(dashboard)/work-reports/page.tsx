import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { eatToday } from "@/lib/work-report-periods";
import { WorkReportsView } from "./_components/work-reports-view";

export const metadata = { title: "Work Reports" };

export default async function WorkReportsPage() {
  const session = await getCurrentUser();
  if (!session) redirect("/login?from=/work-reports");
  return <WorkReportsView isAdmin={session.role === "ADMIN"} today={eatToday()} />;
}
