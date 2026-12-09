"use client";

import Link from "next/link";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { ListToolbar } from "../../_components/list-toolbar";
import {
  StatCard,
  cardClass,
  fmtDate,
  getJson,
  inputClass,
  labelClass,
  primaryBtn,
  secondaryBtn,
  sendJson,
  smallBtn,
  todayIso,
} from "../../an-group/_components/ui";
import { BUSINESS_LABEL, Badge, LEAD_SOURCE_LABEL, LEAD_STATUS_META } from "./labels";

interface Lead {
  id: string;
  name: string;
  organization: string | null;
  phone: string | null;
  email: string | null;
  location: string | null;
  business: string;
  interest: string | null;
  source: string;
  status: string;
  next_follow_up: string | null;
  last_contact: string | null;
  notes: string | null;
  created_by_name: string;
  created_at: string;
  updated_at: string;
  converted_at: string | null;
  converted_patient_id: string | null;
  converted_patient_label: string | null;
  converted_an_client_id: string | null;
  converted_an_client_name: string | null;
  converted_booking_id: string | null;
  follow_up_count: number;
}

interface PhoneMatch {
  kind: "lead" | "booking" | "patient" | "an_client";
  id: string;
  label: string;
  detail: string;
}

const MATCH_KIND: Record<PhoneMatch["kind"], string> = {
  lead: "Lead",
  booking: "Booking",
  patient: "Patient",
  an_client: "AN Group client",
};

interface FollowUp {
  id: string;
  contacted_on: string;
  method: string;
  outcome: string;
  status_after: string | null;
  next_follow_up: string | null;
  created_by_name: string;
}

interface FormState {
  name: string;
  organization: string;
  phone: string;
  email: string;
  location: string;
  business: string;
  interest: string;
  source: string;
  status: string;
  nextFollowUp: string;
  lastContact: string;
  notes: string;
}

export type LeadsScope = "ALL" | "AFYA_NYUMBANI" | "AN_GROUP";

const METHOD_LABEL: Record<string, string> = {
  CALL: "Phone call",
  WHATSAPP: "WhatsApp",
  SMS: "SMS",
  VISIT: "Visit",
  MEETING: "Meeting",
  EMAIL: "Email",
  OTHER: "Other",
};

const CLOSED = ["CONVERTED", "NOT_INTERESTED"];

const COPY: Record<LeadsScope, { title: string; intro: string; becameLabel: string; empty: string }> = {
  ALL: {
    title: "Leads",
    intro: "People and organisations who may become clients of Afya Nyumbani or AN Group, with their numbers and every follow-up.",
    becameLabel: "Became a client",
    empty: "No leads recorded yet.",
  },
  AFYA_NYUMBANI: {
    title: "Leads",
    intro: "People who asked about home care, with their numbers. Record every call or WhatsApp until they become a patient.",
    becameLabel: "Became a patient",
    empty: "No home-care leads yet. Add the people who call or message about our services.",
  },
  AN_GROUP: {
    title: "Follow-ups",
    intro: "Homes, offices and companies interested in cleaning. Record every call or visit until they become an AN Group client.",
    becameLabel: "Became a client",
    empty: "No cleaning leads yet.",
  },
};

function emptyForm(scope: LeadsScope): FormState {
  return {
    name: "",
    organization: "",
    phone: "",
    email: "",
    location: "",
    business: scope === "ALL" ? "AFYA_NYUMBANI" : scope,
    interest: "",
    source: "WHATSAPP",
    status: "NEW",
    nextFollowUp: "",
    lastContact: todayIso(),
    notes: "",
  };
}

function toForm(l: Lead): FormState {
  return {
    name: l.name,
    organization: l.organization ?? "",
    phone: l.phone ?? "",
    email: l.email ?? "",
    location: l.location ?? "",
    business: l.business,
    interest: l.interest ?? "",
    source: l.source,
    status: l.status,
    nextFollowUp: l.next_follow_up?.slice(0, 10) ?? "",
    lastContact: l.last_contact?.slice(0, 10) ?? "",
    notes: l.notes ?? "",
  };
}

/** "0712 345 678" / "+255712345678" → "255712345678" for a wa.me link. */
function whatsappNumber(phone: string): string | null {
  let d = phone.replace(/\D/g, "");
  if (d.startsWith("0")) d = "255" + d.slice(1);
  else if (d.length === 9) d = "255" + d;
  return d.length >= 11 ? d : null;
}

function addDays(iso: string, n: number) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function FollowUpDate({ lead }: { lead: Lead }) {
  if (!lead.next_follow_up || CLOSED.includes(lead.status)) return <span className="text-zinc-400">—</span>;
  const d = lead.next_follow_up.slice(0, 10);
  const today = todayIso();
  const cls = d < today ? "text-red-700 font-semibold" : d === today ? "text-amber-700 font-semibold" : "text-zinc-700";
  return (
    <span className={cls}>
      {fmtDate(d)}
      {d < today ? " (overdue)" : d === today ? " (today)" : ""}
    </span>
  );
}

/** The first WhatsApp message to a lead, in Swahili (client-facing). */
function whatsappText(lead: Lead): string {
  const first = lead.name.trim().split(/\s+/)[0] || lead.name;
  if (lead.business === "AN_GROUP") {
    return `Habari ${first}, ni AN Group. Tunafuatilia ombi lako kuhusu huduma za usafi${lead.interest ? ` (${lead.interest})` : ""}. Ni lini tunaweza kuja kuangalia eneo na kukupa bei?`;
  }
  return `Habari ${first}, ni Afya Nyumbani. Tunafuatilia ombi lako kuhusu ${lead.interest || "huduma ya nurse nyumbani"}. Nurse wetu anaweza kuja kufanya tathmini nyumbani. Ni siku na muda gani unakufaa?`;
}

function PhoneLinks({ phone, lead }: { phone: string | null; lead?: Lead }) {
  if (!phone) return <span className="text-xs text-amber-700">No number yet</span>;
  const wa = whatsappNumber(phone);
  return (
    <span className="flex flex-col gap-1">
      <span className="whitespace-nowrap font-medium text-zinc-900">{phone}</span>
      <span className="flex gap-1 print:hidden">
        <a href={`tel:${phone.replace(/\s/g, "")}`} className="rounded-md bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700 hover:bg-blue-100">
          Call
        </a>
        {wa && (
          <a
            href={`https://wa.me/${wa}${lead ? `?text=${encodeURIComponent(whatsappText(lead))}` : ""}`}
            title={lead ? "Opens WhatsApp with a ready follow-up message" : undefined}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-md bg-green-50 px-2 py-0.5 text-xs font-medium text-green-700 hover:bg-green-100"
          >
            WhatsApp
          </a>
        )}
      </span>
    </span>
  );
}

type Panel = { leadId: string; mode: "log" | "history" | "convert" } | null;

export function LeadsView({
  isAdmin,
  canRegisterPatients = false,
  scope = "ALL",
  embedded = false,
}: {
  isAdmin: boolean;
  canRegisterPatients?: boolean;
  scope?: LeadsScope;
  embedded?: boolean;
  userId?: string;
}) {
  const copy = COPY[scope];
  const url = scope === "ALL" ? "/api/marketing/leads" : `/api/marketing/leads?business=${scope}`;
  const [leads, setLeads] = useState<Lead[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [form, setForm] = useState<FormState | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [filter, setFilter] = useState("OPEN");
  const [search, setSearch] = useState("");
  const [panel, setPanel] = useState<Panel>(null);
  const [matches, setMatches] = useState<PhoneMatch[]>([]);
  const [booking, setBooking] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const formPhone = form?.phone ?? "";

  // Already on file? Checked as the number is typed, so nobody is recorded twice.
  useEffect(() => {
    let cancelled = false;
    const digits = formPhone.replace(/\D/g, "");
    const t = setTimeout(() => {
      if (digits.length < 9) {
        if (!cancelled) setMatches([]);
        return;
      }
      const q = new URLSearchParams({ phone: formPhone });
      if (editingId) q.set("exclude", editingId);
      getJson(`/api/marketing/phone-check?${q}`)
        .then((j: { matches: PhoneMatch[] }) => !cancelled && setMatches(j.matches))
        .catch(() => !cancelled && setMatches([]));
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [formPhone, editingId]);

  useEffect(() => {
    let cancelled = false;
    getJson(url)
      .then((j: { leads: Lead[] }) => !cancelled && setLeads(j.leads))
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [url]);

  const reload = () =>
    getJson(url)
      .then((j: { leads: Lead[] }) => setLeads(j.leads))
      .catch(() => setFailed(true));

  const openForm = (state: FormState, id: string | null) => {
    setForm(state);
    setEditingId(id);
    setFormError(null);
    setMessage(null);
    setPanel(null);
    requestAnimationFrame(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  const field =
    (k: keyof FormState) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      setForm((f) => (f ? { ...f, [k]: e.target.value } : f));

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    if (!editingId && matches.length > 0) {
      const list = matches.map((m) => `${MATCH_KIND[m.kind]}: ${m.label}`).join("\n");
      if (!window.confirm(`This number is already on file:\n${list}\n\nSave a new lead anyway?`)) return;
    }
    setSaving(true);
    setFormError(null);
    const { ok, json } = await sendJson(
      editingId ? `/api/marketing/leads/${editingId}` : "/api/marketing/leads",
      editingId ? "PATCH" : "POST",
      form
    );
    setSaving(false);
    if (!ok) {
      setFormError(json.error ?? "Couldn't save the lead.");
      return;
    }
    setMessage(editingId ? "Lead updated." : "Lead recorded.");
    setForm(null);
    setEditingId(null);
    await reload();
  }

  const makeBooking = async (l: Lead) => {
    if (!window.confirm(`Make a booking (service request) for ${l.name}? Follow-ups then continue on the booking, and its history links back to this lead.`)) return;
    setBooking(l.id);
    const { ok, json } = await sendJson(`/api/marketing/leads/${l.id}/to-booking`, "POST", {});
    setBooking(null);
    if (!ok) {
      setMessage(null);
      window.alert(json.error ?? "Couldn't make the booking.");
      return;
    }
    await done(`Booking made for ${l.name}. Follow it up under Bookings until they become a patient.`);
  };

  const done = async (text: string) => {
    setPanel(null);
    setMessage(text);
    await reload();
  };

  const today = todayIso();
  const month = today.slice(0, 7);
  const stats = useMemo(() => {
    const all = leads ?? [];
    const openLeads = all.filter((l) => !CLOSED.includes(l.status));
    return {
      open: openLeads.length,
      due: openLeads.filter((l) => !l.converted_booking_id && l.next_follow_up && l.next_follow_up.slice(0, 10) <= today).length,
      converted: all.filter((l) => l.status === "CONVERTED" && (l.converted_at ?? l.updated_at).slice(0, 7) === month).length,
      noNumber: openLeads.filter((l) => !l.phone).length,
    };
  }, [leads, today, month]);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (leads ?? []).filter((l) => {
      if (filter === "OPEN" && CLOSED.includes(l.status)) return false;
      if (filter === "DUE" && (CLOSED.includes(l.status) || l.converted_booking_id || !l.next_follow_up || l.next_follow_up.slice(0, 10) > today)) return false;
      if (!["OPEN", "DUE", "ALL"].includes(filter) && l.status !== filter) return false;
      if (!q) return true;
      return [l.name, l.organization, l.phone, l.location, l.interest]
        .filter(Boolean)
        .some((v) => (v as string).toLowerCase().includes(q));
    });
  }, [leads, filter, search, today]);

  const statusLabel = (s: string) => (s === "CONVERTED" ? copy.becameLabel : LEAD_STATUS_META[s]?.label ?? s);

  const csvRows = shown.map((l) => ({
    ...l,
    business: BUSINESS_LABEL[l.business],
    source: LEAD_SOURCE_LABEL[l.source],
    status: statusLabel(l.status),
    became: l.converted_patient_label ?? l.converted_an_client_name ?? "",
  }));

  return (
    <div className={embedded ? "flex flex-col gap-4" : "flex flex-col gap-4 p-4 sm:p-6"}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          {embedded ? (
            <h2 className="text-lg font-semibold text-zinc-900">{copy.title}</h2>
          ) : (
            <h1 className="text-2xl font-bold tracking-tight text-zinc-900">{copy.title}</h1>
          )}
          <p className="text-sm text-zinc-500">
            {copy.intro}
            {isAdmin ? "" : " The Admins see this list too."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <button type="button" onClick={() => openForm(emptyForm(scope), null)} className={primaryBtn}>
            + Add Lead
          </button>
          <ListToolbar
            filename={scope === "AN_GROUP" ? "an-group-follow-ups" : scope === "AFYA_NYUMBANI" ? "client-follow-ups" : "marketing-leads"}
            columns={[
              { key: "name", label: "Name" },
              { key: "organization", label: "Organisation" },
              { key: "phone", label: "Phone" },
              { key: "email", label: "Email" },
              { key: "location", label: "Location" },
              { key: "business", label: "For" },
              { key: "interest", label: "Interested in" },
              { key: "source", label: "Source" },
              { key: "status", label: "Status" },
              { key: "last_contact", label: "Last contact" },
              { key: "next_follow_up", label: "Next follow-up" },
              { key: "follow_up_count", label: "Follow-ups" },
              { key: "became", label: "Became" },
              { key: "notes", label: "Notes" },
            ]}
            rows={csvRows}
          />
        </div>
      </div>

      {message && <p className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800">{message}</p>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Still following up" value={leads ? String(stats.open) : "..."} />
        <StatCard label="Call today or overdue" value={leads ? String(stats.due) : "..."} tone={stats.due ? "warn" : "plain"} />
        <StatCard
          label={scope === "AFYA_NYUMBANI" ? "Became patients this month" : "Became clients this month"}
          value={leads ? String(stats.converted) : "..."}
          tone={stats.converted ? "good" : "plain"}
        />
        <StatCard label="Open leads with no number" value={leads ? String(stats.noNumber) : "..."} tone={stats.noNumber ? "warn" : "plain"} />
      </div>

      {form && (
        <form ref={formRef} onSubmit={onSubmit} noValidate className={`scroll-mt-20 ${cardClass} print:hidden`}>
          <h2 className="mb-3 text-sm font-semibold text-zinc-900">{editingId ? "Edit Lead" : "Add Lead"}</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className={labelClass} htmlFor="ld-name">Name</label>
              <input id="ld-name" value={form.name} onChange={field("name")} className={inputClass} placeholder="Person or company" />
            </div>
            <div>
              <label className={labelClass} htmlFor="ld-phone">Phone number</label>
              <input id="ld-phone" type="tel" value={form.phone} onChange={field("phone")} className={inputClass} placeholder="e.g. 0712 345 678" />
              {matches.length > 0 && (
                <div className="mt-1 rounded-lg bg-amber-50 px-2 py-1.5 text-xs text-amber-900">
                  <p className="font-semibold">Already on file with this number:</p>
                  <ul className="mt-0.5">
                    {matches.map((m) => (
                      <li key={`${m.kind}-${m.id}-${m.label}`}>
                        {MATCH_KIND[m.kind]}:{" "}
                        {m.kind === "patient" && isAdmin && m.id ? (
                          <Link href={`/patients/${m.id}`} className="underline">{m.label}</Link>
                        ) : m.kind === "booking" && m.id ? (
                          <Link href={`/bookings/${m.id}`} className="underline">{m.label}</Link>
                        ) : (
                          m.label
                        )}
                        {m.detail ? ` (${statusLabel(m.detail)})` : ""}
                      </li>
                    ))}
                  </ul>
                  {!editingId && <p className="mt-0.5">Record a follow-up on the existing one instead of adding them again.</p>}
                </div>
              )}
            </div>
            <div>
              <label className={labelClass} htmlFor="ld-org">Organisation (optional)</label>
              <input id="ld-org" value={form.organization} onChange={field("organization")} className={inputClass} />
            </div>
            <div>
              <label className={labelClass} htmlFor="ld-email">Email (optional)</label>
              <input id="ld-email" type="email" value={form.email} onChange={field("email")} className={inputClass} />
            </div>
            <div>
              <label className={labelClass} htmlFor="ld-location">Location (optional)</label>
              <input id="ld-location" value={form.location} onChange={field("location")} className={inputClass} placeholder="e.g. Mbezi Beach" />
            </div>
            <div>
              <label className={labelClass} htmlFor="ld-business">For</label>
              <select id="ld-business" value={form.business} onChange={field("business")} className={inputClass}>
                {Object.entries(BUSINESS_LABEL).map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass} htmlFor="ld-interest">Interested in (optional)</label>
              <input
                id="ld-interest"
                value={form.interest}
                onChange={field("interest")}
                className={inputClass}
                placeholder={scope === "AN_GROUP" ? "e.g. Office cleaning twice a week" : "e.g. Elderly care, wound dressing"}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="ld-source">Where they came from</label>
              <select id="ld-source" value={form.source} onChange={field("source")} className={inputClass}>
                {Object.entries(LEAD_SOURCE_LABEL).map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass} htmlFor="ld-status">Status</label>
              <select id="ld-status" value={form.status} onChange={field("status")} className={inputClass}>
                {Object.keys(LEAD_STATUS_META)
                  .filter((v) => v !== "CONVERTED" || form.status === "CONVERTED")
                  .map((v) => (
                    <option key={v} value={v}>{statusLabel(v)}</option>
                  ))}
              </select>
            </div>
            <div>
              <label className={labelClass} htmlFor="ld-last">First / last contact</label>
              <input id="ld-last" type="date" value={form.lastContact} onChange={field("lastContact")} className={inputClass} />
            </div>
            <div>
              <label className={labelClass} htmlFor="ld-next">Next follow-up</label>
              <input id="ld-next" type="date" value={form.nextFollowUp} onChange={field("nextFollowUp")} className={inputClass} />
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <label className={labelClass} htmlFor="ld-notes">Notes (optional)</label>
              <textarea id="ld-notes" rows={3} value={form.notes} onChange={field("notes")} className={inputClass} placeholder="What they need, what was said, what to offer next..." />
            </div>
          </div>
          {formError && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{formError}</p>}
          <div className="mt-4 flex gap-2">
            <button type="submit" disabled={saving} className={primaryBtn}>
              {saving ? "Saving..." : editingId ? "Save Changes" : "Save Lead"}
            </button>
            <button type="button" onClick={() => { setForm(null); setEditingId(null); }} className={secondaryBtn}>
              Close
            </button>
          </div>
        </form>
      )}

      <div className={cardClass}>
        <div className="mb-3 flex flex-wrap items-center gap-2 print:hidden">
          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            aria-label="Filter leads"
            className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm"
          >
            <option value="OPEN">Still following up</option>
            <option value="DUE">Call today or overdue</option>
            <option value="ALL">All</option>
            {Object.keys(LEAD_STATUS_META).map((v) => (
              <option key={v} value={v}>{statusLabel(v)}</option>
            ))}
          </select>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, phone, location..."
            aria-label="Search leads"
            className="min-w-0 flex-1 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm sm:max-w-xs"
          />
          <span className="text-xs text-zinc-500">{leads ? `${shown.length} of ${leads.length}` : ""}</span>
        </div>

        {failed ? (
          <p className="text-sm text-red-600">Couldn&apos;t load the leads.</p>
        ) : !leads ? (
          <p className="text-sm text-zinc-500">Loading...</p>
        ) : shown.length === 0 ? (
          <p className="py-6 text-center text-sm text-zinc-500">{leads.length === 0 ? copy.empty : "No leads match this filter."}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-zinc-200 text-xs text-zinc-500">
                  <th className="min-w-[12rem] py-2 pr-4">Name</th>
                  <th className="py-2 pr-4">Number</th>
                  <th className="py-2 pr-4">Interested in</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 pr-4">Next follow-up</th>
                  <th className="py-2 print:hidden" />
                </tr>
              </thead>
              <tbody>
                {shown.map((l) => {
                  const active = panel?.leadId === l.id ? panel.mode : null;
                  const closed = l.status === "CONVERTED";
                  const toggle = (mode: "log" | "history" | "convert") =>
                    setPanel(active === mode ? null : { leadId: l.id, mode });
                  return (
                    <Fragment key={l.id}>
                      <tr className={`align-top ${active ? "bg-blue-50/40" : "border-b border-zinc-100"}`}>
                        <td className="py-2 pr-4">
                          <p className="font-medium text-zinc-900">{l.name}</p>
                          <p className="text-xs text-zinc-500">
                            {[l.organization, l.location].filter(Boolean).join(" · ") || "—"}
                          </p>
                          {l.notes && <p className="mt-0.5 line-clamp-2 text-xs text-zinc-500">{l.notes}</p>}
                        </td>
                        <td className="py-2 pr-4 text-sm"><PhoneLinks phone={l.phone} lead={l} /></td>
                        <td className="py-2 pr-4">
                          <p>{l.interest ?? "—"}</p>
                          <p className="text-xs text-zinc-500">
                            {scope === "ALL" || l.business === "BOTH" ? `${BUSINESS_LABEL[l.business]} · ` : ""}
                            {LEAD_SOURCE_LABEL[l.source]}
                          </p>
                        </td>
                        <td className="py-2 pr-4">
                          <Badge meta={{ ...LEAD_STATUS_META[l.status], label: statusLabel(l.status) }} />
                          {closed && (l.converted_patient_label || l.converted_an_client_name) && (
                            <p className="mt-1 text-xs font-medium text-green-800">
                              {l.converted_patient_id && isAdmin ? (
                                <Link href={`/patients/${l.converted_patient_id}`} className="hover:underline">
                                  {l.converted_patient_label}
                                </Link>
                              ) : (
                                l.converted_patient_label ?? l.converted_an_client_name
                              )}
                            </p>
                          )}
                          {l.converted_booking_id && !closed && (
                            <p className="mt-1 text-xs font-medium text-blue-800">
                              {isAdmin ? (
                                <Link href={`/bookings/${l.converted_booking_id}`} className="hover:underline">
                                  Booking made → open
                                </Link>
                              ) : (
                                "Booking made: the Admin follows up"
                              )}
                            </p>
                          )}
                          {l.last_contact && <p className="mt-1 text-xs text-zinc-500">Last contact: {fmtDate(l.last_contact)}</p>}
                        </td>
                        <td className="py-2 pr-4 whitespace-nowrap"><FollowUpDate lead={l} /></td>
                        <td className="py-2 print:hidden">
                          <div className="flex flex-wrap gap-1">
                            {!closed && (
                              <button type="button" onClick={() => toggle("log")} className={smallBtn}>
                                Record follow-up
                              </button>
                            )}
                            <button type="button" onClick={() => toggle("history")} className={smallBtn}>
                              History ({l.follow_up_count})
                            </button>
                            {!closed && !l.converted_booking_id && isAdmin && l.business !== "AN_GROUP" && scope !== "AN_GROUP" && (
                              <button
                                type="button"
                                disabled={booking === l.id}
                                onClick={() => makeBooking(l)}
                                className={smallBtn}
                                title="They asked for the service: turn this lead into a booking"
                              >
                                {booking === l.id ? "Making..." : "Make a booking"}
                              </button>
                            )}
                            {!closed && (
                              <button type="button" onClick={() => toggle("convert")} className={smallBtn}>
                                {scope === "AN_GROUP" || (scope === "ALL" && l.business === "AN_GROUP") ? "Became a client" : "Became a patient"}
                              </button>
                            )}
                            <button type="button" onClick={() => openForm(toForm(l), l.id)} className={smallBtn}>
                              Edit
                            </button>
                          </div>
                        </td>
                      </tr>
                      {active && (
                        <tr className="border-b border-zinc-100 bg-blue-50/40">
                          <td colSpan={6} className="px-2 pb-3">
                            {active === "log" && (
                              <LogForm lead={l} onDone={() => done(`Follow-up recorded for ${l.name}.`)} onCancel={() => setPanel(null)} />
                            )}
                            {active === "history" && <History leadId={l.id} />}
                            {active === "convert" && (
                              <ConvertForm
                                lead={l}
                                scope={scope}
                                canRegisterPatients={canRegisterPatients}
                                onDone={(t) => done(t)}
                                onCancel={() => setPanel(null)}
                              />
                            )}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

function LogForm({ lead, onDone, onCancel }: { lead: Lead; onDone: () => void; onCancel: () => void }) {
  const today = todayIso();
  const [f, setF] = useState({
    contactedOn: today,
    method: lead.phone ? "CALL" : "VISIT",
    outcome: "",
    status: lead.status === "NEW" ? "CONTACTED" : lead.status,
    nextFollowUp: addDays(today, 3),
  });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const set =
    (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      setF((v) => ({ ...v, [k]: e.target.value }));
  const notInterested = f.status === "NOT_INTERESTED";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const body = { ...f, nextFollowUp: notInterested ? "" : f.nextFollowUp };
    const { ok, json } = await sendJson(`/api/marketing/leads/${lead.id}/follow-ups`, "POST", body);
    setSaving(false);
    if (!ok) {
      setError(json.error ?? "Couldn't save the follow-up.");
      return;
    }
    onDone();
  }

  return (
    <form onSubmit={submit} noValidate className="rounded-lg border border-blue-100 bg-white p-3">
      <p className="mb-2 text-sm font-semibold text-zinc-900">Record a follow-up with {lead.name}</p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label className={labelClass} htmlFor={`fu-date-${lead.id}`}>Date</label>
          <input id={`fu-date-${lead.id}`} type="date" max={today} value={f.contactedOn} onChange={set("contactedOn")} className={inputClass} />
        </div>
        <div>
          <label className={labelClass} htmlFor={`fu-method-${lead.id}`}>How</label>
          <select id={`fu-method-${lead.id}`} value={f.method} onChange={set("method")} className={inputClass}>
            {Object.entries(METHOD_LABEL).map(([v, l]) => (
              <option key={v} value={v}>{l}</option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelClass} htmlFor={`fu-status-${lead.id}`}>Now they are</label>
          <select id={`fu-status-${lead.id}`} value={f.status} onChange={set("status")} className={inputClass}>
            <option value="CONTACTED">Contacted</option>
            <option value="INTERESTED">Interested</option>
            <option value="NOT_INTERESTED">Not interested</option>
          </select>
        </div>
        <div>
          <label className={labelClass} htmlFor={`fu-next-${lead.id}`}>Next follow-up</label>
          <input
            id={`fu-next-${lead.id}`}
            type="date"
            min={today}
            value={notInterested ? "" : f.nextFollowUp}
            disabled={notInterested}
            onChange={set("nextFollowUp")}
            className={inputClass}
          />
        </div>
        <div className="sm:col-span-2 lg:col-span-4">
          <label className={labelClass} htmlFor={`fu-outcome-${lead.id}`}>What was said or agreed</label>
          <textarea
            id={`fu-outcome-${lead.id}`}
            rows={2}
            value={f.outcome}
            onChange={set("outcome")}
            className={inputClass}
            placeholder="e.g. Asked the price of a night nurse; will discuss with the family and call back on Friday."
          />
        </div>
      </div>
      {error && <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      <div className="mt-3 flex gap-2">
        <button type="submit" disabled={saving} className={primaryBtn}>{saving ? "Saving..." : "Save Follow-up"}</button>
        <button type="button" onClick={onCancel} className={secondaryBtn}>Cancel</button>
      </div>
    </form>
  );
}

function History({ leadId }: { leadId: string }) {
  const [rows, setRows] = useState<FollowUp[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let cancelled = false;
    getJson(`/api/marketing/leads/${leadId}/follow-ups`)
      .then((j: { followUps: FollowUp[] }) => !cancelled && setRows(j.followUps))
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [leadId]);

  if (failed) return <p className="text-sm text-red-600">Couldn&apos;t load the history.</p>;
  if (!rows) return <p className="text-sm text-zinc-500">Loading...</p>;
  if (rows.length === 0) return <p className="text-sm text-zinc-500">No follow-ups recorded yet.</p>;
  return (
    <ol className="flex flex-col gap-2 rounded-lg border border-blue-100 bg-white p-3">
      {rows.map((r) => (
        <li key={r.id} className="border-l-2 border-blue-200 pl-3 text-sm">
          <p className="text-xs text-zinc-500">
            {fmtDate(r.contacted_on)} · {METHOD_LABEL[r.method] ?? r.method} · by {r.created_by_name}
            {r.status_after ? ` · ${LEAD_STATUS_META[r.status_after]?.label ?? r.status_after}` : ""}
          </p>
          <p className="whitespace-pre-line text-zinc-800">{r.outcome}</p>
          {r.next_follow_up && <p className="text-xs text-zinc-500">Next follow-up: {fmtDate(r.next_follow_up)}</p>}
        </li>
      ))}
    </ol>
  );
}

interface LinkOptions {
  patients: { id: string; label: string }[];
  anClients: { id: string; label: string }[];
}

function ConvertForm({
  lead,
  scope,
  canRegisterPatients,
  onDone,
  onCancel,
}: {
  lead: Lead;
  scope: LeadsScope;
  canRegisterPatients: boolean;
  onDone: (message: string) => void;
  onCancel: () => void;
}) {
  const forAnGroup = scope === "AN_GROUP" || (scope === "ALL" && lead.business === "AN_GROUP");
  const [options, setOptions] = useState<LinkOptions | null>(null);
  const [pick, setPick] = useState("");
  const [clientType, setClientType] = useState(lead.organization ? "COMPANY" : "HOME");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getJson("/api/marketing/leads/link-options")
      .then((j: LinkOptions) => !cancelled && setOptions(j))
      .catch(() => !cancelled && setError("Couldn't load the list."));
    return () => {
      cancelled = true;
    };
  }, []);

  async function send(body: Record<string, string>, text: string) {
    setSaving(true);
    setError(null);
    const { ok, json } = await sendJson(`/api/marketing/leads/${lead.id}/convert`, "POST", body);
    setSaving(false);
    if (!ok) {
      setError(json.error ?? "Couldn't save.");
      return;
    }
    onDone(text);
  }

  const list = forAnGroup ? options?.anClients : options?.patients;
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-green-100 bg-white p-3 text-sm">
      <p className="font-semibold text-zinc-900">
        {forAnGroup ? `${lead.name} became an AN Group client` : `${lead.name} became a patient`}
      </p>
      {forAnGroup && (
        <div className="flex flex-wrap items-end gap-2">
          <div>
            <label className={labelClass} htmlFor={`cv-type-${lead.id}`}>Add them to Cleaning Clients as</label>
            <select id={`cv-type-${lead.id}`} value={clientType} onChange={(e) => setClientType(e.target.value)} className={inputClass}>
              <option value="HOME">Home</option>
              <option value="OFFICE">Office</option>
              <option value="COMPANY">Company</option>
              <option value="INSTITUTION">Institution</option>
              <option value="OTHER">Other</option>
            </select>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={() => send({ kind: "new_an_client", clientType }, `${lead.name} was added to Cleaning Clients.`)}
            className={primaryBtn}
          >
            Add as new client
          </button>
        </div>
      )}
      {!forAnGroup && canRegisterPatients && (
        <div>
          <Link href={`/patients/new?lead=${lead.id}`} className={`inline-block ${primaryBtn}`}>
            Register as new patient
          </Link>
          <p className="mt-1 text-xs text-zinc-500">Opens the patient form with their name and number filled in.</p>
        </div>
      )}
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-[16rem] flex-1 sm:max-w-sm">
          <label className={labelClass} htmlFor={`cv-pick-${lead.id}`}>
            {forAnGroup ? "Or: they are already in Cleaning Clients" : "Already registered? Pick the patient"}
          </label>
          <select id={`cv-pick-${lead.id}`} value={pick} onChange={(e) => setPick(e.target.value)} className={inputClass} disabled={!options}>
            <option value="">{options ? "Choose..." : "Loading..."}</option>
            {(list ?? []).map((o) => (
              <option key={o.id} value={o.id}>{o.label}</option>
            ))}
          </select>
        </div>
        <button
          type="button"
          disabled={saving || !pick}
          onClick={() =>
            send(
              forAnGroup ? { kind: "an_client", anClientId: pick } : { kind: "patient", patientId: pick },
              forAnGroup ? `${lead.name} is marked as an AN Group client.` : `${lead.name} is marked as a patient.`
            )
          }
          className={secondaryBtn}
        >
          Link
        </button>
        <button type="button" onClick={onCancel} className={secondaryBtn}>Cancel</button>
      </div>
      {!forAnGroup && !canRegisterPatients && (
        <p className="text-xs text-zinc-500">An Admin or the Chief C.O registers new patients. Once registered, link them here.</p>
      )}
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-red-700">{error}</p>}
    </div>
  );
}
