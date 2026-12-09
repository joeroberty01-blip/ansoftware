"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ListToolbar } from "../../_components/list-toolbar";
import {
  CATEGORY_LABEL,
  EXPENSE_CATEGORIES,
  PAYMENT_LABEL,
  PAYMENT_METHODS,
  StatCard,
  cardClass,
  fmtDate,
  getJson,
  inputClass,
  labelClass,
  money,
  monthLabel,
  primaryBtn,
  secondaryBtn,
  sendJson,
  smallBtn,
  todayIso,
} from "./ui";

type Kind = "income" | "expenses";

interface Entry {
  id: string;
  category?: string;
  description: string;
  amount: string;
  received_date?: string;
  expense_date?: string;
  payment_method: string;
  reference: string | null;
  client_id: string | null;
  client_name: string | null;
  tender_title?: string | null;
  voided_at: string | null;
  void_reason: string | null;
  voided_by_name: string | null;
  created_by_name: string | null;
}

interface Option {
  id: string;
  label: string;
}

interface FormState {
  category: string;
  description: string;
  amount: string;
  date: string;
  paymentMethod: string;
  reference: string;
  clientId: string;
  tenderId: string;
}

const COPY = {
  income: {
    intro: "Money received from cleaning clients and other AN Group work.",
    add: "+ Record Income",
    title: "Record Income",
    total: "Received",
    what: "What the payment was for",
    whatPh: "e.g. November office cleaning",
    dateLabel: "Date received",
    saved: "Income recorded.",
    empty: "No income recorded for this month.",
  },
  expenses: {
    intro: "Money AN Group spent: supplies, equipment, transport, wages and tender costs.",
    add: "+ Record Expense",
    title: "Record Expense",
    total: "Spent",
    what: "What the money was spent on",
    whatPh: "e.g. Detergent and mops",
    dateLabel: "Date paid",
    saved: "Expense recorded.",
    empty: "No expenses recorded for this month.",
  },
} as const;

function shiftMonth(month: string, by: number) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function LedgerTab({ kind, ownOnly = false }: { kind: Kind; ownOnly?: boolean }) {
  const copy = COPY[kind];
  const [month, setMonth] = useState(todayIso().slice(0, 7));
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [clients, setClients] = useState<Option[]>([]);
  const [tenders, setTenders] = useState<Option[]>([]);
  const [loadError, setLoadError] = useState(false);
  const [form, setForm] = useState<FormState | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [showVoided, setShowVoided] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  const load = useCallback(
    (m: string) => getJson(`/api/an-group/${kind}?month=${m}`).then((j) => j.entries as Entry[]),
    [kind]
  );

  useEffect(() => {
    let cancelled = false;
    load(month)
      .then((e) => !cancelled && setEntries(e))
      .catch(() => !cancelled && setLoadError(true));
    return () => {
      cancelled = true;
    };
  }, [load, month]);

  useEffect(() => {
    let cancelled = false;
    const jobs: Promise<unknown>[] = [
      getJson("/api/an-group/clients").then((j) => {
        if (!cancelled)
          setClients(
            (j.clients as { id: string; name: string; status: string }[])
              .filter((c) => c.status !== "ENDED")
              .map((c) => ({ id: c.id, label: c.name }))
          );
      }),
    ];
    if (kind === "expenses") {
      jobs.push(
        getJson("/api/an-group/tenders").then((j) => {
          if (!cancelled)
            setTenders(
              (j.tenders as { id: string; title: string; status: string }[])
                .filter((t) => ["IDENTIFIED", "PREPARING", "SUBMITTED", "WON"].includes(t.status))
                .map((t) => ({ id: t.id, label: t.title }))
            );
        })
      );
    }
    Promise.all(jobs).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [kind]);

  const openForm = () => {
    setForm({
      category: kind === "expenses" ? "SUPPLIES" : "",
      description: "",
      amount: "",
      date: todayIso(),
      paymentMethod: "",
      reference: "",
      clientId: "",
      tenderId: "",
    });
    setFormError(null);
    setMessage(null);
    requestAnimationFrame(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  const field =
    (k: keyof FormState) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      setForm((f) => (f ? { ...f, [k]: e.target.value } : f));

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    setFormError(null);
    const body =
      kind === "income"
        ? {
            clientId: form.clientId,
            description: form.description,
            amount: form.amount,
            receivedDate: form.date,
            paymentMethod: form.paymentMethod,
            reference: form.reference,
          }
        : {
            category: form.category,
            description: form.description,
            amount: form.amount,
            expenseDate: form.date,
            paymentMethod: form.paymentMethod,
            reference: form.reference,
            clientId: form.clientId,
            tenderId: form.tenderId,
          };
    const { ok, json } = await sendJson(`/api/an-group/${kind}`, "POST", body);
    setSaving(false);
    if (!ok) {
      setFormError(json.error ?? "Couldn't save.");
      return;
    }
    setMessage(copy.saved);
    setForm(null);
    const m = form.date.slice(0, 7);
    setMonth(m);
    setEntries(await load(m).catch(() => null));
  }

  async function voidEntry(entry: Entry) {
    const reason = window.prompt(
      `Void "${entry.description}" (${money(entry.amount)})?\nIt stays on file but no longer counts. Write the reason:`
    );
    if (reason === null) return;
    const { ok, json } = await sendJson(`/api/an-group/${kind}/${entry.id}`, "PATCH", { reason });
    if (!ok) {
      setMessage(null);
      window.alert(json.error ?? "Couldn't void the entry.");
      return;
    }
    setMessage("Entry voided. It no longer counts in the totals.");
    setEntries(await load(month).catch(() => null));
  }

  const counted = useMemo(() => (entries ?? []).filter((e) => !e.voided_at), [entries]);
  const voidedCount = (entries ?? []).length - counted.length;
  const shown = showVoided ? entries ?? [] : counted;
  const total = counted.reduce((s, e) => s + Number(e.amount), 0);
  const byCategory = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of counted) if (e.category) m.set(e.category, (m.get(e.category) ?? 0) + Number(e.amount));
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [counted]);

  const dateOf = (e: Entry) => e.received_date ?? e.expense_date ?? "";
  const csvRows = shown.map((e) => ({
    date: dateOf(e),
    category: e.category ? CATEGORY_LABEL[e.category] : "",
    description: e.description,
    client: e.client_name ?? "",
    amount: e.amount,
    method: PAYMENT_LABEL[e.payment_method] ?? e.payment_method,
    reference: e.reference ?? "",
    status: e.voided_at ? `Voided: ${e.void_reason ?? ""}` : "Counted",
  }));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-zinc-500">{ownOnly ? "The AN Group expenses you recorded. Admins see every expense." : copy.intro}</p>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <button type="button" onClick={openForm} className={primaryBtn}>
            {copy.add}
          </button>
          <ListToolbar
            filename={`an-group-${kind}-${month}`}
            columns={[
              { key: "date", label: "Date" },
              ...(kind === "expenses" ? [{ key: "category", label: "Category" }] : []),
              { key: "description", label: "Description" },
              { key: "client", label: "Client" },
              { key: "amount", label: "Amount" },
              { key: "method", label: "Paid by" },
              { key: "reference", label: "Reference" },
              { key: "status", label: "Status" },
            ]}
            rows={csvRows}
          />
        </div>
      </div>

      {message && <p className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800">{message}</p>}

      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <button type="button" onClick={() => setMonth(shiftMonth(month, -1))} className={smallBtn} aria-label="Previous month">
          ←
        </button>
        <input
          type="month"
          value={month}
          onChange={(e) => e.target.value && setMonth(e.target.value)}
          className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm"
          aria-label="Month"
        />
        <button type="button" onClick={() => setMonth(shiftMonth(month, 1))} className={smallBtn} aria-label="Next month">
          →
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label={`${copy.total} in ${monthLabel(month)}`}
          value={entries ? money(total) : "..."}
          tone={kind === "income" ? "good" : "plain"}
        />
        <StatCard label="Entries" value={entries ? String(counted.length) : "..."} sub={voidedCount ? `${voidedCount} voided` : undefined} />
        {kind === "expenses" &&
          byCategory.slice(0, 2).map(([cat, amt]) => (
            <StatCard key={cat} label={CATEGORY_LABEL[cat]} value={money(amt)} />
          ))}
      </div>

      {form && (
        <form ref={formRef} onSubmit={onSubmit} noValidate className={`scroll-mt-20 ${cardClass} print:hidden`}>
          <h2 className="mb-3 text-sm font-semibold text-zinc-900">{copy.title}</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {kind === "expenses" && (
              <div>
                <label className={labelClass} htmlFor="lg-cat">Category</label>
                <select id="lg-cat" value={form.category} onChange={field("category")} className={inputClass}>
                  {EXPENSE_CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>{c.label}</option>
                  ))}
                </select>
              </div>
            )}
            <div className="sm:col-span-2">
              <label className={labelClass} htmlFor="lg-desc">{copy.what}</label>
              <input id="lg-desc" value={form.description} onChange={field("description")} className={inputClass} placeholder={copy.whatPh} />
            </div>
            <div>
              <label className={labelClass} htmlFor="lg-amount">Amount (TZS)</label>
              <input id="lg-amount" inputMode="decimal" value={form.amount} onChange={field("amount")} className={inputClass} />
            </div>
            <div>
              <label className={labelClass} htmlFor="lg-date">{copy.dateLabel}</label>
              <input id="lg-date" type="date" value={form.date} max={todayIso()} onChange={field("date")} className={inputClass} />
            </div>
            <div>
              <label className={labelClass} htmlFor="lg-method">Paid by</label>
              <select id="lg-method" value={form.paymentMethod} onChange={field("paymentMethod")} className={inputClass}>
                <option value="">-- select --</option>
                {PAYMENT_METHODS.map((m) => (
                  <option key={m.value} value={m.value}>{m.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass} htmlFor="lg-ref">Reference (optional)</label>
              <input id="lg-ref" value={form.reference} onChange={field("reference")} className={inputClass} placeholder="Transaction ID, receipt no." />
            </div>
            <div>
              <label className={labelClass} htmlFor="lg-client">
                {kind === "income" ? "Client (optional)" : "For which client (optional)"}
              </label>
              <select id="lg-client" value={form.clientId} onChange={field("clientId")} className={inputClass}>
                <option value="">-- none --</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>{c.label}</option>
                ))}
              </select>
            </div>
            {kind === "expenses" && tenders.length > 0 && (
              <div>
                <label className={labelClass} htmlFor="lg-tender">For which tender (optional)</label>
                <select id="lg-tender" value={form.tenderId} onChange={field("tenderId")} className={inputClass}>
                  <option value="">-- none --</option>
                  {tenders.map((t) => (
                    <option key={t.id} value={t.id}>{t.label}</option>
                  ))}
                </select>
              </div>
            )}
          </div>
          {formError && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{formError}</p>}
          <div className="mt-4 flex gap-2">
            <button type="submit" disabled={saving} className={primaryBtn}>
              {saving ? "Saving..." : "Save"}
            </button>
            <button type="button" onClick={() => setForm(null)} className={secondaryBtn}>
              Close
            </button>
          </div>
        </form>
      )}

      <div className={cardClass}>
        {voidedCount > 0 && (
          <label className="mb-3 flex items-center gap-2 text-xs text-zinc-600 print:hidden">
            <input type="checkbox" checked={showVoided} onChange={(e) => setShowVoided(e.target.checked)} />
            Show voided entries ({voidedCount})
          </label>
        )}
        {loadError ? (
          <p className="text-sm text-red-600">Couldn&apos;t load entries.</p>
        ) : !entries ? (
          <p className="text-sm text-zinc-500">Loading...</p>
        ) : shown.length === 0 ? (
          <p className="py-6 text-center text-sm text-zinc-500">{copy.empty}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-zinc-200 text-xs text-zinc-500">
                  <th className="py-2 pr-4">Date</th>
                  {kind === "expenses" && <th className="py-2 pr-4">Category</th>}
                  <th className="py-2 pr-4">Description</th>
                  <th className="py-2 pr-4">Client</th>
                  <th className="py-2 pr-4 text-right">Amount</th>
                  <th className="py-2 pr-4">Paid by</th>
                  <th className="py-2 pr-4">Recorded by</th>
                  <th className="py-2 print:hidden" />
                </tr>
              </thead>
              <tbody>
                {shown.map((e) => (
                  <tr key={e.id} className={`border-b border-zinc-100 align-top ${e.voided_at ? "text-zinc-400" : ""}`}>
                    <td className="py-2 pr-4 whitespace-nowrap">{fmtDate(dateOf(e))}</td>
                    {kind === "expenses" && (
                      <td className="py-2 pr-4 text-xs">{e.category ? CATEGORY_LABEL[e.category] : "—"}</td>
                    )}
                    <td className="py-2 pr-4">
                      <span className={e.voided_at ? "line-through" : ""}>{e.description}</span>
                      {e.tender_title && <p className="text-xs text-zinc-500">Tender: {e.tender_title}</p>}
                      {e.voided_at && (
                        <p className="text-xs text-red-600">
                          Voided by {e.voided_by_name ?? "—"}: {e.void_reason}
                        </p>
                      )}
                    </td>
                    <td className="py-2 pr-4">{e.client_name ?? "—"}</td>
                    <td className={`py-2 pr-4 text-right whitespace-nowrap ${e.voided_at ? "line-through" : "font-medium"}`}>
                      {money(e.amount)}
                    </td>
                    <td className="py-2 pr-4 whitespace-nowrap">
                      {PAYMENT_LABEL[e.payment_method] ?? e.payment_method}
                      {e.reference && <p className="text-xs text-zinc-500">{e.reference}</p>}
                    </td>
                    <td className="py-2 pr-4 text-xs">{e.created_by_name ?? "—"}</td>
                    <td className="py-2 print:hidden">
                      {!e.voided_at && (
                        <button type="button" onClick={() => voidEntry(e)} className={smallBtn}>
                          Void
                        </button>
                      )}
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
