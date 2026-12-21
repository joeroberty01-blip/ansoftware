import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getStaffById } from "@/lib/repo/staff";
import { getStaffDocumentFile } from "@/lib/repo/staff-documents";

/** Opens a staff document. Admins: any staff member's; staff: only their own. */
export async function GET(
  req: Request,
  ctx: RouteContext<"/api/staff/[id]/documents/[docId]/file">
) {
  const session = await getCurrentUser();
  if (!session) {
    return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
  }
  const { id, docId } = await ctx.params;
  if (session.role !== "ADMIN") {
    const staff = await getStaffById(id);
    if (!staff || staff.user_id !== session.id) {
      return NextResponse.json({ error: "You don't have permission to do this." }, { status: 403 });
    }
  }

  const file = await getStaffDocumentFile(id, docId);
  if (!file) {
    return NextResponse.json({ error: "File not found." }, { status: 404 });
  }

  const download = new URL(req.url).searchParams.get("download") === "1";
  const safeName = (file.fileName || file.title).replace(/[^\w.\- ]+/g, "_");
  return new NextResponse(new Uint8Array(file.data), {
    headers: {
      "Content-Type": file.mimeType,
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${safeName}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
