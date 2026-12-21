import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { SIGNATURE_PNG_BASE64, STAMP_DATED_PNG_BASE64, STAMP_PNG_BASE64 } from "@/lib/stamp-assets";

const ART: Record<string, string> = {
  ...STAMP_PNG_BASE64,
  ...SIGNATURE_PNG_BASE64,
  ...Object.fromEntries(Object.entries(STAMP_DATED_PNG_BASE64).map(([name, png]) => [`${name}-dated`, png])),
};

// The company stamp and the two signatures. Only a signed-in Admin may fetch it; the browser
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
  if (!Object.hasOwn(ART, name)) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }

  let png = cache.get(name);
  if (!png) {
    png = Buffer.from(ART[name], "base64");
    cache.set(name, png);
  }

  return new Response(new Uint8Array(png), {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "private, max-age=3600",
    },
  });
}
