"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { BookingsList } from "../bookings/bookings-list";
import { LeadsView } from "../marketing/_components/leads-view";
import { LEAD_SOURCE_LABEL } from "../marketing/_components/labels";
import { cardClass, fmtDate, getJson } from "../an-group/_components/ui";
import { BOOKING_SOURCE_LABELS, type BookingSource } from "@/lib/validation/bookings";

type Tab = "leads" | "bookings" | "sources";

interface CallItem {
  kind: "lead" | "booking";
  id: string;
  name: string;
  phone: string | null;
  interest: string | null;
  status: string;
  next_follow_up: string;
  overdue: boolean;
}

interface SourceRow {
  kind: "lead" | "booking";
  source: string | null;
  total: number;
  converted: number;
}

function waNumber(phone: string): string | null {
  let d = phone.replace(/\D/g, "");
  if (d.startsWith("0")) d = "255" + d.slice(1);
  else if (d.length === 9) d = "255" + d;
  return d.length >= 11 ? d : null;
}

/** Everyone to contact today or overdue, leads and (for Admins) bookings together. */
function CallToday({ isAdmin, onOpen }: { isAdmin: boolean; onOpen: (tab: Tab) => void }) {
  const [items, setItems] = useState<CallItem[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    getJson("/api/marketing/call-today?business=AFYA_NYUMBANI")
      .then((j: { items: CallItem[] }) => !cancelled && setItems(j.items))
      .catch(() => !cancelled && setItems([]));
    return () => {
      cancelled = true;
    };
  }, []);

  if (!items) return null;
  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-900">
        Nobody to call today: every follow-up is up to date.
      </div>
    );
  }
  const overdue = items.filter((i) => i.overdue).length;
  return (
    <div className="rounded-xl border border-amber-300 bg-amber-50 p-4">
      <p className="text-sm font-semibold text-amber-900">
        Call today: {items.length} {items.length === 1 ? "person" : "people"}
        {overdue > 0 ? ` (${overdue} overdue)` : ""}
      </p>
      <p className="text-xs text-amber-900/80">
        {isAdmin ? "Leads and bookings together." : "Your leads."} After each call, record it on the lead or booking.
      </p>
      <ul className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-2">
        {items.map((i) => {
          const wa = i.phone ? waNumber(i.phone) : null;
          return (
            <li key={`${i.kind}-${i.id}`} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 text-sm">
              <span className="min-w-0">
                <span className="font-medium text-zinc-900">{i.name}</span>{" "}
                <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${i.kind === "booking" ? "bg-blue-100 text-blue-800" : "bg-zinc-100 text-zinc-700"}`}>
                  {i.kind === "booking" ? "Booking" : "Lead"}
                </span>
                <span className="block text-xs text-zinc-500">
                  {i.interest ?? "—"} ·{" "}
                  <span className={i.overdue ? "font-semibold text-red-700" : "text-amber-800"}>
                    {i.overdue ? `overdue since ${fmtDate(i.next_follow_up)}` : "today"}
                  </span>
                </span>
              </span>
              <span className="flex gap-1">
                {i.phone && (
                  <a href={`tel:${i.phone.replace(/\s/g, "")}`} className="rounded-md bg-blue-50 px-2 py-1 text-xs font-medium text-blue-700 hover:bg-blue-100">
                    Call
                  </a>
                )}
                {wa && (
                  <a href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer" className="rounded-md bg-green-50 px-2 py-1 text-xs font-medium text-green-700 hover:bg-green-100">
                    WhatsApp
                  </a>
                )}
                {i.kind === "booking" ? (
                  <Link href={`/bookings/${i.id}`} className="rounded-md bg-zinc-100 px-2 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-200">
                    Open
                  </Link>
                ) : (
                  <button type="button" onClick={() => onOpen("leads")} className="rounded-md bg-zinc-100 px-2 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-200">
                    Record
                  </button>
                )}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Which channels bring people, and how many of them became patients. */
function Sources() {
  const [period, setPeriod] = useState<"month" | "year" | "all">("month");
  const [rows, setRows] = useState<SourceRow[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    getJson(`/api/marketing/sources?period=${period}`)
      .then((j: { rows: SourceRow[] }) => !cancelled && setRows(j.rows))
      .catch(() => !cancelled && setRows([]));
    return () => {
      cancelled = true;
    };
  }, [period]);

  const label = (r: SourceRow) =>
    r.kind === "lead"
      ? LEAD_SOURCE_LABEL[r.source ?? ""] ?? r.source ?? "Unknown"
      : r.source
        ? BOOKING_SOURCE_LABELS[r.source as BookingSource] ?? r.source
        : "Unknown";

  // Leads and bookings use different source lists: combine them by label.
  const merged = new Map<string, { total: number; converted: number }>();
  for (const r of rows ?? []) {
    const k = label(r);
    const m = merged.get(k) ?? { total: 0, converted: 0 };
    m.total += r.total;
    m.converted += r.converted;
    merged.set(k, m);
  }
  const list = [...merged.entries()].sort((a, b) => b[1].converted - a[1].converted || b[1].total - a[1].total);
  const total = list.reduce((s, [, v]) => s + v.total, 0);
  const converted = list.reduce((s, [, v]) => s + v.converted, 0);
  const max = Math.max(1, ...list.map(([, v]) => v.total));

  return (
    <div className={cardClass}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold text-zinc-900">Where clients come from</h2>
          <p className="text-sm text-zinc-500">
            Leads and bookings by channel, and how many became patients. Spend where the patients come from, not just
            the enquiries.
          </p>
        </div>
        <select
          value={period}
          onChange={(e) => setPeriod(e.target.value as typeof period)}
          aria-label="Period"
          className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm"
        >
          <option value="month">This month</option>
          <option value="year">This year</option>
          <option value="all">All time</option>
        </select>
      </div>
      {!rows ? (
        <p className="text-sm text-zinc-500">Loading...</p>
      ) : list.length === 0 ? (
        <p className="py-6 text-center text-sm text-zinc-500">No leads or bookings in this period.</p>
      ) : (
        <>
          <p className="mb-3 text-sm text-zinc-700">
            {total} people, <span className="font-semibold text-green-800">{converted} became patients</span>
            {total > 0 ? ` (${Math.round((converted / total) * 100)}%)` : ""}.
          </p>
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-zinc-200 text-xs text-zinc-500">
                <th className="py-2 pr-4">Channel</th>
                <th className="py-2 pr-4 text-right">People</th>
                <th className="py-2 pr-4 text-right">Became patients</th>
                <th className="py-2 pr-4 text-right">Rate</th>
                <th className="hidden w-1/3 py-2 sm:table-cell" />
              </tr>
            </thead>
            <tbody>
              {list.map(([name, v]) => (
                <tr key={name} className="border-b border-zinc-100">
                  <td className="py-2 pr-4 font-medium text-zinc-900">{name}</td>
                  <td className="py-2 pr-4 text-right">{v.total}</td>
                  <td className="py-2 pr-4 text-right font-semibold text-green-800">{v.converted}</td>
                  <td className="py-2 pr-4 text-right">{v.total ? `${Math.round((v.converted / v.total) * 100)}%` : "—"}</td>
                  <td className="hidden py-2 sm:table-cell">
                    <div className="flex h-2 overflow-hidden rounded-full bg-zinc-100" title={`${v.converted} of ${v.total}`}>
                      <div className="bg-green-600" style={{ width: `${(v.converted / max) * 100}%` }} />
                      <div className="bg-blue-300" style={{ width: `${((v.total - v.converted) / max) * 100}%` }} />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-xs text-zinc-500">
            A lead that became a booking is counted once, under the booking.
          </p>
        </>
      )}
    </div>
  );
}

/**
 * Home care, Clients & Follow-ups: leads (people who asked) and bookings
 * (service requests, Admins only) on one page, with one "call today" list.
 */
export function ClientsFollowUps({
  isAdmin,
  canRegisterPatients,
  initialTab,
  initialDue,
}: {
  isAdmin: boolean;
  canRegisterPatients: boolean;
  initialTab: Tab;
  initialDue: boolean;
}) {
  const [tab, setTab] = useState<Tab>(initialTab === "bookings" && !isAdmin ? "leads" : initialTab);

  const open = (t: Tab) => {
    setTab(t);
    window.history.replaceState(null, "", t === "leads" ? "/follow-ups" : `/follow-ups?tab=${t}`);
  };

  const tabs: { key: Tab; label: string }[] = [
    { key: "leads", label: "Leads" },
    ...(isAdmin ? [{ key: "bookings" as Tab, label: "Bookings" }] : []),
    { key: "sources", label: "Where clients come from" },
  ];

  return (
    <div className="flex flex-col gap-4 p-4 sm:p-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-zinc-900">Clients &amp; Follow-ups</h1>
        <p className="text-sm text-zinc-500">
          Home care: from the first enquiry, to a booking, to a patient. Leads are people who asked; bookings are people
          who asked for the service.
        </p>
      </div>

      <CallToday isAdmin={isAdmin} onOpen={open} />

      <div className="flex flex-wrap gap-1 border-b border-zinc-200 print:hidden" role="tablist">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => open(t.key)}
            className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium ${
              tab === t.key ? "border-brand-blue text-brand-blue" : "border-transparent text-zinc-500 hover:text-zinc-800"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "leads" && (
        <LeadsView scope="AFYA_NYUMBANI" embedded isAdmin={isAdmin} canRegisterPatients={canRegisterPatients} />
      )}
      {tab === "bookings" && isAdmin && <BookingsList embedded initialDue={initialDue} />}
      {tab === "sources" && <Sources />}
    </div>
  );
}
