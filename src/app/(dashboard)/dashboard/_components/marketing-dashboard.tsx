"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  StatCard,
  cardClass,
  fmtDate,
  getJson,
  inputClass,
  money,
  primaryBtn,
  sendJson,
  smallBtn,
  todayIso,
} from "../../an-group/_components/ui";
import { Badge, LEAD_STATUS_META, STRATEGY_STATUS_META } from "../../marketing/_components/labels";
import { AttendanceCard } from "../../_components/attendance-card";

interface Data {
  fullName: string;
  month: string;
  followUps: { id: string; name: string; organization: string | null; phone: string | null; status: string; next_follow_up: string }[];
  openLeads: number;
  convertedThisMonth: number;
  tenderDeadlines: { id: string; title: string; procuring_entity: string; deadline_date: string }[];
  acceptedNotDelivered: number;
  acceptedNotPaid: number;
  myStrategies: { id: string; title: string; status: string; admin_response: string | null; updated_at: string }[];
  visitsCompleted: number;
  patientsVisited: number;
  postsThisMonth: number;
  duties: { id: string; title: string; description: string | null; status: string; due_date: string | null }[];
  myExpenses: { id: string; category: string; amount: string; date: string; description: string; status: string }[];
  mySpendThisMonth: string;
}

// Same categories as the staff expense request (codes stay Swahili).
const EXPENSE_CATEGORIES = [
  { value: "USAFIRI", label: "Transport" },
  { value: "VIFAA", label: "Supplies" },
  { value: "UENDESHAJI", label: "Operations" },
  { value: "MENGINEYO", label: "Other" },
];
const EXPENSE_LABEL = Object.fromEntries(EXPENSE_CATEGORIES.map((c) => [c.value, c.label]));
const EXPENSE_STATUS: Record<string, { label: string; cls: string }> = {
  PENDING: { label: "Waiting for Admin", cls: "bg-amber-100 text-amber-800" },
  APPROVED: { label: "Approved", cls: "bg-green-100 text-green-800" },
  REJECTED: { label: "Rejected", cls: "bg-red-100 text-red-700" },
  PAID: { label: "Paid", cls: "bg-green-100 text-green-800" },
};

const load = () => getJson("/api/marketing/dashboard") as Promise<Data>;

/** Home page for the Marketing Officer. The only money shown is their own expenses. */
export function MarketingDashboard() {
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  const [showExpense, setShowExpense] = useState(false);
  const [exp, setExp] = useState({ category: "USAFIRI", amount: "", date: todayIso(), description: "" });
  const [expError, setExpError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyDuty, setBusyDuty] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    load()
      .then((d) => !cancelled && setData(d))
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, []);

  const reload = () => load().then(setData).catch(() => setFailed(true));

  async function addExpense(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setExpError(null);
    const { ok, json } = await sendJson("/api/expenses", "POST", exp);
    setSaving(false);
    if (!ok) {
      setExpError(json.error ?? "Couldn't record the expense.");
      return;
    }
    setExp({ category: "USAFIRI", amount: "", date: todayIso(), description: "" });
    setShowExpense(false);
    await reload();
  }

  async function toggleDuty(id: string, status: string) {
    setBusyDuty(id);
    await sendJson(`/api/staff/me/duties/${id}`, "PATCH", { status: status === "COMPLETED" ? "PENDING" : "COMPLETED" });
    setBusyDuty(null);
    await reload();
  }

  if (failed) return <div className="p-6 text-sm text-red-600">Couldn&apos;t load your dashboard. Refresh the page.</div>;
  if (!data) return <div className="p-6 text-sm text-zinc-500">Loading...</div>;

  const hour = Number(
    new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: "Africa/Dar_es_Salaam" }).format(new Date())
  );
  const greeting = hour < 12 ? "Good Morning" : hour < 17 ? "Good Afternoon" : "Good Evening";
  const today = todayIso();

  return (
    <div className="flex flex-col gap-5 p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900">
            {greeting}, {data.fullName.split(" ")[0]}
          </h1>
          <p className="text-sm text-zinc-500">Marketing: what needs your attention today.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/marketing/leads" className={primaryBtn}>+ Lead</Link>
          <Link href="/marketing/strategies" className={smallBtn + " self-center"}>Recommend a strategy</Link>
          <button type="button" onClick={() => setShowExpense((v) => !v)} className={smallBtn + " self-center"}>
            Record my expense
          </button>
        </div>
      </div>

      {/* Checks in on arrival at the office, like the rest of the staff. */}
      <AttendanceCard />

      {showExpense && (
        <form onSubmit={addExpense} className={cardClass}>
          <h2 className="mb-3 text-sm font-semibold text-zinc-900">Record my expense (sent to the Admin for approval)</h2>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
            <select aria-label="Category" value={exp.category} onChange={(e) => setExp({ ...exp, category: e.target.value })} className={inputClass}>
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </select>
            <input aria-label="Amount" placeholder="Amount (TZS)" inputMode="decimal" value={exp.amount} onChange={(e) => setExp({ ...exp, amount: e.target.value })} className={inputClass} />
            <input aria-label="Date" type="date" value={exp.date} onChange={(e) => setExp({ ...exp, date: e.target.value })} className={inputClass} />
            <input aria-label="Description" placeholder="What it was for" value={exp.description} onChange={(e) => setExp({ ...exp, description: e.target.value })} className={inputClass} />
            <button type="submit" disabled={saving} className={primaryBtn}>{saving ? "Saving..." : "Submit"}</button>
          </div>
          {expError && <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{expError}</p>}
        </form>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Leads to follow up (next 2 days)" value={String(data.followUps.length)} sub={`${data.openLeads} open leads`} tone={data.followUps.length ? "warn" : "plain"} />
        <StatCard label="Leads that became clients" value={String(data.convertedThisMonth)} sub="this month" tone={data.convertedThisMonth ? "good" : "plain"} />
        <StatCard label="Visits done this month" value={String(data.visitsCompleted)} sub={`${data.patientsVisited} patients cared for`} />
        <StatCard label="Posts this month" value={String(data.postsThisMonth)} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className={cardClass}>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-zinc-900">Follow-ups due</h2>
            <Link href="/marketing/leads" className="text-xs font-medium text-blue-700 hover:underline">All leads →</Link>
          </div>
          {data.followUps.length === 0 ? (
            <p className="text-sm text-zinc-500">No follow-ups due. Add the people you talk to as leads.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-zinc-100">
              {data.followUps.map((l) => {
                const d = l.next_follow_up.slice(0, 10);
                return (
                  <li key={l.id} className="flex items-start justify-between gap-2 py-2 text-sm">
                    <div className="min-w-0">
                      <p className="font-medium text-zinc-900">{l.name}</p>
                      <p className="text-xs text-zinc-500">
                        {l.organization ? `${l.organization} · ` : ""}
                        {l.phone ? <a href={`tel:${l.phone}`} className="text-blue-700">{l.phone}</a> : "no phone"}
                      </p>
                    </div>
                    <div className="text-right">
                      <Badge meta={LEAD_STATUS_META[l.status]} />
                      <p className={`mt-1 text-xs ${d < today ? "font-semibold text-red-700" : d === today ? "font-semibold text-amber-700" : "text-zinc-500"}`}>
                        {d < today ? "Overdue " : d === today ? "Today " : ""}
                        {fmtDate(d)}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className={cardClass}>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-zinc-900">AN Group tenders</h2>
            <Link href="/an-group?tab=tenders" className="text-xs font-medium text-blue-700 hover:underline">Tenders →</Link>
          </div>
          <div className="mb-3 flex flex-wrap gap-2 text-xs">
            <span className="rounded-full bg-amber-100 px-2 py-0.5 font-medium text-amber-800">{data.acceptedNotDelivered} accepted, not delivered</span>
            <span className="rounded-full bg-red-100 px-2 py-0.5 font-medium text-red-700">{data.acceptedNotPaid} accepted, not paid</span>
          </div>
          {data.tenderDeadlines.length === 0 ? (
            <p className="text-sm text-zinc-500">No tender deadlines in the next 14 days.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-zinc-100">
              {data.tenderDeadlines.map((t) => (
                <li key={t.id} className="flex items-start justify-between gap-2 py-2 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium text-zinc-900">{t.title}</p>
                    <p className="text-xs text-zinc-500">{t.procuring_entity}</p>
                  </div>
                  <span className="whitespace-nowrap text-xs font-medium text-amber-800">{fmtDate(t.deadline_date)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className={cardClass}>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-zinc-900">My strategy ideas</h2>
            <Link href="/marketing/strategies" className="text-xs font-medium text-blue-700 hover:underline">All →</Link>
          </div>
          {data.myStrategies.length === 0 ? (
            <p className="text-sm text-zinc-500">You haven&apos;t recommended a strategy yet.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-zinc-100">
              {data.myStrategies.map((s) => (
                <li key={s.id} className="py-2 text-sm">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-medium text-zinc-900">{s.title}</p>
                    <Badge meta={STRATEGY_STATUS_META[s.status]} />
                  </div>
                  {s.admin_response && <p className="mt-0.5 line-clamp-2 text-xs text-zinc-600">Admin: {s.admin_response}</p>}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className={cardClass}>
          <h2 className="mb-3 text-sm font-semibold text-zinc-900">My tasks</h2>
          {data.duties.length === 0 ? (
            <p className="text-sm text-zinc-500">No tasks due.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {data.duties.map((d) => (
                <li key={d.id} className="flex items-start gap-2 text-sm">
                  <input
                    type="checkbox"
                    aria-label={`Mark "${d.title}" done`}
                    checked={d.status === "COMPLETED"}
                    disabled={busyDuty === d.id}
                    onChange={() => toggleDuty(d.id, d.status)}
                    className="mt-1"
                  />
                  <div>
                    <p className="text-zinc-900">{d.title}</p>
                    {d.due_date && <p className="text-xs text-zinc-500">Due {fmtDate(d.due_date)}</p>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className={cardClass}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-zinc-900">My expenses</h2>
          <span className="text-xs text-zinc-500">This month: {money(data.mySpendThisMonth)}</span>
        </div>
        {data.myExpenses.length === 0 ? (
          <p className="text-sm text-zinc-500">You haven&apos;t recorded any expenses.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-zinc-100">
            {data.myExpenses.map((x) => (
              <li key={x.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <div>
                  <p className="text-zinc-900">{x.description}</p>
                  <p className="text-xs text-zinc-500">{fmtDate(x.date)} · {EXPENSE_LABEL[x.category] ?? x.category}</p>
                </div>
                <div className="text-right">
                  <p className="font-medium text-zinc-900">{money(x.amount)}</p>
                  {EXPENSE_STATUS[x.status] && <Badge meta={EXPENSE_STATUS[x.status]} />}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
