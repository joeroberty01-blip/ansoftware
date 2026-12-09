"use client";

import { useEffect, useMemo, useRef, useState } from "react";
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

const EMPTY: FormState = {
  name: "",
  organization: "",
  phone: "",
  email: "",
  location: "",
  business: "AFYA_NYUMBANI",
  interest: "",
  source: "FACEBOOK",
  status: "NEW",
  nextFollowUp: "",
  lastContact: "",
  notes: "",
};

const CLOSED = ["CONVERTED", "NOT_INTERESTED"];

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

function FollowUp({ lead }: { lead: Lead }) {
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

export function LeadsView({ isAdmin }: { isAdmin: boolean; userId: string }) {
  const [leads, setLeads] = useState<Lead[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [form, setForm] = useState<FormState | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [filter, setFilter] = useState("OPEN");
  const [search, setSearch] = useState("");
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    let cancelled = false;
    getJson("/api/marketing/leads")
      .then((j: { leads: Lead[] }) => !cancelled && setLeads(j.leads))
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, []);

  const reload = () =>
    getJson("/api/marketing/leads")
      .then((j: { leads: Lead[] }) => setLeads(j.leads))
      .catch(() => setFailed(true));

  const open = (state: FormState, id: string | null) => {
    setForm(state);
    setEditingId(id);
    setFormError(null);
    setMessage(null);
    requestAnimationFrame(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  const field =
    (k: keyof FormState) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      setForm((f) => (f ? { ...f, [k]: e.target.value } : f));

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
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

  const today = todayIso();
  const month = today.slice(0, 7);
  const stats = useMemo(() => {
    const all = leads ?? [];
    const openLeads = all.filter((l) => !CLOSED.includes(l.status));
    return {
      open: openLeads.length,
      due: openLeads.filter((l) => l.next_follow_up && l.next_follow_up.slice(0, 10) <= today).length,
      converted: all.filter((l) => l.status === "CONVERTED" && l.updated_at.slice(0, 7) === month).length,
      newThisMonth: all.filter((l) => l.created_at.slice(0, 7) === month).length,
    };
  }, [leads, today, month]);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (leads ?? []).filter((l) => {
      if (filter === "OPEN" && CLOSED.includes(l.status)) return false;
      if (filter === "DUE" && (CLOSED.includes(l.status) || !l.next_follow_up || l.next_follow_up.slice(0, 10) > today)) return false;
      if (!["OPEN", "DUE", "ALL"].includes(filter) && l.status !== filter) return false;
      if (!q) return true;
      return [l.name, l.organization, l.phone, l.location, l.interest]
        .filter(Boolean)
        .some((v) => (v as string).toLowerCase().includes(q));
    });
  }, [leads, filter, search, today]);

  const csvRows = shown.map((l) => ({
    ...l,
    business: BUSINESS_LABEL[l.business],
    source: LEAD_SOURCE_LABEL[l.source],
    status: LEAD_STATUS_META[l.status].label,
  }));

  return (
    <div className="flex flex-col gap-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900">Leads</h1>
          <p className="text-sm text-zinc-500">
            People and organisations who may become clients of Afya Nyumbani or AN Group, and when to follow up.
            {isAdmin ? "" : " The Admins see this list too."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <button type="button" onClick={() => open({ ...EMPTY, lastContact: today }, null)} className={primaryBtn}>
            + Add Lead
          </button>
          <ListToolbar
            filename="marketing-leads"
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
              { key: "notes", label: "Notes" },
            ]}
            rows={csvRows}
          />
        </div>
      </div>

      {message && <p className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800">{message}</p>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Open leads" value={leads ? String(stats.open) : "..."} />
        <StatCard label="Follow up today or overdue" value={leads ? String(stats.due) : "..."} tone={stats.due ? "warn" : "plain"} />
        <StatCard label="New this month" value={leads ? String(stats.newThisMonth) : "..."} />
        <StatCard label="Became clients this month" value={leads ? String(stats.converted) : "..."} tone={stats.converted ? "good" : "plain"} />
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
              <label className={labelClass} htmlFor="ld-org">Organisation (optional)</label>
              <input id="ld-org" value={form.organization} onChange={field("organization")} className={inputClass} />
            </div>
            <div>
              <label className={labelClass} htmlFor="ld-phone">Phone (optional)</label>
              <input id="ld-phone" type="tel" value={form.phone} onChange={field("phone")} className={inputClass} />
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
              <input id="ld-interest" value={form.interest} onChange={field("interest")} className={inputClass} placeholder="e.g. Elderly care, office cleaning" />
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
                {Object.entries(LEAD_STATUS_META).map(([v, m]) => (
                  <option key={v} value={v}>{m.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass} htmlFor="ld-last">Last contact (optional)</label>
              <input id="ld-last" type="date" value={form.lastContact} onChange={field("lastContact")} className={inputClass} />
            </div>
            <div>
              <label className={labelClass} htmlFor="ld-next">Next follow-up (optional)</label>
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
            <option value="OPEN">Open leads</option>
            <option value="DUE">Follow up today or overdue</option>
            <option value="ALL">All leads</option>
            {Object.entries(LEAD_STATUS_META).map(([v, m]) => (
              <option key={v} value={v}>{m.label}</option>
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
          <p className="py-6 text-center text-sm text-zinc-500">
            {leads.length === 0 ? "No leads recorded yet." : "No leads match this filter."}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-zinc-200 text-xs text-zinc-500">
                  <th className="min-w-[12rem] py-2 pr-4">Lead</th>
                  <th className="py-2 pr-4">Contact</th>
                  <th className="py-2 pr-4">Interested in</th>
                  <th className="py-2 pr-4">Source</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 pr-4">Next follow-up</th>
                  <th className="py-2 print:hidden" />
                </tr>
              </thead>
              <tbody>
                {shown.map((l) => (
                  <tr key={l.id} className="border-b border-zinc-100 align-top">
                    <td className="py-2 pr-4">
                      <p className="font-medium text-zinc-900">{l.name}</p>
                      <p className="text-xs text-zinc-500">
                        {[l.organization, l.location].filter(Boolean).join(" · ") || "—"}
                      </p>
                      {l.notes && <p className="mt-0.5 line-clamp-2 text-xs text-zinc-500">{l.notes}</p>}
                    </td>
                    <td className="py-2 pr-4 text-xs">
                      {l.phone && (
                        <a href={`tel:${l.phone}`} className="block text-blue-700 hover:underline">{l.phone}</a>
                      )}
                      {l.email && <p className="text-zinc-600">{l.email}</p>}
                      {!l.phone && !l.email && "—"}
                    </td>
                    <td className="py-2 pr-4">
                      <p>{l.interest ?? "—"}</p>
                      <p className="text-xs text-zinc-500">{BUSINESS_LABEL[l.business]}</p>
                    </td>
                    <td className="py-2 pr-4 whitespace-nowrap">{LEAD_SOURCE_LABEL[l.source]}</td>
                    <td className="py-2 pr-4 whitespace-nowrap">
                      <Badge meta={LEAD_STATUS_META[l.status]} />
                      {l.last_contact && <p className="mt-1 text-xs text-zinc-500">Last: {fmtDate(l.last_contact)}</p>}
                    </td>
                    <td className="py-2 pr-4 whitespace-nowrap"><FollowUp lead={l} /></td>
                    <td className="py-2 print:hidden">
                      <button type="button" onClick={() => open(toForm(l), l.id)} className={smallBtn}>Edit</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
