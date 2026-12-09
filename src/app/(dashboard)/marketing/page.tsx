import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { userCanAccessMarketing } from "@/lib/permissions";
import { MarketingView } from "./_components/marketing-view";

// Admin or the Marketing Officer.
export default async function MarketingPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!(await userCanAccessMarketing(user))) redirect("/dashboard");
  return <MarketingView />;
}
