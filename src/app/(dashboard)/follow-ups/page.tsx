import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { canAddPatientsAndStaff, userCanAccessMarketing } from "@/lib/permissions";
import { ClientsFollowUps } from "./clients-follow-ups";

// Home care, Clients & Follow-ups: leads and bookings on one page, followed
// up until they become patients. Admins and the Marketing Officer (leads only).
export default async function Page(props: PageProps<"/follow-ups">) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!(await userCanAccessMarketing(user))) redirect("/dashboard");
  const sp = await props.searchParams;
  const tab = sp.tab === "bookings" || sp.tab === "sources" ? sp.tab : "leads";
  return (
    <ClientsFollowUps
      isAdmin={user.role === "ADMIN"}
      canRegisterPatients={await canAddPatientsAndStaff(user)}
      initialTab={tab}
      initialDue={sp.due === "1"}
    />
  );
}
