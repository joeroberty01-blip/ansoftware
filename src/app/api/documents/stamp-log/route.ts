import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { STAMP_NAMES } from "@/lib/stamp-assets";

// Stamping happens in the browser, so the document itself never reaches the
// server. This only records WHO stamped WHAT (file name, page count, which
// stamp) in the audit log.
const bodySchema = z.object({
  fileName: z.string().trim().min(1).max(200),
  pages: z.number().int().min(1).max(5000),
  stamp: z.enum(STAMP_NAMES),
});

export async function POST(req: Request) {
  const session = await getCurrentUser();
  if (!session) {
    return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
  }
  if (session.role !== "ADMIN") {
    return NextResponse.json(
      { error: "Only an Admin can use the company stamp." },
      { status: 403 }
    );
  }

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  await logAudit({
    userId: session.id,
    action: "STAMP_DOCUMENT",
    entity: "DOCUMENT",
    meta: parsed.data,
  });
  return NextResponse.json({ ok: true });
}
