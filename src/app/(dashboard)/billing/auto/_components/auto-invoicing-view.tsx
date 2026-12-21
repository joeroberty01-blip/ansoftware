"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarClock, Repeat } from "@/components/icons";
import {
  BILLING_CYCLES,
  BILLING_CYCLE_LABELS,
  billingWindow,
  shortDate,
  type BillingCycle,
} from "@/lib/billing-cycles";
import { tzs } from "@/lib/invoice-messages";

interface Client {
  id: string;
  name: string;
  phone: string;
  email: string | null;
}

interface Schedule {
  id: string;
  client_id: string;
  client_name: string;
  client_phone: string;
  client_email: string | null;
  description: string;
  amount: string;
  apply_vat: boolean;
  cycle: BillingCycle;
  anchor_day: number;
  next_invoice_date: string;
  days_to_pay: number;
  send_email: boolean;
  send_sms: boolean;
  active: boolean;
  last_invoice_id: string | null;
  last_invoice_number: string | null;
  last_invoice_date: string | null;
}

interface AutoInvoice {
  id: string;
  document_number: string;
  issue_date: string;
  due_date: string | null;
  total_amount: string;
  payment_status: string;
  client_name: string;
  email_status: string | null;
  email_detail: string | null;
  sms_status: string | null;
  sms_detail: string | null;
}

interface Data {
  schedules: Schedule[];
  invoices: AutoInvoice[];
  paymentInstructions: string | null;
  channels: { email: boolean; sms: boolean };
}

interface Form {
  clientId: string;
  description: string;
  amount: string;
  applyVat: boolean;
  cycle: BillingCycle;
  nextInvoiceDate: string;
  daysToPay: string;
  sendEmail: boolean;
  sendSms: boolean;
  active: boolean;
}

const input = "rounded border border-zinc-300 bg-white px-2 py-1.5 text-sm";
const label = "flex flex-col gap-1 text-xs font-medium text-zinc-600";

function emptyForm(today: string): Form {
  return {
    clientId: "",
    description: "",
    amount: "",
    applyVat: false,
    cycle: "MONTHLY",
    nextInvoiceDate: today,
    daysToPay: "7",
    sendEmail: true,
    sendSms: true,
    active: true,
  };
}

function DeliveryBadge({ status, detail, channel }: { status: string | null; detail: string | null; channel: string }) {
  if (!status) return <span className="text-xs text-zinc-400">{channel}: –</span>;
  const cls =
    status === "SENT"
      ? "bg-green-100 text-green-700"
      : status === "FAILED"
        ? "bg-red-100 text-red-700"
        : "bg-zinc-100 text-zinc-600";
  const word = status === "SENT" ? "sent" : status === "FAILED" ? "failed" : "not sent";
  return (
    <span title={detail ?? undefined} className={`rounded-full px-2 py-0.5 text-xs font-medium ${cls}`}>
      {channel} {word}
    </span>
  );
}

export function AutoInvoicingView({ today }: { today: string }) {
  const [data, setData] = useState<Data | null>(null);
  const [clients, setClients] = useState<Client[]>([]);
  const [reload, setReload] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [form, setForm] = useState<Form>(() => emptyForm(today));
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [pay, setPay] = useState<string | null>(null);
  const [payMsg, setPayMsg] = useState<string | null>(null);
  const [resending, setResending] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    Promise.all([
      fetch("/api/billing-schedules").then(async (r) => ({ ok: r.ok, json: await r.json().catch(() => ({})) })),
      fetch("/api/clients").then((r) => (r.ok ? r.json() : { clients: [] })),
    ])
      .then(([s, c]) => {
        if (!alive) return;
        if (!s.ok) {
          setLoadError(s.json.error ?? "Could not load automatic invoicing.");
          return;
        }
        setLoadError(null);
        setData(s.json);
        setClients(c.clients ?? []);
      })
      .catch(() => alive && setLoadError("Network error."));
    return () => {
      alive = false;
    };
  }, [reload]);

  const refresh = () => setReload((n) => n + 1);
  const paymentText = pay ?? data?.paymentInstructions ?? "";

  const client = clients.find((c) => c.id === form.clientId);
  const preview =
    form.nextInvoiceDate && /^\d{4}-\d{2}-\d{2}$/.test(form.nextInvoiceDate)
      ? billingWindow(form.nextInvoiceDate, form.cycle, Number(form.nextInvoiceDate.slice(8, 10)))
      : null;

  const startEdit = (s: Schedule) => {
    setEditingId(s.id);
    setFormError(null);
    setForm({
      clientId: s.client_id,
      description: s.description,
      amount: s.amount.replace(/\.00$/, ""),
      applyVat: s.apply_vat,
      cycle: s.cycle,
      nextInvoiceDate: s.next_invoice_date,
      daysToPay: String(s.days_to_pay),
      sendEmail: s.send_email,
      sendSms: s.send_sms,
      active: s.active,
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const cancelEdit = () => {
    setEditingId(null);
    setFormError(null);
    setForm(emptyForm(today));
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    try {
      const body = {
        ...form,
        amount: form.amount.replace(/,/g, "").trim(),
        daysToPay: Number(form.daysToPay),
      };
      const res = await fetch(editingId ? `/api/billing-schedules/${editingId}` : "/api/billing-schedules", {
        method: editingId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFormError(json.error ?? "Could not save.");
        return;
      }
      cancelEdit();
      refresh();
    } catch {
      setFormError("Network error.");
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (s: Schedule) => {
    if (!s.active && s.next_invoice_date < today) {
      // Its date passed while paused: choose a new date instead of billing missed windows.
      startEdit({ ...s, active: true, next_invoice_date: today });
      setFormError("Choose the next invoice date, then save to resume.");
      return;
    }
    await fetch(`/api/billing-schedules/${s.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        clientId: s.client_id,
        description: s.description,
        amount: s.amount,
        applyVat: s.apply_vat,
        cycle: s.cycle,
        nextInvoiceDate: s.next_invoice_date,
        daysToPay: s.days_to_pay,
        sendEmail: s.send_email,
        sendSms: s.send_sms,
        active: !s.active,
      }),
    });
    refresh();
  };

  const remove = async (s: Schedule) => {
    if (!window.confirm(`Stop automatic invoices for ${s.client_name}? Invoices already made are kept.`)) return;
    await fetch(`/api/billing-schedules/${s.id}`, { method: "DELETE" });
    if (editingId === s.id) cancelEdit();
    refresh();
  };

  const savePay = async () => {
    setPayMsg(null);
    const res = await fetch("/api/billing-schedules", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ paymentInstructions: paymentText }),
    });
    const json = await res.json().catch(() => ({}));
    setPayMsg(res.ok ? "Saved." : (json.error ?? "Could not save."));
    if (res.ok) {
      setPay(null);
      refresh();
    }
  };

  const resend = async (inv: AutoInvoice) => {
    setResending(inv.id);
    try {
      await fetch("/api/billing-schedules/resend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ invoiceId: inv.id, email: inv.email_status !== "SENT", sms: inv.sms_status !== "SENT" }),
      });
      refresh();
    } finally {
      setResending(null);
    }
  };

  return (
    <div className="flex flex-col gap-6 p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900">Auto Invoicing</h1>
          <p className="mt-1 text-sm text-zinc-500">
            Each client gets an invoice on their own date, for their own window. It is emailed and sent by SMS
            automatically; send it on WhatsApp from the invoice.
          </p>
        </div>
        <Link
          href="/billing"
          className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
        >
          All invoices
        </Link>
      </div>

      {loadError && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{loadError}</p>}

      {data && (!data.channels.email || !data.channels.sms) && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          {!data.channels.email && <p>Email isn&apos;t set up on the server yet (SMTP), so invoices won&apos;t be emailed.</p>}
          {!data.channels.sms && (
            <p>SMS isn&apos;t set up yet: add a Beem Africa account (BEEM_API_KEY, BEEM_SECRET_KEY, BEEM_SENDER_ID).</p>
          )}
          <p className="mt-1 text-amber-800">Invoices are still created; you can send them on WhatsApp.</p>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <form onSubmit={save} className="flex flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
          <h2 className="flex items-center gap-1.5 text-sm font-semibold text-zinc-900">
            <Repeat className="h-4 w-4 text-brand-blue" />
            {editingId ? "Edit schedule" : "New schedule"}
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className={label}>
              Client
              <select
                value={form.clientId}
                onChange={(e) => setForm({ ...form, clientId: e.target.value })}
                className={input}
              >
                <option value="">-- choose client --</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.phone})
                  </option>
                ))}
              </select>
            </label>
            <label className={label}>
              Service
              <input
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="e.g. Home care, 12 hrs a day"
                className={input}
              />
            </label>
            <label className={label}>
              Amount per window (TZS)
              <input
                inputMode="decimal"
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                placeholder="e.g. 1500000"
                className={input}
              />
            </label>
            <label className={label}>
              Window
              <select
                value={form.cycle}
                onChange={(e) => setForm({ ...form, cycle: e.target.value as BillingCycle })}
                className={input}
              >
                {BILLING_CYCLES.map((c) => (
                  <option key={c} value={c}>
                    {BILLING_CYCLE_LABELS[c]}
                  </option>
                ))}
              </select>
            </label>
            <label className={label}>
              {editingId ? "Next invoice date" : "First invoice date"}
              <input
                type="date"
                value={form.nextInvoiceDate}
                onChange={(e) => setForm({ ...form, nextInvoiceDate: e.target.value })}
                className={input}
              />
            </label>
            <label className={label}>
              Days to pay
              <input
                type="number"
                min={0}
                max={90}
                value={form.daysToPay}
                onChange={(e) => setForm({ ...form, daysToPay: e.target.value })}
                className={input}
              />
            </label>
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-zinc-700">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.sendEmail}
                onChange={(e) => setForm({ ...form, sendEmail: e.target.checked })}
              />
              Email it{client && !client.email ? " (client has no email)" : ""}
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.sendSms}
                onChange={(e) => setForm({ ...form, sendSms: e.target.checked })}
              />
              Send SMS
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.applyVat}
                onChange={(e) => setForm({ ...form, applyVat: e.target.checked })}
              />
              Add VAT
            </label>
            {editingId && (
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={form.active}
                  onChange={(e) => setForm({ ...form, active: e.target.checked })}
                />
                Active
              </label>
            )}
          </div>
          {preview && (
            <p className="rounded-lg bg-brand-blue-light px-3 py-2 text-sm text-zinc-800">
              {form.nextInvoiceDate <= today
                ? "The first invoice is made at the next 6:00 am run"
                : `First invoice on ${shortDate(preview.start)}, 6:00 am`}
              , for <b>{preview.label}</b>
              {form.amount && /^\d+(\.\d{1,2})?$/.test(form.amount.replace(/,/g, "").trim())
                ? `, TZS ${tzs(form.amount.replace(/,/g, "").trim())}${form.applyVat ? " + VAT" : ""}`
                : ""}
              , then {BILLING_CYCLE_LABELS[form.cycle].toLowerCase()}.
            </p>
          )}
          {formError && <p className="text-sm text-red-600">{formError}</p>}
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-brand-blue px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-blue-dark disabled:opacity-50"
            >
              {saving ? "Saving..." : editingId ? "Save changes" : "Start automatic invoices"}
            </button>
            {editingId && (
              <button
                type="button"
                onClick={cancelEdit}
                className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
              >
                Cancel
              </button>
            )}
          </div>
        </form>

        <div className="flex flex-col gap-2 self-start rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-semibold text-zinc-900">How clients pay</h2>
          <p className="text-xs text-zinc-500">Added to every invoice email, SMS and WhatsApp message.</p>
          <textarea
            value={paymentText}
            onChange={(e) => setPay(e.target.value)}
            rows={4}
            placeholder={"e.g. M-Pesa Lipa Namba 123456 (Afya Nyumbani)\nCRDB 0150xxxxxxx, Afya Nyumbani Home Care Ltd"}
            className={input}
          />
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={savePay}
              className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
            >
              Save
            </button>
            {payMsg && <span className="text-xs text-zinc-600">{payMsg}</span>}
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
        <h2 className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-zinc-900">
          <CalendarClock className="h-4 w-4 text-brand-blue" /> Client schedules
        </h2>
        {!data ? (
          <p className="text-sm text-zinc-500">{loadError ? "" : "Loading..."}</p>
        ) : data.schedules.length === 0 ? (
          <p className="text-sm text-zinc-500">No automatic invoices yet. Add the first client above.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-zinc-500">
                <tr>
                  <th className="py-2 pr-3">Client</th>
                  <th className="py-2 pr-3">Service</th>
                  <th className="py-2 pr-3 text-right">Amount</th>
                  <th className="py-2 pr-3">Window</th>
                  <th className="py-2 pr-3">Next invoice</th>
                  <th className="py-2 pr-3">Last invoice</th>
                  <th className="py-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {data.schedules.map((s) => (
                  <tr key={s.id} className={s.active ? "" : "text-zinc-400"}>
                    <td className="py-2 pr-3 font-medium">{s.client_name}</td>
                    <td className="py-2 pr-3">{s.description}</td>
                    <td className="py-2 pr-3 text-right">
                      {tzs(s.amount)}
                      {s.apply_vat ? " + VAT" : ""}
                    </td>
                    <td className="py-2 pr-3">
                      {BILLING_CYCLE_LABELS[s.cycle]}, pay in {s.days_to_pay} days
                    </td>
                    <td className="py-2 pr-3">{s.active ? shortDate(s.next_invoice_date) : "Paused"}</td>
                    <td className="py-2 pr-3">
                      {s.last_invoice_id ? (
                        <Link href={`/billing/${s.last_invoice_id}`} className="text-brand-blue hover:underline">
                          {s.last_invoice_number}
                        </Link>
                      ) : (
                        "–"
                      )}
                    </td>
                    <td className="py-2 text-right whitespace-nowrap">
                      <button type="button" onClick={() => startEdit(s)} className="mr-3 text-xs font-semibold text-brand-blue">
                        Edit
                      </button>
                      <button type="button" onClick={() => toggleActive(s)} className="mr-3 text-xs font-semibold text-zinc-600">
                        {s.active ? "Pause" : "Resume"}
                      </button>
                      <button type="button" onClick={() => remove(s)} className="text-xs font-semibold text-red-600">
                        Stop
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
        <h2 className="mb-3 text-sm font-semibold text-zinc-900">Recent automatic invoices</h2>
        {!data || data.invoices.length === 0 ? (
          <p className="text-sm text-zinc-500">None yet.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-zinc-100">
            {data.invoices.map((inv) => (
              <li key={inv.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <span>
                  <Link href={`/billing/${inv.id}`} className="font-medium text-brand-blue hover:underline">
                    {inv.document_number}
                  </Link>{" "}
                  · {inv.client_name} · TZS {tzs(inv.total_amount)} · {shortDate(inv.issue_date)}
                </span>
                <span className="flex flex-wrap items-center gap-1.5">
                  <DeliveryBadge channel="Email" status={inv.email_status} detail={inv.email_detail} />
                  <DeliveryBadge channel="SMS" status={inv.sms_status} detail={inv.sms_detail} />
                  <Link
                    href={`/billing/${inv.id}`}
                    className="rounded-full bg-green-600 px-2 py-0.5 text-xs font-medium text-white hover:bg-green-700"
                  >
                    WhatsApp
                  </Link>
                  {(inv.email_status !== "SENT" || inv.sms_status !== "SENT") && (
                    <button
                      type="button"
                      onClick={() => resend(inv)}
                      disabled={resending === inv.id}
                      className="text-xs font-semibold text-brand-blue disabled:opacity-50"
                    >
                      {resending === inv.id ? "Sending..." : "Send again"}
                    </button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
