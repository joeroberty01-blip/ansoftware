import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getStaffById } from "@/lib/repo/staff";
import { listStaffDocuments, addStaffDocumentWithFile } from "@/lib/repo/staff-documents";

const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "application/pdf"]);
// Vercel refuses request bodies over 4.5MB, so stay safely under it.
const MAX_SIZE = 4 * 1024 * 1024;

/** Admins see every staff member's documents; staff see only their own. */
async function canAccess(session: { id: string; role: string }, staffId: string) {
  const staff = await getStaffById(staffId);
  if (!staff) return { staff: null, allowed: false };
  return { staff, allowed: session.role === "ADMIN" || staff.user_id === session.id };
}

export async function GET(
  _req: Request,
  ctx: RouteContext<"/api/staff/[id]/documents">
) {
  const session = await getCurrentUser();
  if (!session) {
    return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
  }
  const { id } = await ctx.params;
  const { staff, allowed } = await canAccess(session, id);
  if (!staff) return NextResponse.json({ error: "Staff member not found." }, { status: 404 });
  if (!allowed) {
    return NextResponse.json({ error: "You don't have permission to do this." }, { status: 403 });
  }

  const documents = await listStaffDocuments(id);
  return NextResponse.json({ documents });
}

export async function POST(
  req: Request,
  ctx: RouteContext<"/api/staff/[id]/documents">
) {
  const session = await getCurrentUser();
  if (!session) {
    return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
  }
  const { id } = await ctx.params;
  const { staff, allowed } = await canAccess(session, id);
  if (!staff) return NextResponse.json({ error: "Staff member not found." }, { status: 404 });
  if (!allowed) {
    return NextResponse.json({ error: "You don't have permission to do this." }, { status: 403 });
  }

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json({ error: "Could not read the upload. Try again." }, { status: 400 });
  }
  const file = formData.get("file");
  const title = String(formData.get("title") ?? "").trim().slice(0, 200);
  const documentType = String(formData.get("documentType") ?? "").trim().slice(0, 100);

  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: "Choose a file to upload." }, { status: 400 });
  }
  if (!title) {
    return NextResponse.json({ error: "Document name is required." }, { status: 400 });
  }
  if (!ALLOWED_TYPES.has(file.type)) {
    return NextResponse.json({ error: "Allowed file types: PDF, JPEG, PNG, WEBP." }, { status: 400 });
  }
  if (file.size > MAX_SIZE) {
    return NextResponse.json(
      { error: "The file is bigger than 4MB. Take a smaller photo or compress the PDF." },
      { status: 400 }
    );
  }

  try {
    const document = await addStaffDocumentWithFile({
      id: randomUUID(),
      staffId: id,
      title,
      documentType: documentType || "Other",
      uploadedById: session.id,
      data: Buffer.from(await file.arrayBuffer()),
      mimeType: file.type,
      fileName: file.name.slice(0, 200),
    });
    return NextResponse.json({ document }, { status: 201 });
  } catch (err) {
    if ((err as { code?: string }).code === "42P01") {
      console.error("[staff-documents] staff_document_files is missing: run prisma/migrations/20261212_staff_document_files.sql");
      return NextResponse.json(
        { error: "Document storage isn't set up on the database yet. Ask the Admin to apply the latest database update." },
        { status: 503 }
      );
    }
    console.error("[staff-documents] upload failed:", err);
    return NextResponse.json({ error: "The document could not be saved. Try again." }, { status: 500 });
  }
}
