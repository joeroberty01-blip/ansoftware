"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ListToolbar } from "../../_components/list-toolbar";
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
  todayIso,
} from "./ui";

type Delivery = "NOT_DELIVERED" | "PARTLY_DELIVERED" | "DELIVERED";
type Payment = "UNPAID" | "PARTLY_PAID" | "PAID";

const DELIVERY_META: Record<Delivery, { label: string; cls: string }> = {
  NOT_DELIVERED: { label: "Not delivered", cls: "bg-amber-100 text-amber-800" },
  PARTLY_DELIVERED: { label: "Partly delivered", cls: "bg-amber-100 text-amber-800" },
  DELIVERED: { label: "Delivered", cls: "bg-green-100 text-green-800" },
};
const PAYMENT_META: Record<Payment, { label: string; cls: string }> = {
  UNPAID: { label: "Unpaid", cls: "bg-red-100 text-red-700" },
  PARTLY_PAID: { label: "Partly paid", cls: "bg-amber-100 text-amber-800" },
  PAID: { label: "Paid", cls: "bg-green-100 text-green-800" },
};

interface ItemRow {
  id: string;
  line_no: number;
  item: string;
  unit: string | null;
  quantity: string;
  unit_price: string;
  total: string;
  remark: string | null;
}

interface ItemLine {
  item: string;
  unit: string;
  quantity: string;
  unitPrice: string;
  remark: string;
}
const EMPTY_LINE: ItemLine = { item: "", unit: "", quantity: "", unitPrice: "", remark: "" };
const num = (v: string) => Number(v.replace(/[,\s]/g, "")) || 0;
const qty = (v: string) => Number(v).toLocaleString("en-US", { maximumFractionDigits: 2 });

type Status = "IDENTIFIED" | "PREPARING" | "SUBMITTED" | "WON" | "LOST" | "NOT_BIDDING" | "CANCELLED";

export interface Tender {
  id: string;
  tender_number: string | null;
  title: string;
  procuring_entity: string;
  category: string | null;
  source: string | null;
  published_date: string | null;
  deadline_date: string | null;
  deadline_time: string | null;
  tender_security: string | null;
  bid_amount: string | null;
  contract_value: string | null;
  status: Status;
  delivery_status: Delivery | null;
  payment_status: Payment | null;
  item_count: number;
  items_total: string | null;
  submitted_at: string | null;
  result_date: string | null;
  responsible_user_id: string | null;
  responsible_name: string | null;
  contact: string | null;
  notes: string | null;
  updated_at: string;
}

export const TENDER_STATUS_META: Record<Status, { label: string; cls: string }> = {
  IDENTIFIED: { label: "Identified", cls: "bg-zinc-100 text-zinc-700" },
  PREPARING: { label: "Preparing", cls: "bg-amber-100 text-amber-800" },
  SUBMITTED: { label: "Submitted", cls: "bg-blue-100 text-blue-800" },
  WON: { label: "Accepted", cls: "bg-green-100 text-green-800" },
  LOST: { label: "Lost", cls: "bg-red-100 text-red-700" },
  NOT_BIDDING: { label: "Not bidding", cls: "bg-zinc-100 text-zinc-500" },
  CANCELLED: { label: "Cancelled", cls: "bg-zinc-100 text-zinc-500" },
};
const STATUSES = Object.keys(TENDER_STATUS_META) as Status[];
const OPEN: Status[] = ["IDENTIFIED", "PREPARING"];
const ACTIVE: Status[] = ["IDENTIFIED", "PREPARING", "SUBMITTED"];
/** Still needs work: not yet decided, or accepted but not delivered or not paid. */
const inProgress = (t: Tender) =>
  ACTIVE.includes(t.status) || (t.status === "WON" && (t.delivery_status !== "DELIVERED" || t.payment_status !== "PAID"));

interface FormState {
  tenderNumber: string;
  title: string;
  procuringEntity: string;
  category: string;
  source: string;
  publishedDate: string;
  deadlineDate: string;
  deadlineTime: string;
  tenderSecurity: string;
  bidAmount: string;
  contractValue: string;
  status: Status;
  deliveryStatus: Delivery | "";
  paymentStatus: Payment | "";
  items: ItemLine[];
  /** False while an edited tender's items haven't loaded: then they're left as they are. */
  itemsLoaded: boolean;
  submittedAt: string;
  resultDate: string;
  responsibleUserId: string;
  contact: string;
  notes: string;
}

const EMPTY: FormState = {
  tenderNumber: "",
  title: "",
  procuringEntity: "",
  category: "",
  source: "",
  publishedDate: "",
  deadlineDate: "",
  deadlineTime: "",
  tenderSecurity: "",
  bidAmount: "",
  contractValue: "",
  status: "IDENTIFIED",
  deliveryStatus: "",
  paymentStatus: "",
  items: [],
  itemsLoaded: true,
  submittedAt: "",
  resultDate: "",
  responsibleUserId: "",
  contact: "",
  notes: "",
};

function toForm(t: Tender): FormState {
  return {
    tenderNumber: t.tender_number ?? "",
    title: t.title,
    procuringEntity: t.procuring_entity,
    category: t.category ?? "",
    source: t.source ?? "",
    publishedDate: t.published_date ?? "",
    deadlineDate: t.deadline_date ?? "",
    deadlineTime: t.deadline_time ?? "",
    tenderSecurity: t.tender_security ?? "",
    bidAmount: t.bid_amount ?? "",
    contractValue: t.contract_value ?? "",
    status: t.status,
    deliveryStatus: t.delivery_status ?? "",
    paymentStatus: t.payment_status ?? "",
    items: [],
    itemsLoaded: t.item_count === 0,
    submittedAt: t.submitted_at ?? "",
    resultDate: t.result_date ?? "",
    responsibleUserId: t.responsible_user_id ?? "",
    contact: t.contact ?? "",
    notes: t.notes ?? "",
  };
}

export function daysLeft(deadline: string | null): number | null {
  if (!deadline) return null;
  const a = Date.parse(`${todayIso()}T00:00:00Z`);
  const b = Date.parse(`${deadline}T00:00:00Z`);
  return Math.round((b - a) / 86400000);
}

export function DeadlineBadge({ status, deadline }: { status: Status | null; deadline: string | null }) {
  if (status && !OPEN.includes(status)) return null;
  const d = daysLeft(deadline);
  if (d == null) return null;
  const [text, cls] =
    d < 0
      ? ["Deadline passed", "bg-red-100 text-red-700"]
      : d === 0
        ? ["Closes today", "bg-red-100 text-red-700"]
        : d <= 7
          ? [`${d} day${d === 1 ? "" : "s"} left`, "bg-amber-100 text-amber-800"]
          : [`${d} days left`, "bg-zinc-100 text-zinc-600"];
  return <span className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-medium ${cls}`}>{text}</span>;
}

export function TendersTab() {
  const [tenders, setTenders] = useState<Tender[] | null>(null);
  const [people, setPeople] = useState<{ id: string; full_name: string }[]>([]);
  const [loadError, setLoadError] = useState(false);
  const [form, setForm] = useState<FormState | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [statusFilter, setStatusFilter] = useState<"ACTIVE" | "ALL" | Status>("ACTIVE");
  const [search, setSearch] = useState("");
  const formRef = useRef<HTMLFormElement>(null);
  const [expanded, setExpanded] = useState<Record<string, ItemRow[] | "loading" | "error">>({});

  const toggleItems = (id: string) => {
    if (expanded[id]) {
      setExpanded((e) => {
        const next = { ...e };
        delete next[id];
        return next;
      });
      return;
    }
    setExpanded((e) => ({ ...e, [id]: "loading" }));
    getJson(`/api/an-group/tenders/${id}`)
      .then((json: { items: ItemRow[] }) => setExpanded((e) => ({ ...e, [id]: json.items })))
      .catch(() => setExpanded((e) => ({ ...e, [id]: "error" })));
  };

  const editTender = (t: Tender) => {
    openForm(toForm(t), t.id);
    if (t.item_count === 0) return;
    getJson(`/api/an-group/tenders/${t.id}`)
      .then((json: { items: ItemRow[] }) =>
        setForm((f) =>
          f
            ? {
                ...f,
                itemsLoaded: true,
                items: json.items.map((i) => ({
                  item: i.item,
                  unit: i.unit ?? "",
                  quantity: String(Number(i.quantity)),
                  unitPrice: String(Number(i.unit_price)),
                  remark: i.remark ?? "",
                })),
              }
            : f
        )
      )
      .catch(() => setFormError("Couldn't load this tender's items. You can still save the other details."));
  };

  const apply = (json: { tenders: Tender[]; people: { id: string; full_name: string }[] }) => {
    setTenders(json.tenders);
    setPeople(json.people);
  };

  const reload = useCallback(() => getJson("/api/an-group/tenders").then(apply), []);

  useEffect(() => {
    let cancelled = false;
    getJson("/api/an-group/tenders")
      .then((json) => !cancelled && apply(json))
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

  const set = (patch: Partial<FormState>) => setForm((f) => (f ? { ...f, ...patch } : f));
  const setLine = (i: number, patch: Partial<ItemLine>) =>
    setForm((f) => (f ? { ...f, items: f.items.map((l, j) => (j === i ? { ...l, ...patch } : l)) } : f));
  const itemsTotal = (form?.items ?? []).reduce((sum, l) => sum + num(l.quantity) * num(l.unitPrice), 0);

  const field =
    (k: keyof FormState) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      set({ [k]: e.target.value } as Partial<FormState>);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    setFormError(null);
    const { ok, json } = await sendJson(
      editingId ? `/api/an-group/tenders/${editingId}` : "/api/an-group/tenders",
      editingId ? "PATCH" : "POST",
      {
        ...form,
        itemsLoaded: undefined,
        // Blank lines are dropped; while the items haven't loaded they're left alone.
        items: form.itemsLoaded
          ? form.items.filter((l) => l.item.trim() || l.quantity.trim() || l.unitPrice.trim())
          : undefined,
      }
    );
    setSaving(false);
    if (!ok) {
      setFormError(json.error ?? "Couldn't save the tender.");
      return;
    }
    setMessage(editingId ? "Tender updated." : "Tender recorded.");
    setForm(null);
    setEditingId(null);
    await reload().catch(() => setLoadError(true));
  }

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (tenders ?? []).filter((t) => {
      if (statusFilter === "ACTIVE" && !inProgress(t)) return false;
      if (statusFilter !== "ACTIVE" && statusFilter !== "ALL" && t.status !== statusFilter) return false;
      if (!q) return true;
      return [t.title, t.procuring_entity, t.tender_number, t.category]
        .filter(Boolean)
        .some((v) => (v as string).toLowerCase().includes(q));
    });
  }, [tenders, statusFilter, search]);

  const stats = useMemo(() => {
    const all = tenders ?? [];
    const year = todayIso().slice(0, 4);
    const won = all.filter((t) => t.status === "WON" && (t.result_date ?? t.updated_at).startsWith(year));
    const accepted = all.filter((t) => t.status === "WON");
    return {
      open: all.filter((t) => OPEN.includes(t.status)).length,
      closingSoon: all.filter((t) => {
        const d = daysLeft(t.deadline_date);
        return OPEN.includes(t.status) && d != null && d >= 0 && d <= 7;
      }).length,
      submitted: all.filter((t) => t.status === "SUBMITTED").length,
      wonCount: won.length,
      wonValue: won.reduce((s, t) => s + Number(t.contract_value ?? 0), 0),
      notDelivered: accepted.filter((t) => t.delivery_status !== "DELIVERED"),
      unpaid: accepted.filter((t) => t.payment_status !== "PAID"),
      year,
    };
  }, [tenders]);

  const csvRows = shown.map((t) => ({
    ...t,
    status: TENDER_STATUS_META[t.status].label,
    delivery: t.delivery_status ? DELIVERY_META[t.delivery_status].label : "",
    payment: t.payment_status ? PAYMENT_META[t.payment_status].label : "",
    deadline: [t.deadline_date, t.deadline_time].filter(Boolean).join(" "),
  }));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-zinc-500">Every tender we find, prepare, submit, win or lose.</p>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <button type="button" onClick={() => openForm({ ...EMPTY }, null)} className={primaryBtn}>
            + Record Tender
          </button>
          <ListToolbar
            filename="an-group-tenders"
            columns={[
              { key: "tender_number", label: "Tender No" },
              { key: "title", label: "Title" },
              { key: "procuring_entity", label: "Issued by" },
              { key: "category", label: "Category" },
              { key: "deadline", label: "Deadline" },
              { key: "tender_security", label: "Tender Security" },
              { key: "bid_amount", label: "Our Bid" },
              { key: "status", label: "Status" },
              { key: "submitted_at", label: "Submitted" },
              { key: "contract_value", label: "Contract Value" },
              { key: "delivery", label: "Delivery" },
              { key: "payment", label: "Payment" },
              { key: "item_count", label: "Items" },
              { key: "responsible_name", label: "In Charge" },
              { key: "notes", label: "Notes" },
            ]}
            rows={csvRows}
          />
        </div>
      </div>

      {message && <p className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800">{message}</p>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <StatCard
          label="Accepted, not delivered yet"
          value={tenders ? String(stats.notDelivered.length) : "..."}
          sub={stats.notDelivered.length ? money(sumValue(stats.notDelivered)) : undefined}
          tone={stats.notDelivered.length > 0 ? "warn" : "plain"}
        />
        <StatCard
          label="Accepted, not paid yet"
          value={tenders ? String(stats.unpaid.length) : "..."}
          sub={stats.unpaid.length ? `${money(sumValue(stats.unpaid))} owed to us` : undefined}
          tone={stats.unpaid.length > 0 ? "warn" : "plain"}
        />
        <StatCard label="Open (not yet submitted)" value={tenders ? String(stats.open) : "..."} />
        <StatCard
          label="Closing in 7 days"
          value={tenders ? String(stats.closingSoon) : "..."}
          tone={stats.closingSoon > 0 ? "warn" : "plain"}
        />
        <StatCard label="Submitted, awaiting result" value={tenders ? String(stats.submitted) : "..."} />
        <StatCard
          label={`Accepted in ${stats.year}`}
          value={tenders ? String(stats.wonCount) : "..."}
          sub={stats.wonValue ? money(stats.wonValue) : undefined}
        />
      </div>

      {form && (
        <form ref={formRef} onSubmit={onSubmit} noValidate className={`scroll-mt-20 ${cardClass} print:hidden`}>
          <h2 className="mb-3 text-sm font-semibold text-zinc-900">{editingId ? "Edit Tender" : "Record Tender"}</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div className="sm:col-span-2">
              <label className={labelClass} htmlFor="tn-title">Tender title</label>
              <input id="tn-title" value={form.title} onChange={field("title")} className={inputClass} placeholder="e.g. Cleaning services for head office" />
            </div>
            <div>
              <label className={labelClass} htmlFor="tn-number">Tender number (optional)</label>
              <input id="tn-number" value={form.tenderNumber} onChange={field("tenderNumber")} className={inputClass} />
            </div>
            <div>
              <label className={labelClass} htmlFor="tn-entity">Issued by (procuring entity)</label>
              <input id="tn-entity" value={form.procuringEntity} onChange={field("procuringEntity")} className={inputClass} placeholder="e.g. a hospital, bank, school or ministry" />
            </div>
            <div>
              <label className={labelClass} htmlFor="tn-category">Category (optional)</label>
              <input id="tn-category" value={form.category} onChange={field("category")} className={inputClass} placeholder="e.g. Office cleaning, Fumigation" />
            </div>
            <div>
              <label className={labelClass} htmlFor="tn-source">Where we found it (optional)</label>
              <input id="tn-source" value={form.source} onChange={field("source")} className={inputClass} placeholder="e.g. NeST, newspaper, invitation" />
            </div>
            <div>
              <label className={labelClass} htmlFor="tn-published">Published date (optional)</label>
              <input id="tn-published" type="date" value={form.publishedDate} onChange={field("publishedDate")} className={inputClass} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className={labelClass} htmlFor="tn-deadline">Deadline</label>
                <input id="tn-deadline" type="date" value={form.deadlineDate} onChange={field("deadlineDate")} className={inputClass} />
              </div>
              <div>
                <label className={labelClass} htmlFor="tn-deadline-time">Time (optional)</label>
                <input id="tn-deadline-time" type="time" value={form.deadlineTime} onChange={field("deadlineTime")} className={inputClass} />
              </div>
            </div>
            <div>
              <label className={labelClass} htmlFor="tn-security">Tender security (TZS, optional)</label>
              <input id="tn-security" inputMode="decimal" value={form.tenderSecurity} onChange={field("tenderSecurity")} className={inputClass} />
            </div>
            <div>
              <label className={labelClass} htmlFor="tn-bid">Our bid amount (TZS, optional)</label>
              <input id="tn-bid" inputMode="decimal" value={form.bidAmount} onChange={field("bidAmount")} className={inputClass} />
            </div>
            <div>
              <label className={labelClass} htmlFor="tn-status">Status</label>
              <select
                id="tn-status"
                value={form.status}
                onChange={(e) => {
                  const status = e.target.value as Status;
                  set({
                    status,
                    submittedAt: status === "SUBMITTED" && !form.submittedAt ? todayIso() : form.submittedAt,
                    resultDate:
                      (status === "WON" || status === "LOST") && !form.resultDate ? todayIso() : form.resultDate,
                    deliveryStatus: status === "WON" && !form.deliveryStatus ? "NOT_DELIVERED" : form.deliveryStatus,
                    paymentStatus: status === "WON" && !form.paymentStatus ? "UNPAID" : form.paymentStatus,
                  });
                }}
                className={inputClass}
              >
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {TENDER_STATUS_META[s].label}
                  </option>
                ))}
              </select>
            </div>
            {(form.status === "SUBMITTED" || form.status === "WON" || form.status === "LOST" || form.submittedAt) && (
              <div>
                <label className={labelClass} htmlFor="tn-submitted">Date submitted</label>
                <input id="tn-submitted" type="date" value={form.submittedAt} onChange={field("submittedAt")} className={inputClass} />
              </div>
            )}
            {(form.status === "WON" || form.status === "LOST") && (
              <div>
                <label className={labelClass} htmlFor="tn-result">Result date</label>
                <input id="tn-result" type="date" value={form.resultDate} onChange={field("resultDate")} className={inputClass} />
              </div>
            )}
            {form.status === "WON" && (
              <>
                <div>
                  <label className={labelClass} htmlFor="tn-contract">Contract value (TZS)</label>
                  <input id="tn-contract" inputMode="decimal" value={form.contractValue} onChange={field("contractValue")} className={inputClass} />
                </div>
                <div>
                  <label className={labelClass} htmlFor="tn-delivery">Delivery</label>
                  <select id="tn-delivery" value={form.deliveryStatus} onChange={field("deliveryStatus")} className={inputClass}>
                    <option value="">-- not recorded --</option>
                    {(Object.keys(DELIVERY_META) as Delivery[]).map((d) => (
                      <option key={d} value={d}>
                        {DELIVERY_META[d].label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelClass} htmlFor="tn-payment">Payment</label>
                  <select id="tn-payment" value={form.paymentStatus} onChange={field("paymentStatus")} className={inputClass}>
                    <option value="">-- not recorded --</option>
                    {(Object.keys(PAYMENT_META) as Payment[]).map((p) => (
                      <option key={p} value={p}>
                        {PAYMENT_META[p].label}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}
            <div>
              <label className={labelClass} htmlFor="tn-owner">Person in charge (optional)</label>
              <select id="tn-owner" value={form.responsibleUserId} onChange={field("responsibleUserId")} className={inputClass}>
                <option value="">-- nobody yet --</option>
                {people.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.full_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass} htmlFor="tn-contact">Their contact person (optional)</label>
              <input id="tn-contact" value={form.contact} onChange={field("contact")} className={inputClass} placeholder="Name, phone or email" />
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <label className={labelClass} htmlFor="tn-notes">Notes (optional)</label>
              <textarea id="tn-notes" rows={3} value={form.notes} onChange={field("notes")} className={inputClass} placeholder="Documents needed, site visit, clarification meeting, why we lost..." />
            </div>
          </div>

          <div className="mt-5">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-zinc-900">Items quoted (proforma)</h3>
              {form.itemsLoaded && form.items.length > 0 && (
                <p className="text-sm text-zinc-700">
                  Total <span className="font-semibold">{money(itemsTotal)}</span>
                  {Math.abs(num(form.bidAmount) - itemsTotal) > 0.005 && (
                    <button type="button" onClick={() => set({ bidAmount: String(itemsTotal) })} className={`ml-2 ${smallBtn}`}>
                      Use as our bid
                    </button>
                  )}
                </p>
              )}
            </div>
            {!form.itemsLoaded ? (
              <p className="text-sm text-zinc-500">Loading items...</p>
            ) : (
              <>
                {form.items.length > 0 && (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[640px] text-left text-sm">
                      <thead>
                        <tr className="text-xs text-zinc-500">
                          <th className="w-8 py-1 pr-2">#</th>
                          <th className="py-1 pr-2">Item</th>
                          <th className="w-24 py-1 pr-2">Unit</th>
                          <th className="w-20 py-1 pr-2">Qty</th>
                          <th className="w-28 py-1 pr-2">Unit price</th>
                          <th className="w-28 py-1 pr-2 text-right">Total</th>
                          <th className="w-28 py-1 pr-2">Remark</th>
                          <th className="w-8 py-1" />
                        </tr>
                      </thead>
                      <tbody>
                        {form.items.map((l, i) => (
                          <tr key={i} className="align-top">
                            <td className="py-1 pr-2 pt-3 text-xs text-zinc-500">{i + 1}</td>
                            <td className="py-1 pr-2">
                              <input aria-label={`Item ${i + 1}`} value={l.item} onChange={(e) => setLine(i, { item: e.target.value })} className={inputClass} />
                            </td>
                            <td className="py-1 pr-2">
                              <input aria-label={`Unit ${i + 1}`} value={l.unit} onChange={(e) => setLine(i, { unit: e.target.value })} className={inputClass} placeholder="Pcs" />
                            </td>
                            <td className="py-1 pr-2">
                              <input aria-label={`Quantity ${i + 1}`} inputMode="decimal" value={l.quantity} onChange={(e) => setLine(i, { quantity: e.target.value })} className={inputClass} />
                            </td>
                            <td className="py-1 pr-2">
                              <input aria-label={`Unit price ${i + 1}`} inputMode="decimal" value={l.unitPrice} onChange={(e) => setLine(i, { unitPrice: e.target.value })} className={inputClass} />
                            </td>
                            <td className="py-1 pr-2 pt-3 text-right whitespace-nowrap">{money(num(l.quantity) * num(l.unitPrice))}</td>
                            <td className="py-1 pr-2">
                              <input aria-label={`Remark ${i + 1}`} value={l.remark} onChange={(e) => setLine(i, { remark: e.target.value })} className={inputClass} />
                            </td>
                            <td className="py-1 pt-2">
                              <button
                                type="button"
                                aria-label={`Remove item ${i + 1}`}
                                onClick={() => setForm((f) => (f ? { ...f, items: f.items.filter((_, j) => j !== i) } : f))}
                                className="rounded px-2 py-1 text-zinc-400 hover:bg-red-50 hover:text-red-600"
                              >
                                ×
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setForm((f) => (f ? { ...f, items: [...f.items, { ...EMPTY_LINE }] } : f))}
                  className={`mt-2 ${smallBtn}`}
                >
                  + Add item
                </button>
              </>
            )}
          </div>

          {formError && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{formError}</p>}
          <div className="mt-4 flex gap-2">
            <button type="submit" disabled={saving} className={primaryBtn}>
              {saving ? "Saving..." : editingId ? "Save Changes" : "Save Tender"}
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
            aria-label="Filter tenders by status"
          >
            <option value="ACTIVE">In progress (open, submitted, not delivered or not paid)</option>
            <option value="ALL">All tenders</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {TENDER_STATUS_META[s].label}
              </option>
            ))}
          </select>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search title, number, issuer..."
            aria-label="Search tenders"
            className="min-w-0 flex-1 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm sm:max-w-xs"
          />
          <span className="text-xs text-zinc-500">{tenders ? `${shown.length} of ${tenders.length}` : ""}</span>
        </div>

        {loadError ? (
          <p className="text-sm text-red-600">Couldn&apos;t load tenders.</p>
        ) : !tenders ? (
          <p className="text-sm text-zinc-500">Loading...</p>
        ) : shown.length === 0 ? (
          <p className="py-6 text-center text-sm text-zinc-500">
            {tenders.length === 0 ? "No tenders recorded yet." : "No tenders match this filter."}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-zinc-200 text-xs text-zinc-500">
                  <th className="py-2 pr-4">Deadline</th>
                  <th className="min-w-[14rem] py-2 pr-4">Tender</th>
                  <th className="py-2 pr-4">Issued by</th>
                  <th className="py-2 pr-4">Our bid</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 pr-4">Delivery</th>
                  <th className="py-2 pr-4">Payment</th>
                  <th className="py-2 pr-4">In charge</th>
                  <th className="py-2 print:hidden" />
                </tr>
              </thead>
              <tbody>
                {shown.map((t) => (
                  <Fragment key={t.id}>
                  <tr className="border-b border-zinc-100 align-top">
                    <td className="py-2 pr-4 whitespace-nowrap">
                      {fmtDate(t.deadline_date)}
                      {t.deadline_time && <span className="text-zinc-500"> {t.deadline_time}</span>}
                      <div className="mt-1">
                        <DeadlineBadge status={t.status} deadline={t.deadline_date} />
                      </div>
                    </td>
                    <td className="py-2 pr-4">
                      <p className="font-medium text-zinc-900">{t.title}</p>
                      <p className="text-xs text-zinc-500">
                        {[t.tender_number, t.category].filter(Boolean).join(" · ") || "—"}
                      </p>
                      {t.notes && <p className="mt-0.5 line-clamp-2 text-xs text-zinc-500">{t.notes}</p>}
                      {t.item_count > 0 && (
                        <button
                          type="button"
                          onClick={() => toggleItems(t.id)}
                          aria-expanded={!!expanded[t.id]}
                          className="mt-1 text-xs font-medium text-blue-700 hover:underline print:hidden"
                        >
                          {expanded[t.id] ? "Hide" : "Show"} {t.item_count} item{t.item_count === 1 ? "" : "s"}
                        </button>
                      )}
                    </td>
                    <td className="py-2 pr-4">{t.procuring_entity}</td>
                    <td className="py-2 pr-4 whitespace-nowrap">
                      {money(t.bid_amount)}
                      {t.status === "WON" && t.contract_value && (
                        <p className="text-xs text-green-700">Contract: {money(t.contract_value)}</p>
                      )}
                    </td>
                    <td className="py-2 pr-4 whitespace-nowrap">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${TENDER_STATUS_META[t.status].cls}`}>
                        {TENDER_STATUS_META[t.status].label}
                      </span>
                      {t.submitted_at && <p className="mt-1 text-xs text-zinc-500">Submitted {fmtDate(t.submitted_at)}</p>}
                    </td>
                    <td className="py-2 pr-4 whitespace-nowrap">
                      {t.status === "WON" && <Pill meta={t.delivery_status ? DELIVERY_META[t.delivery_status] : null} />}
                    </td>
                    <td className="py-2 pr-4 whitespace-nowrap">
                      {t.status === "WON" && <Pill meta={t.payment_status ? PAYMENT_META[t.payment_status] : null} />}
                    </td>
                    <td className="py-2 pr-4">{t.responsible_name ?? "—"}</td>
                    <td className="py-2 print:hidden">
                      <button type="button" onClick={() => editTender(t)} className={smallBtn}>
                        Edit
                      </button>
                    </td>
                  </tr>
                  {expanded[t.id] && (
                    <tr className="border-b border-zinc-100 bg-zinc-50/60">
                      <td colSpan={9} className="px-2 py-3">
                        <TenderItems state={expanded[t.id]} />
                      </td>
                    </tr>
                  )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

function TenderItems({ state }: { state: ItemRow[] | "loading" | "error" }) {
  if (state === "loading") return <p className="text-sm text-zinc-500">Loading items...</p>;
  if (state === "error") return <p className="text-sm text-red-600">Couldn&apos;t load the items.</p>;
  const total = state.reduce((s, i) => s + Number(i.total), 0);
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[560px] text-left text-xs">
        <thead>
          <tr className="text-zinc-500">
            <th className="py-1 pr-3">#</th>
            <th className="py-1 pr-3">Item</th>
            <th className="py-1 pr-3">Unit</th>
            <th className="py-1 pr-3 text-right">Qty</th>
            <th className="py-1 pr-3 text-right">Unit price</th>
            <th className="py-1 pr-3 text-right">Total</th>
            <th className="py-1">Remark</th>
          </tr>
        </thead>
        <tbody>
          {state.map((i) => (
            <tr key={i.id} className="border-t border-zinc-200">
              <td className="py-1 pr-3 text-zinc-500">{i.line_no}</td>
              <td className="py-1 pr-3 text-zinc-900">{i.item}</td>
              <td className="py-1 pr-3">{i.unit ?? ""}</td>
              <td className="py-1 pr-3 text-right">{qty(i.quantity)}</td>
              <td className="py-1 pr-3 text-right whitespace-nowrap">{money(i.unit_price)}</td>
              <td className="py-1 pr-3 text-right whitespace-nowrap">{money(i.total)}</td>
              <td className="py-1">{i.remark ?? ""}</td>
            </tr>
          ))}
          <tr className="border-t-2 border-zinc-300 font-semibold">
            <td colSpan={5} className="py-1.5 pr-3 text-right">Total</td>
            <td className="py-1.5 pr-3 text-right whitespace-nowrap">{money(total)}</td>
            <td />
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function sumValue(list: Tender[]) {
  return list.reduce((sum, t) => sum + Number(t.contract_value ?? t.bid_amount ?? 0), 0);
}

function Pill({ meta }: { meta: { label: string; cls: string } | null }) {
  const m = meta ?? { label: "Not recorded", cls: "bg-zinc-100 text-zinc-500" };
  return <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${m.cls}`}>{m.label}</span>;
}
