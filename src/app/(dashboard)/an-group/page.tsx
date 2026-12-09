import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { userCanAccessMarketing } from "@/lib/permissions";
import { AnGroupView } from "./_components/an-group-view";

// Admin or the Marketing Officer.
export default async function AnGroupPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!(await userCanAccessMarketing(user))) redirect("/dashboard");
  return (
    <Suspense fallback={<div className="p-6 text-sm text-zinc-500">Loading...</div>}>
      <AnGroupView isAdmin={user.role === "ADMIN"} />
    </Suspense>
  );
}
