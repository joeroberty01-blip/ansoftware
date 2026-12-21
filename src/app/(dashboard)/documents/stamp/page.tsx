import { requireAdminPage } from "@/lib/require-admin-page";
import { StampTool } from "./_components/stamp-tool";

export default async function StampDocumentPage() {
  await requireAdminPage();
  return <StampTool />;
}
