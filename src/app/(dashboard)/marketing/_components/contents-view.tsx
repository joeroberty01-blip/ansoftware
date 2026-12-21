"use client";

import { useEffect, useMemo, useState } from "react";
import { cardClass, smallBtn } from "../../an-group/_components/ui";

export interface ContentItem {
  no: number;
  file: string;
  category: string;
  title: string;
  caption: string;
  video?: string;
}

const BASE = "/marketing-contents";
const VIDEO_BASE = "/marketing-videos";
const ZIP = "/afya-nyumbani-posta-100.zip";

/** The 100 ready posters: view, copy the caption, download one or all. */
export function ContentsView({ items }: { items: ContentItem[] }) {
  const categories = useMemo(() => {
    const seen: string[] = [];
    for (const i of items) if (!seen.includes(i.category)) seen.push(i.category);
    return seen;
  }, [items]);
  const [cat, setCat] = useState<string>("all");
  const [open, setOpen] = useState<ContentItem | null>(null);
  const [copied, setCopied] = useState<number | null>(null);

  const shown = cat === "all" ? items : items.filter((i) => i.category === cat);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  async function copy(item: ContentItem) {
    try {
      await navigator.clipboard.writeText(item.caption);
      setCopied(item.no);
      setTimeout(() => setCopied((c) => (c === item.no ? null : c)), 2000);
    } catch {
      setOpen(item); // the caption is shown there to copy by hand
    }
  }

  return (
    <div className="flex flex-col gap-6 p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900">Contents</h1>
          <p className="mt-1 text-sm text-zinc-600">
            {items.length} ready posters with their captions, as a picture and as a short video. Copy the caption, download and post.
          </p>
        </div>
        <a
          href={ZIP}
          download
          className="rounded-lg bg-brand-blue px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-brand-blue-dark"
        >
          Download all (ZIP)
        </a>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-zinc-200">
        {["all", ...categories].map((c) => {
          const count = c === "all" ? items.length : items.filter((i) => i.category === c).length;
          return (
            <button
              key={c}
              onClick={() => setCat(c)}
              className={`px-3 py-2 text-sm font-medium whitespace-nowrap ${
                cat === c ? "border-b-2 border-zinc-900 text-zinc-900" : "text-zinc-500"
              }`}
            >
              {c === "all" ? "All" : c} ({count})
            </button>
          );
        })}
      </div>

      {cat.startsWith("Ushuhuda") && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          These are templates: put a real client&apos;s words, name and photo in them (with their permission) before posting.
        </p>
      )}
      {cat.startsWith("Chat") && (
        <p className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-700">
          These chats are short dramatised stories (Igizo), not real client conversations. Keep the &quot;Igizo&quot; label when posting.
        </p>
      )}

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {shown.map((item) => (
          <div key={item.no} className={`${cardClass} flex flex-col gap-2 !p-2 sm:!p-3`}>
            <button onClick={() => setOpen(item)} className="block overflow-hidden rounded-lg border border-zinc-100">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`${BASE}/${item.file}`}
                alt={item.title}
                loading="lazy"
                width={1080}
                height={1350}
                className="aspect-[4/5] w-full object-cover"
              />
            </button>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs text-zinc-500">
                  #{String(item.no).padStart(3, "0")} · {item.category}
                </p>
                <p className="truncate text-sm font-semibold text-zinc-900" title={item.title}>
                  {item.title}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button onClick={() => copy(item)} className={smallBtn}>
                {copied === item.no ? "Copied ✓" : "Copy caption"}
              </button>
              <a href={`${BASE}/${item.file}`} download={item.file} className={smallBtn}>
                Picture
              </a>
              {item.video && (
                <a href={`${VIDEO_BASE}/${item.video}`} download={item.video} className={smallBtn}>
                  Video
                </a>
              )}
            </div>
          </div>
        ))}
      </div>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => setOpen(null)}
          role="dialog"
          aria-modal="true"
          aria-label={open.title}
        >
          <div
            className="flex max-h-[92vh] w-full max-w-4xl flex-col gap-4 overflow-auto rounded-xl bg-white p-4 shadow-xl md:flex-row"
            onClick={(e) => e.stopPropagation()}
          >
            {open.video ? (
              <video
                key={open.video}
                src={`${VIDEO_BASE}/${open.video}`}
                poster={`${BASE}/${open.file}`}
                autoPlay
                muted
                loop
                playsInline
                controls
                aria-label={open.title}
                className="w-full rounded-lg border border-zinc-100 md:w-1/2"
              />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={`${BASE}/${open.file}`}
                alt={open.title}
                className="w-full rounded-lg border border-zinc-100 md:w-1/2"
              />
            )}
            <div className="flex flex-1 flex-col gap-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs text-zinc-500">
                    #{String(open.no).padStart(3, "0")} · {open.category}
                  </p>
                  <h2 className="text-base font-semibold text-zinc-900">{open.title}</h2>
                </div>
                <button onClick={() => setOpen(null)} className={smallBtn} aria-label="Close">
                  Close
                </button>
              </div>
              <p className="text-xs font-medium text-zinc-600">Caption</p>
              <pre className="flex-1 whitespace-pre-wrap rounded-lg bg-zinc-50 p-3 font-sans text-sm text-zinc-800">
                {open.caption}
              </pre>
              <div className="flex flex-wrap gap-2">
                <button onClick={() => copy(open)} className={smallBtn}>
                  {copied === open.no ? "Copied ✓" : "Copy caption"}
                </button>
                <a href={`${BASE}/${open.file}`} download={open.file} className={smallBtn}>
                  Download picture
                </a>
                {open.video && (
                  <a href={`${VIDEO_BASE}/${open.video}`} download={open.video} className={smallBtn}>
                    Download video
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
