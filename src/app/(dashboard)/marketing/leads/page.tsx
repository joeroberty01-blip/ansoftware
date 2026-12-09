import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { userCanAccessMarketing } from "@/lib/permissions";
import { LeadsView } from "../_components/leads-view";

// Admin or the Marketing Officer.
export default async function Page() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!(await userCanAccessMarketing(user))) redirect("/dashboard");
  return <LeadsView isAdmin={user.role === "ADMIN"} userId={user.id} />;
}
