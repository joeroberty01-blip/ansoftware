import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { canAddPatientsAndStaff, userCanAccessMarketing } from "@/lib/permissions";
import { LeadsView } from "../marketing/_components/leads-view";

// Home care: people who asked about our services, followed up until they become patients.
// Admins and the Marketing Officer.
export default async function Page() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!(await userCanAccessMarketing(user))) redirect("/dashboard");
  return (
    <LeadsView
      scope="AFYA_NYUMBANI"
      isAdmin={user.role === "ADMIN"}
      canRegisterPatients={await canAddPatientsAndStaff(user)}
    />
  );
}
