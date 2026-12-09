import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { userCanAccessMarketing } from "@/lib/permissions";
import { StrategiesView } from "../_components/strategies-view";

// Admin or the Marketing Officer.
export default async function Page() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!(await userCanAccessMarketing(user))) redirect("/dashboard");
  return <StrategiesView isAdmin={user.role === "ADMIN"} userId={user.id} />;
}
