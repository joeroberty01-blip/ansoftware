import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { canAddPatientsAndStaff, userCanAccessMarketing } from "@/lib/permissions";
import { LeadsView } from "../_components/leads-view";

// Admin or the Marketing Officer: every lead, for both businesses.
export default async function Page() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!(await userCanAccessMarketing(user))) redirect("/dashboard");
  return <LeadsView scope="ALL" isAdmin={user.role === "ADMIN"} canRegisterPatients={await canAddPatientsAndStaff(user)} />;
}
