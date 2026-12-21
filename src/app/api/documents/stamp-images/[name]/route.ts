import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { STAMP_NAMES, STAMP_PNG_BASE64 } from "@/lib/stamp-assets";

// The company stamp artwork. Only a signed-in Admin may fetch it; the browser
// then applies it to the document on the Admin's own device.
const cache = new Map<string, Buffer>();

export async function GET(
  _req: Request,
  ctx: RouteContext<"/api/documents/stamp-images/[name]">
) {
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

  const { name } = await ctx.params;
  if (!(STAMP_NAMES as readonly string[]).includes(name)) {
    return NextResponse.json({ error: "Stamp not found." }, { status: 404 });
  }

  let png = cache.get(name);
  if (!png) {
    png = Buffer.from(STAMP_PNG_BASE64[name as keyof typeof STAMP_PNG_BASE64], "base64");
    cache.set(name, png);
  }

  return new Response(new Uint8Array(png), {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "private, max-age=3600",
    },
  });
}
