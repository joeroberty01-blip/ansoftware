import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { userCanAccessMarketing } from "@/lib/permissions";
import { ContentsView, type ContentItem } from "../_components/contents-view";
import contents from "./contents.json";

// Admin or the Marketing Officer: ready-made posters with their captions.
export default async function Page() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!(await userCanAccessMarketing(user))) redirect("/dashboard");
  return <ContentsView items={contents as ContentItem[]} />;
}
