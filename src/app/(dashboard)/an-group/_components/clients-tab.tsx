"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ListToolbar } from "../../_components/list-toolbar";
import type { Tender } from "./tenders-tab";
import {
  StatCard,
  cardClass,
  fmtDate,
  getJson,
  inputClass,
  labelClass,
  money,
  primaryBtn,
  secondaryBtn,
  sendJson,
  smallBtn,
} from "./ui";

type ClientStatus = "PROSPECT" | "ACTIVE" | "PAUSED" | "ENDED";

export interface AnClient {
  id: string;
  name: string;
  client_type: string;
  contact_person: string | null;
  phone: string | null;
  email: string | null;
  location: string | null;
  services: string | null;
  billing: string;
  rate: string | null;
  start_date: string | null;
  end_date: string | null;
  status: ClientStatus;
  tender_id: string | null;
  tender_title: string | null;
  notes: string | null;
  /** null for the Marketing Officer: what clients paid is company money. */
  income_total: string | null;
  last_payment: string | null;
}

const TYPE_LABEL: Record<string, string> = {
  HOME: "Home",
  OFFICE: "Office",
  COMPANY: "Company",
  INSTITUTION: "Institution",
  OTHER: "Other",
};
const BILLING_LABEL: Record<string, string> = {
  PER_VISIT: "per visit",
  WEEKLY: "per week",
  MONTHLY: "per month",
  ONE_OFF: "one-off job",
  CONTRACT: "whole contract",
};
const STATUS_META: Record<ClientStatus, { label: string; cls: string }> = {
  PROSPECT: { label: "Prospect", cls: "bg-blue-100 text-blue-800" },
  ACTIVE: { label: "Active", cls: "bg-green-100 text-green-800" },
  PAUSED: { label: "Paused", cls: "bg-amber-100 text-amber-800" },
  ENDED: { label: "Ended", cls: "bg-zinc-100 text-zinc-500" },
};

interface FormState {
  name: string;
  clientType: string;
  contactPerson: string;
  phone: string;
  email: string;
  location: string;
  services: string;
  billing: string;
  rate: string;
  startDate: string;
  endDate: string;
  status: ClientStatus;
  tenderId: string;
  notes: string;
}

const EMPTY: FormState = {
  name: "",
  clientType: "COMPANY",
  contactPerson: "",
  phone: "",
  email: "",
  location: "",
  services: "",
  billing: "MONTHLY",
  rate: "",
  startDate: "",
  endDate: "",
  status: "ACTIVE",
  tenderId: "",
  notes: "",
};

function toForm(c: AnClient): FormState {
  return {
    name: c.name,
    clientType: c.client_type,
    contactPerson: c.contact_person ?? "",
    phone: c.phone ?? "",
    email: c.email ?? "",
    location: c.location ?? "",
    services: c.services ?? "",
    billing: c.billing,
    rate: c.rate ?? "",
    startDate: c.start_date ?? "",
    endDate: c.end_date ?? "",
    status: c.status,
    tenderId: c.tender_id ?? "",
    notes: c.notes ?? "",
  };
}

export function ClientsTab({ isAdmin }: { isAdmin: boolean }) {
  const [clients, setClients] = useState<AnClient[] | null>(null);
  const [wonTenders, setWonTenders] = useState<Tender[]>([]);
  const [loadError, setLoadError] = useState(false);
  const [form, setForm] = useState<FormState | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [statusFilter, setStatusFilter] = useState<"CURRENT" | "ALL" | ClientStatus>("CURRENT");
  const [search, setSearch] = useState("");
  const formRef = useRef<HTMLFormElement>(null);

  const reload = useCallback(
    () => getJson("/api/an-group/clients").then((j) => setClients(j.clients)),
    []
  );

  useEffect(() => {
    let cancelled = false;
    Promise.all([getJson("/api/an-group/clients"), getJson("/api/an-group/tenders")])
      .then(([c, t]) => {
        if (cancelled) return;
        setClients(c.clients);
        setWonTenders((t.tenders as Tender[]).filter((x) => x.status === "WON"));
      })
      .catch(() => !cancelled && setLoadError(true));
    return () => {
      cancelled = true;
    };
  }, []);

  const openForm = (state: FormState, id: string | null) => {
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
      editingId ? `/api/an-group/clients/${editingId}` : "/api/an-group/clients",
      editingId ? "PATCH" : "POST",
      form
    );
    setSaving(false);
    if (!ok) {
      setFormError(json.error ?? "Couldn't save the client.");
      return;
    }
    setMessage(editingId ? "Client updated." : "Client added.");
    setForm(null);
    setEditingId(null);
    await reload().catch(() => setLoadError(true));
  }

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (clients ?? []).filter((c) => {
      if (statusFilter === "CURRENT" && c.status === "ENDED") return false;
      if (statusFilter !== "CURRENT" && statusFilter !== "ALL" && c.status !== statusFilter) return false;
      if (!q) return true;
      return [c.name, c.contact_person, c.location, c.services, c.phone]
        .filter(Boolean)
        .some((v) => (v as string).toLowerCase().includes(q));
    });
  }, [clients, statusFilter, search]);

  const active = (clients ?? []).filter((c) => c.status === "ACTIVE");
  const monthly = active
    .filter((c) => c.billing === "MONTHLY")
    .reduce((s, c) => s + Number(c.rate ?? 0), 0);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-zinc-500">Cleaning clients: who we serve, what we do and what we charge.</p>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <button type="button" onClick={() => openForm({ ...EMPTY }, null)} className={primaryBtn}>
            + Add Client
          </button>
          <ListToolbar
            filename="an-group-clients"
            columns={[
              { key: "name", label: "Client" },
              { key: "client_type", label: "Type" },
              { key: "contact_person", label: "Contact" },
              { key: "phone", label: "Phone" },
              { key: "location", label: "Location" },
              { key: "services", label: "Services" },
              { key: "rate", label: "Rate" },
              { key: "billing", label: "Billing" },
              { key: "status", label: "Status" },
              { key: "start_date", label: "Start" },
              ...(isAdmin ? [{ key: "income_total", label: "Total Received" }] : []),
            ]}
            rows={shown}
          />
        </div>
      </div>

      {message && <p className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800">{message}</p>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <StatCard label="Active clients" value={clients ? String(active.length) : "..."} />
        {isAdmin && <StatCard label="Monthly contracts (active)" value={clients ? money(monthly) : "..."} />}
        <StatCard
          label="Prospects"
          value={clients ? String((clients ?? []).filter((c) => c.status === "PROSPECT").length) : "..."}
        />
      </div>

      {form && (
        <form ref={formRef} onSubmit={onSubmit} noValidate className={`scroll-mt-20 ${cardClass} print:hidden`}>
          <h2 className="mb-3 text-sm font-semibold text-zinc-900">{editingId ? "Edit Client" : "Add Client"}</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div className="sm:col-span-2">
              <label className={labelClass} htmlFor="cl-name">Client name</label>
              <input id="cl-name" value={form.name} onChange={field("name")} className={inputClass} />
            </div>
            <div>
              <label className={labelClass} htmlFor="cl-type">Type</label>
              <select id="cl-type" value={form.clientType} onChange={field("clientType")} className={inputClass}>
                {Object.entries(TYPE_LABEL).map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass} htmlFor="cl-contact">Contact person (optional)</label>
              <input id="cl-contact" value={form.contactPerson} onChange={field("contactPerson")} className={inputClass} />
            </div>
            <div>
              <label className={labelClass} htmlFor="cl-phone">Phone (optional)</label>
              <input id="cl-phone" value={form.phone} onChange={field("phone")} className={inputClass} />
            </div>
            <div>
              <label className={labelClass} htmlFor="cl-email">Email (optional)</label>
              <input id="cl-email" type="email" value={form.email} onChange={field("email")} className={inputClass} />
            </div>
            <div>
              <label className={labelClass} htmlFor="cl-location">Location (optional)</label>
              <input id="cl-location" value={form.location} onChange={field("location")} className={inputClass} />
            </div>
            <div className="sm:col-span-2">
              <label className={labelClass} htmlFor="cl-services">Services (optional)</label>
              <input id="cl-services" value={form.services} onChange={field("services")} className={inputClass} placeholder="e.g. Office cleaning Mon–Fri, fumigation monthly" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className={labelClass} htmlFor="cl-rate">Rate (TZS)</label>
                <input id="cl-rate" inputMode="decimal" value={form.rate} onChange={field("rate")} className={inputClass} />
              </div>
              <div>
                <label className={labelClass} htmlFor="cl-billing">Charged</label>
                <select id="cl-billing" value={form.billing} onChange={field("billing")} className={inputClass}>
                  {Object.entries(BILLING_LABEL).map(([v, l]) => (
                    <option key={v} value={v}>{l}</option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className={labelClass} htmlFor="cl-start">Start date (optional)</label>
              <input id="cl-start" type="date" value={form.startDate} onChange={field("startDate")} className={inputClass} />
            </div>
            <div>
              <label className={labelClass} htmlFor="cl-end">Contract end (optional)</label>
              <input id="cl-end" type="date" value={form.endDate} onChange={field("endDate")} className={inputClass} />
            </div>
            <div>
              <label className={labelClass} htmlFor="cl-status">Status</label>
              <select id="cl-status" value={form.status} onChange={field("status")} className={inputClass}>
                {(Object.keys(STATUS_META) as ClientStatus[]).map((s) => (
                  <option key={s} value={s}>{STATUS_META[s].label}</option>
                ))}
              </select>
            </div>
            {wonTenders.length > 0 && (
              <div>
                <label className={labelClass} htmlFor="cl-tender">Won through tender (optional)</label>
                <select id="cl-tender" value={form.tenderId} onChange={field("tenderId")} className={inputClass}>
                  <option value="">-- none --</option>
                  {wonTenders.map((t) => (
                    <option key={t.id} value={t.id}>{t.title}</option>
                  ))}
                </select>
              </div>
            )}
            <div className="sm:col-span-2 lg:col-span-3">
              <label className={labelClass} htmlFor="cl-notes">Notes (optional)</label>
              <textarea id="cl-notes" rows={2} value={form.notes} onChange={field("notes")} className={inputClass} />
            </div>
          </div>
          {formError && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{formError}</p>}
          <div className="mt-4 flex gap-2">
            <button type="submit" disabled={saving} className={primaryBtn}>
              {saving ? "Saving..." : editingId ? "Save Changes" : "Save Client"}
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
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
            className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm"
            aria-label="Filter clients by status"
          >
            <option value="CURRENT">Current (not ended)</option>
            <option value="ALL">All clients</option>
            {(Object.keys(STATUS_META) as ClientStatus[]).map((s) => (
              <option key={s} value={s}>{STATUS_META[s].label}</option>
            ))}
          </select>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, contact, location..."
            aria-label="Search clients"
            className="min-w-0 flex-1 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm sm:max-w-xs"
          />
        </div>
        {loadError ? (
          <p className="text-sm text-red-600">Couldn&apos;t load clients.</p>
        ) : !clients ? (
          <p className="text-sm text-zinc-500">Loading...</p>
        ) : shown.length === 0 ? (
          <p className="py-6 text-center text-sm text-zinc-500">
            {clients.length === 0 ? "No cleaning clients yet." : "No clients match this filter."}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-zinc-200 text-xs text-zinc-500">
                  <th className="py-2 pr-4">Client</th>
                  <th className="py-2 pr-4">Contact</th>
                  <th className="py-2 pr-4">Services</th>
                  <th className="py-2 pr-4">Rate</th>
                  {isAdmin && <th className="py-2 pr-4">Received so far</th>}
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 print:hidden" />
                </tr>
              </thead>
              <tbody>
                {shown.map((c) => (
                  <tr key={c.id} className="border-b border-zinc-100 align-top">
                    <td className="py-2 pr-4">
                      <p className="font-medium text-zinc-900">{c.name}</p>
                      <p className="text-xs text-zinc-500">
                        {[TYPE_LABEL[c.client_type], c.location].filter(Boolean).join(" · ")}
                      </p>
                      {c.tender_title && <p className="text-xs text-green-700">Tender: {c.tender_title}</p>}
                    </td>
                    <td className="py-2 pr-4">
                      {c.contact_person ?? "—"}
                      {c.phone && <p className="text-xs text-zinc-500">{c.phone}</p>}
                    </td>
                    <td className="py-2 pr-4 text-xs text-zinc-600">{c.services ?? "—"}</td>
                    <td className="py-2 pr-4 whitespace-nowrap">
                      {money(c.rate)}
                      <p className="text-xs text-zinc-500">{BILLING_LABEL[c.billing]}</p>
                    </td>
                    {isAdmin && (
                      <td className="py-2 pr-4 whitespace-nowrap">
                        {money(c.income_total)}
                        {c.last_payment && <p className="text-xs text-zinc-500">Last: {fmtDate(c.last_payment)}</p>}
                      </td>
                    )}
                    <td className="py-2 pr-4 whitespace-nowrap">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_META[c.status].cls}`}>
                        {STATUS_META[c.status].label}
                      </span>
                      {c.end_date && <p className="mt-1 text-xs text-zinc-500">Ends {fmtDate(c.end_date)}</p>}
                    </td>
                    <td className="py-2 print:hidden">
                      <button type="button" onClick={() => openForm(toForm(c), c.id)} className={smallBtn}>
                        Edit
                      </button>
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
