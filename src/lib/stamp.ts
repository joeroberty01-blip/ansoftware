// Putting the company stamp on a document, entirely in the browser: the
// document is never uploaded. PDFs are edited with pdf-lib (the stamp becomes a
// real image on the chosen pages), pictures are redrawn on a canvas.

export type StampShape = "round" | "rect";
export type StampLook = "clean" | "ink";
export type StampName = `${StampShape}-${StampLook}`;
export type PageTarget = "current" | "all" | "first" | "last";

export const stampName = (shape: StampShape, look: StampLook): StampName => `${shape}-${look}`;

/** Where the stamp sits, measured on the page as the person SEES it. */
export interface Placement {
  /** Centre of the stamp, as a fraction of the page width / height (from the top-left). */
  cx: number;
  cy: number;
  /** Stamp width as a fraction of the page width. */
  width: number;
  /** Clockwise degrees. */
  rotation: number;
}

export const DEFAULT_WIDTH: Record<StampShape, number> = { round: 0.22, rect: 0.34 };
export const DEFAULT_POSITION = { cx: 0.76, cy: 0.84 };
export const MAX_FILE_BYTES = 25 * 1024 * 1024;

export interface StampArt {
  name: StampName;
  bytes: Uint8Array;
  url: string; // object URL for the preview
  width: number;
  height: number;
}

export async function fetchStamp(name: StampName): Promise<StampArt> {
  const res = await fetch(`/api/documents/stamp-images/${name}`);
  if (!res.ok) throw new Error("Could not load the stamp.");
  const bytes = new Uint8Array(await res.arrayBuffer());
  // a PNG stores its size right after the 8-byte signature and the "IHDR" tag
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return {
    name,
    bytes,
    url: URL.createObjectURL(new Blob([bytes], { type: "image/png" })),
    width: view.getUint32(16),
    height: view.getUint32(20),
  };
}

/** 0-based page numbers to stamp. */
export function pagesFor(target: PageTarget, current: number, count: number): number[] {
  if (target === "all") return Array.from({ length: count }, (_, i) => i);
  if (target === "first") return [0];
  if (target === "last") return [count - 1];
  return [current];
}

/**
 * Stamp the chosen pages of a PDF. A page can carry a /Rotate (scans often do)
 * and a crop box, so the position the person chose on screen is mapped back to
 * the page's own coordinate system first.
 */
export async function stampPdf(
  pdf: ArrayBuffer,
  stamp: StampArt,
  placement: Placement,
  pages: number[]
): Promise<Uint8Array> {
  const { PDFDocument, degrees } = await import("pdf-lib");
  const doc = await PDFDocument.load(pdf);
  const image = await doc.embedPng(stamp.bytes);
  const aspect = stamp.height / stamp.width;
  const all = doc.getPages();

  for (const index of pages) {
    const page = all[index];
    if (!page) continue;
    const box = page.getCropBox();
    const W = box.width;
    const H = box.height;
    const angle = ((page.getRotation().angle % 360) + 360) % 360;
    const turned = angle === 90 || angle === 270;
    const shownW = turned ? H : W;
    const shownH = turned ? W : H;

    const dx = placement.cx * shownW; // centre as seen on screen (y grows downwards)
    const dy = placement.cy * shownH;
    let px: number;
    let py: number;
    switch (angle) {
      case 90: px = dy; py = dx; break;
      case 180: px = W - dx; py = dy; break;
      case 270: px = W - dy; py = H - dx; break;
      default: px = dx; py = H - dy;
    }

    const w = placement.width * shownW;
    const h = w * aspect;
    const turn = angle - placement.rotation; // pdf-lib turns anticlockwise
    const rad = (turn * Math.PI) / 180;
    // pdf-lib rotates around the image's bottom-left corner: move that corner so the CENTRE stays put
    const x = box.x + px - ((w / 2) * Math.cos(rad) - (h / 2) * Math.sin(rad));
    const y = box.y + py - ((w / 2) * Math.sin(rad) + (h / 2) * Math.cos(rad));
    page.drawImage(image, { x, y, width: w, height: h, rotate: degrees(turn) });
  }
  return doc.save();
}

/** Stamp a picture (photo or scan) and return it as PNG or JPEG. */
export async function stampImage(
  picture: HTMLImageElement,
  stamp: StampArt,
  placement: Placement,
  asPng: boolean
): Promise<Blob> {
  const shrink = Math.min(1, 8000 / Math.max(picture.naturalWidth, picture.naturalHeight));
  const W = Math.round(picture.naturalWidth * shrink);
  const H = Math.round(picture.naturalHeight * shrink);
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Your browser could not prepare the picture.");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, W, H);
  ctx.drawImage(picture, 0, 0, W, H);

  const art = new Image();
  art.src = stamp.url;
  await art.decode();
  const w = placement.width * W;
  const h = (w * stamp.height) / stamp.width;
  ctx.translate(placement.cx * W, placement.cy * H);
  ctx.rotate((placement.rotation * Math.PI) / 180);
  ctx.drawImage(art, -w / 2, -h / 2, w, h);

  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Could not save the picture."))),
      asPng ? "image/png" : "image/jpeg",
      0.93
    )
  );
}

export function stampedFileName(original: string, ext: string): string {
  const base = original.replace(/\.[^.]+$/, "") || "document";
  return `${base} (stamped).${ext}`;
}
