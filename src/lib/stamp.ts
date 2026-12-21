// Putting the company stamp on a document, entirely in the browser: the
// document is never uploaded. PDFs are edited with pdf-lib (the stamp becomes a
// real image on the chosen pages), pictures are redrawn on a canvas.

export type StampShape = "round" | "rect";
export type StampLook = "clean" | "ink";
export type StampName = `${StampShape}-${StampLook}`;
export type SignatureName = "sig-jr" | "sig-ef";
export type ArtName = StampName | `${StampName}-dated` | SignatureName;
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
export const SIGNATURE_WIDTH = 0.2;
export const MAX_FILE_BYTES = 25 * 1024 * 1024;

export interface StampArt {
  name: ArtName;
  bytes: Uint8Array;
  url: string; // object URL for the preview
  width: number;
  height: number;
}

export async function fetchStamp(name: ArtName): Promise<StampArt> {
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

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

/** Today's date on THIS device (not UTC), as YYYY-MM-DD for a date field. */
export function todayLocal(): string {
  const d = new Date();
  const two = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

/** "2026-12-21" -> "21 DEC 2026" (null when the value is not a real date). */
export function formatStampDate(iso: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return `${day} ${MONTHS[month - 1]} ${m[1]}`;
}

const DATE_RED = "#d11a1a";

/** Where the date goes on the "-dated" artwork, as fractions of its width / height. */
const DATE_SLOT: Record<StampShape, { cx: number; cy: number; maxWidth: number; font: number }> = {
  round: { cx: 0.5, cy: 0.589, maxWidth: 0.5, font: 0.075 },
  rect: { cx: 0.5, cy: 0.762, maxWidth: 0.7, font: 0.09 },
};

/** The stamp's empty date window ("<name>-dated" artwork) with the date written into it in red. */
export async function withDate(template: StampArt, text: string, shape: StampShape): Promise<StampArt> {
  const picture = new Image();
  picture.src = template.url;
  await picture.decode();

  const slot = DATE_SLOT[shape];
  const canvas = document.createElement("canvas");
  canvas.width = template.width;
  canvas.height = template.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Your browser could not prepare the date.");
  ctx.drawImage(picture, 0, 0, template.width, template.height);

  let size = Math.round(template.width * slot.font);
  const font = (px: number) => `700 ${px}px Arial, Helvetica, sans-serif`;
  ctx.font = font(size);
  while (ctx.measureText(text).width > template.width * slot.maxWidth && size > 12) {
    size -= 2;
    ctx.font = font(size);
  }
  ctx.fillStyle = DATE_RED;
  ctx.globalAlpha = 0.93;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, template.width * slot.cx, template.height * slot.cy + size * 0.04);

  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not prepare the date."))), "image/png")
  );
  return {
    name: template.name.replace(/-dated$/, "") as ArtName,
    bytes: new Uint8Array(await blob.arrayBuffer()),
    url: URL.createObjectURL(blob),
    width: canvas.width,
    height: canvas.height,
  };
}

/** 0-based page numbers to stamp. */
export function pagesFor(target: PageTarget, current: number, count: number): number[] {
  if (target === "all") return Array.from({ length: count }, (_, i) => i);
  if (target === "first") return [0];
  if (target === "last") return [count - 1];
  return [current];
}

/** One piece of artwork (the stamp or a signature) and where it sits. */
export interface PlacedArt {
  art: StampArt;
  placement: Placement;
}

/**
 * Put the artwork on the chosen pages of a PDF. A page can carry a /Rotate
 * (scans often do) and a crop box, so the position the person chose on screen
 * is mapped back to the page's own coordinate system first.
 */
export async function stampPdf(pdf: ArrayBuffer, items: PlacedArt[], pages: number[]): Promise<Uint8Array> {
  const { PDFDocument, degrees } = await import("pdf-lib");
  const doc = await PDFDocument.load(pdf);
  const embedded = await Promise.all(items.map((item) => doc.embedPng(item.art.bytes)));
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

    items.forEach(({ art, placement }, n) => {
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
      const h = (w * art.height) / art.width;
      const turn = angle - placement.rotation; // pdf-lib turns anticlockwise
      const rad = (turn * Math.PI) / 180;
      // pdf-lib rotates around the image's bottom-left corner: move that corner so the CENTRE stays put
      const x = box.x + px - ((w / 2) * Math.cos(rad) - (h / 2) * Math.sin(rad));
      const y = box.y + py - ((w / 2) * Math.sin(rad) + (h / 2) * Math.cos(rad));
      page.drawImage(embedded[n], { x, y, width: w, height: h, rotate: degrees(turn) });
    });
  }
  return doc.save();
}

/** Put the artwork on a picture (photo or scan) and return it as PNG or JPEG. */
export async function stampImage(picture: HTMLImageElement, items: PlacedArt[], asPng: boolean): Promise<Blob> {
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

  for (const { art, placement } of items) {
    const img = new Image();
    img.src = art.url;
    await img.decode();
    const w = placement.width * W;
    const h = (w * art.height) / art.width;
    ctx.save();
    ctx.translate(placement.cx * W, placement.cy * H);
    ctx.rotate((placement.rotation * Math.PI) / 180);
    ctx.drawImage(img, -w / 2, -h / 2, w, h);
    ctx.restore();
  }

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
