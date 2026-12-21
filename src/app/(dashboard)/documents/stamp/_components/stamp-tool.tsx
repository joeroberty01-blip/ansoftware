"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { PDFDocumentLoadingTask, PDFDocumentProxy, RenderTask } from "pdfjs-dist/legacy/build/pdf.mjs";
import {
  DEFAULT_POSITION,
  DEFAULT_WIDTH,
  MAX_FILE_BYTES,
  fetchStamp,
  pagesFor,
  stampImage,
  stampName,
  stampPdf,
  stampedFileName,
  type PageTarget,
  type StampArt,
  type StampLook,
  type StampName,
  type StampShape,
} from "@/lib/stamp";

type LoadedDoc =
  | { kind: "pdf"; file: File; bytes: ArrayBuffer; task: PDFDocumentLoadingTask; pdf: PDFDocumentProxy; pages: number }
  | { kind: "image"; file: File; url: string };

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

function segmentClass(active: boolean) {
  return `flex-1 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
    active ? "bg-brand-blue text-white shadow-sm" : "text-zinc-700 hover:bg-zinc-100"
  }`;
}

export function StampTool() {
  const [doc, setDoc] = useState<LoadedDoc | null>(null);
  const [pageNo, setPageNo] = useState(1);
  const [aspect, setAspect] = useState(1.414); // page height / width, for the preview box
  const [error, setError] = useState<string | null>(null);
  const [loadingDoc, setLoadingDoc] = useState(false);
  const [busy, setBusy] = useState(false);

  const [shape, setShape] = useState<StampShape>("round");
  const [look, setLook] = useState<StampLook>("clean");
  const [width, setWidth] = useState(DEFAULT_WIDTH.round);
  const [rotation, setRotation] = useState(0);
  const [pos, setPos] = useState(DEFAULT_POSITION);
  const [scope, setScope] = useState<PageTarget>("current");

  const [stamp, setStamp] = useState<StampArt | null>(null);
  const stamps = useRef(new Map<StampName, StampArt>());
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pictureRef = useRef<HTMLImageElement>(null);
  const stampRef = useRef<HTMLImageElement>(null);
  const grab = useRef<{ dx: number; dy: number } | null>(null);

  // load (and remember) the stamp artwork for the chosen shape + look
  useEffect(() => {
    const name = stampName(shape, look);
    const known = stamps.current.get(name);
    if (known) {
      setStamp(known);
      return;
    }
    let live = true;
    fetchStamp(name)
      .then((art) => {
        stamps.current.set(name, art);
        if (live) setStamp(art);
      })
      .catch(() => live && setError("Could not load the stamp. Please refresh the page."));
    return () => {
      live = false;
    };
  }, [shape, look]);

  // draw the current PDF page behind the stamp
  useEffect(() => {
    if (doc?.kind !== "pdf") return;
    let task: RenderTask | undefined;
    let live = true;
    (async () => {
      const page = await doc.pdf.getPage(pageNo);
      const base = page.getViewport({ scale: 1 });
      if (!live) return;
      setAspect(base.height / base.width);
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");
      if (!canvas || !ctx) return;
      const cssWidth = boxRef.current?.clientWidth || 720;
      const scale = (cssWidth / base.width) * Math.min(window.devicePixelRatio || 1, 2);
      const viewport = page.getViewport({ scale });
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      task = page.render({ canvas, canvasContext: ctx, viewport });
      await task.promise;
    })().catch((e: { name?: string }) => {
      if (live && e?.name !== "RenderingCancelledException") setError("Could not show this page.");
    });
    return () => {
      live = false;
      task?.cancel();
    };
  }, [doc, pageNo]);

  const releaseDoc = useCallback((d: LoadedDoc | null) => {
    if (d?.kind === "pdf") void d.task.destroy();
    if (d?.kind === "image") URL.revokeObjectURL(d.url);
  }, []);
  useEffect(() => () => releaseDoc(doc), [doc, releaseDoc]);

  async function onPickFile(file: File | undefined) {
    if (!file) return;
    setError(null);
    if (file.size > MAX_FILE_BYTES) {
      setError("This file is larger than 25 MB. Please use a smaller file.");
      return;
    }
    const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
    const isPicture = /^image\/(jpeg|png|webp)$/.test(file.type);
    if (!isPdf && !isPicture) {
      setError("Choose a PDF, or a JPEG / PNG / WEBP picture.");
      return;
    }
    setLoadingDoc(true);
    try {
      if (isPdf) {
        const bytes = await file.arrayBuffer();
        const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
        pdfjs.GlobalWorkerOptions.workerSrc = new URL(
          "pdfjs-dist/legacy/build/pdf.worker.min.mjs",
          import.meta.url
        ).toString();
        // pdf.js takes ownership of the buffer it is given, so hand it a copy
        const task = pdfjs.getDocument({ data: new Uint8Array(bytes.slice(0)) });
        const pdf = await task.promise;
        setPageNo(1);
        setScope("current");
        setDoc({ kind: "pdf", file, bytes, task, pdf, pages: pdf.numPages });
      } else {
        const url = URL.createObjectURL(file);
        const probe = new Image();
        probe.src = url;
        await probe.decode();
        setAspect(probe.naturalHeight / probe.naturalWidth);
        setDoc({ kind: "image", file, url });
      }
      setPos(DEFAULT_POSITION);
    } catch (e) {
      const name = (e as { name?: string })?.name;
      setError(
        name === "PasswordException"
          ? "This PDF is password-protected. Remove the password, then try again."
          : "This file could not be opened. It may be damaged."
      );
    } finally {
      setLoadingDoc(false);
    }
  }

  // ---- placing the stamp: drag it, tap the page, or use the arrow keys ----
  const pointerFraction = (e: { clientX: number; clientY: number }) => {
    const r = boxRef.current?.getBoundingClientRect();
    if (!r) return null;
    return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
  };
  const place = (x: number, y: number) => setPos({ cx: clamp(x, 0, 1), cy: clamp(y, 0, 1) });

  function onStampDown(e: React.PointerEvent<HTMLImageElement>) {
    const f = pointerFraction(e);
    if (!f) return;
    grab.current = { dx: f.x - pos.cx, dy: f.y - pos.cy };
    e.currentTarget.setPointerCapture(e.pointerId);
    e.preventDefault();
  }
  function onStampMove(e: React.PointerEvent<HTMLImageElement>) {
    if (!grab.current) return;
    const f = pointerFraction(e);
    if (f) place(f.x - grab.current.dx, f.y - grab.current.dy);
  }
  function onStampKey(e: React.KeyboardEvent<HTMLImageElement>) {
    const step = e.shiftKey ? 0.02 : 0.004;
    const move: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step],
    };
    const m = move[e.key];
    if (!m) return;
    e.preventDefault();
    place(pos.cx + m[0], pos.cy + m[1]);
  }
  function onPageClick(e: React.MouseEvent<HTMLDivElement>) {
    if (e.target === stampRef.current) return;
    const f = pointerFraction(e);
    if (f) place(f.x, f.y);
  }

  async function onDownload() {
    if (!doc || !stamp) return;
    setBusy(true);
    setError(null);
    try {
      const placement = { ...pos, width, rotation };
      let blob: Blob;
      let fileName: string;
      let pages = 1;
      if (doc.kind === "pdf") {
        const targets = pagesFor(scope, pageNo - 1, doc.pages);
        pages = targets.length;
        const out = await stampPdf(doc.bytes, stamp, placement, targets);
        blob = new Blob([new Uint8Array(out)], { type: "application/pdf" });
        fileName = stampedFileName(doc.file.name, "pdf");
      } else {
        const picture = pictureRef.current;
        if (!picture) throw new Error("The picture is not ready yet.");
        const asPng = doc.file.type === "image/png";
        blob = await stampImage(picture, stamp, placement, asPng);
        fileName = stampedFileName(doc.file.name, asPng ? "png" : "jpg");
      }
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = fileName;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
      // the activity log records who stamped what; it must never block the download
      void fetch("/api/documents/stamp-log", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fileName: doc.file.name, pages, stamp: stamp.name }),
      }).catch(() => {});
    } catch (e) {
      const message = e instanceof Error ? e.message : "";
      setError(
        /encrypt/i.test(message)
          ? "This PDF is password-protected. Remove the password, then try again."
          : "Could not stamp this document. Please try again."
      );
    } finally {
      setBusy(false);
    }
  }

  const multiPage = doc?.kind === "pdf" && doc.pages > 1;

  return (
    <div className="flex flex-col gap-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <Link href="/documents" className="text-sm font-medium text-brand-blue hover:underline">
            ← Documents
          </Link>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-zinc-900">Stamp a document</h1>
          <p className="mt-1 max-w-2xl text-sm text-zinc-600">
            Choose a PDF or a picture, place the company stamp where you want it, then download the stamped copy.
            The document stays on your device: it is not uploaded, and only the file name is noted in the activity log.
          </p>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        {/* ---------- the page ---------- */}
        <div className="flex min-w-0 flex-col items-center gap-3">
          {!doc ? (
            <label className="flex h-72 w-full max-w-[760px] cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-zinc-300 bg-zinc-50 text-center text-zinc-600 transition-colors hover:border-brand-blue hover:bg-white">
              <span className="text-base font-semibold text-zinc-800">
                {loadingDoc ? "Opening…" : "Choose a document to stamp"}
              </span>
              <span className="text-sm">PDF, JPEG, PNG or WEBP, up to 25 MB</span>
              <input
                type="file"
                accept="application/pdf,image/jpeg,image/png,image/webp"
                className="sr-only"
                onChange={(e) => onPickFile(e.target.files?.[0])}
              />
            </label>
          ) : (
            <>
              {multiPage && (
                <div className="flex items-center gap-3 text-sm">
                  <button
                    type="button"
                    disabled={pageNo <= 1}
                    onClick={() => setPageNo((p) => p - 1)}
                    className="rounded-lg border border-zinc-300 px-3 py-1.5 font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-40"
                  >
                    ‹ Previous
                  </button>
                  <span className="font-medium text-zinc-800">
                    Page {pageNo} of {doc.kind === "pdf" ? doc.pages : 1}
                  </span>
                  <button
                    type="button"
                    disabled={doc.kind === "pdf" && pageNo >= doc.pages}
                    onClick={() => setPageNo((p) => p + 1)}
                    className="rounded-lg border border-zinc-300 px-3 py-1.5 font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-40"
                  >
                    Next ›
                  </button>
                </div>
              )}
              <div
                ref={boxRef}
                onClick={onPageClick}
                className="relative w-full max-w-[760px] cursor-crosshair overflow-hidden rounded-md border border-zinc-300 bg-white shadow-md"
                style={{ aspectRatio: `1 / ${aspect}` }}
              >
                {doc.kind === "pdf" ? (
                  <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img ref={pictureRef} src={doc.url} alt="Document preview" className="absolute inset-0 h-full w-full select-none" draggable={false} />
                )}
                {stamp && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    ref={stampRef}
                    src={stamp.url}
                    alt="Company stamp: drag to move"
                    tabIndex={0}
                    draggable={false}
                    onPointerDown={onStampDown}
                    onPointerMove={onStampMove}
                    onPointerUp={() => (grab.current = null)}
                    onPointerCancel={() => (grab.current = null)}
                    onKeyDown={onStampKey}
                    className="absolute cursor-move touch-none select-none outline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-blue"
                    style={{
                      left: `${pos.cx * 100}%`,
                      top: `${pos.cy * 100}%`,
                      width: `${width * 100}%`,
                      transform: `translate(-50%, -50%) rotate(${rotation}deg)`,
                    }}
                  />
                )}
              </div>
              <p className="text-xs text-zinc-500">Drag the stamp, or tap the page to place it there.</p>
            </>
          )}
        </div>

        {/* ---------- the controls ---------- */}
        <aside className="flex flex-col gap-5 rounded-xl border border-zinc-200 bg-white p-4 shadow-sm lg:sticky lg:top-4 lg:self-start">
          <div>
            <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-zinc-500">Document</div>
            <label className="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-zinc-300 px-3 py-2 text-sm hover:bg-zinc-50">
              <span className="truncate text-zinc-800">{doc ? doc.file.name : "No file chosen"}</span>
              <span className="shrink-0 font-semibold text-brand-blue">{doc ? "Change" : "Choose"}</span>
              <input
                type="file"
                accept="application/pdf,image/jpeg,image/png,image/webp"
                className="sr-only"
                onChange={(e) => {
                  void onPickFile(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </label>
          </div>

          <div>
            <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-zinc-500">Stamp</div>
            <div className="flex gap-1 rounded-lg bg-zinc-100 p-1">
              <button type="button" className={segmentClass(shape === "round")} onClick={() => { setShape("round"); setWidth(DEFAULT_WIDTH.round); }}>
                Round
              </button>
              <button type="button" className={segmentClass(shape === "rect")} onClick={() => { setShape("rect"); setWidth(DEFAULT_WIDTH.rect); }}>
                Rectangle
              </button>
            </div>
            <div className="mt-2 flex gap-1 rounded-lg bg-zinc-100 p-1">
              <button type="button" className={segmentClass(look === "clean")} onClick={() => setLook("clean")}>
                Clean
              </button>
              <button type="button" className={segmentClass(look === "ink")} onClick={() => setLook("ink")}>
                Inked
              </button>
            </div>
          </div>

          <label className="block">
            <div className="mb-1 flex justify-between text-sm">
              <span className="font-medium text-zinc-800">Size</span>
              <span className="text-zinc-500">{Math.round(width * 100)}% of page width</span>
            </div>
            <input type="range" min={8} max={60} value={Math.round(width * 100)} onChange={(e) => setWidth(Number(e.target.value) / 100)} className="stamp-range w-full" />
          </label>

          <label className="block">
            <div className="mb-1 flex justify-between text-sm">
              <span className="font-medium text-zinc-800">Tilt</span>
              <span className="text-zinc-500">{rotation}°</span>
            </div>
            <input type="range" min={-45} max={45} value={rotation} onChange={(e) => setRotation(Number(e.target.value))} className="stamp-range w-full" />
          </label>

          <button
            type="button"
            onClick={() => { setPos(DEFAULT_POSITION); setRotation(0); setWidth(DEFAULT_WIDTH[shape]); }}
            className="self-start text-sm font-medium text-brand-blue hover:underline"
          >
            Reset position and size
          </button>

          {multiPage && (
            <label className="block">
              <div className="mb-1 text-sm font-medium text-zinc-800">Stamp these pages</div>
              <select value={scope} onChange={(e) => setScope(e.target.value as PageTarget)} className="w-full rounded border border-zinc-300 px-2 py-1.5 text-sm">
                <option value="current">Only page {pageNo}</option>
                <option value="all">All {doc?.kind === "pdf" ? doc.pages : ""} pages</option>
                <option value="first">First page only</option>
                <option value="last">Last page only</option>
              </select>
            </label>
          )}

          <button
            type="button"
            disabled={!doc || !stamp || busy}
            onClick={onDownload}
            className="rounded-lg bg-brand-blue px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-blue-dark disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? "Stamping…" : "Download stamped copy"}
          </button>
        </aside>
      </div>
    </div>
  );
}
