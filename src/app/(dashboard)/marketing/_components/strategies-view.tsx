"use client";

import { useMemo, useRef, useState, useEffect } from "react";
import {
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
} from "../../an-group/_components/ui";
import {
  BUSINESS_LABEL,
  Badge,
  PRIORITY_META,
  STRATEGY_CATEGORY_LABEL,
  STRATEGY_STATUS_META,
} from "./labels";

interface Strategy {
  id: string;
  title: string;
  business: string;
  category: string;
  details: string;
  expected_result: string | null;
  estimated_budget: string | null;
  priority: string;
  status: string;
  admin_response: string | null;
  reviewed_by_name: string | null;
  reviewed_at: string | null;
  created_by_id: string;
  created_by_name: string;
  created_at: string;
}

interface FormState {
  title: string;
  business: string;
  category: string;
  details: string;
  expectedResult: string;
  estimatedBudget: string;
  priority: string;
}

const EMPTY: FormState = {
  title: "",
  business: "AFYA_NYUMBANI",
  category: "SOCIAL_MEDIA",
  details: "",
  expectedResult: "",
  estimatedBudget: "",
  priority: "MEDIUM",
};

const OPEN = ["SUBMITTED", "UNDER_REVIEW", "APPROVED"];
const REVIEW_CHOICES = ["UNDER_REVIEW", "APPROVED", "REJECTED", "DONE"];

export function StrategiesView({ isAdmin, userId }: { isAdmin: boolean; userId: string }) {
  const [list, setList] = useState<Strategy[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [form, setForm] = useState<FormState | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [filter, setFilter] = useState("OPEN");
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    let cancelled = false;
    getJson("/api/marketing/strategies")
      .then((j: { strategies: Strategy[] }) => !cancelled && setList(j.strategies))
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, []);

  const reload = () =>
    getJson("/api/marketing/strategies")
      .then((j: { strategies: Strategy[] }) => setList(j.strategies))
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
    const { ok, json } = editingId
      ? await sendJson(`/api/marketing/strategies/${editingId}`, "PATCH", { action: "edit", strategy: form })
      : await sendJson("/api/marketing/strategies", "POST", form);
    setSaving(false);
    if (!ok) {
      setFormError(json.error ?? "Couldn't save the strategy.");
      return;
    }
    setMessage(editingId ? "Strategy updated." : "Strategy sent to the Admins.");
    setForm(null);
    setEditingId(null);
    await reload();
  }

  async function act(id: string, body: unknown, done: string) {
    setMessage(null);
    const { ok, json } = await sendJson(`/api/marketing/strategies/${id}`, "PATCH", body);
    if (!ok) {
      window.alert(json.error ?? "Couldn't save.");
      return false;
    }
    setMessage(done);
    await reload();
    return true;
  }

  const shown = useMemo(
    () =>
      (list ?? []).filter((s) =>
        filter === "OPEN" ? OPEN.includes(s.status) : filter === "ALL" ? true : s.status === filter
      ),
    [list, filter]
  );
  const newCount = (list ?? []).filter((s) => s.status === "SUBMITTED").length;

  return (
    <div className="flex flex-col gap-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900">Strategy Ideas</h1>
          <p className="text-sm text-zinc-500">
            {isAdmin
              ? "Marketing strategies recommended to the Admins. Approve, decline or mark them done, with a reply."
              : "Recommend marketing strategies. The Admins see every one and reply here."}
          </p>
        </div>
        <button type="button" onClick={() => open({ ...EMPTY }, null)} className={primaryBtn}>
          + Recommend a Strategy
        </button>
      </div>

      {isAdmin && newCount > 0 && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {newCount} new strateg{newCount === 1 ? "y is" : "ies are"} waiting for your review.
        </p>
      )}
      {message && <p className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800">{message}</p>}

      {form && (
        <form ref={formRef} onSubmit={onSubmit} noValidate className={`scroll-mt-20 ${cardClass}`}>
          <h2 className="mb-3 text-sm font-semibold text-zinc-900">
            {editingId ? "Edit Strategy" : "Recommend a Strategy"}
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2 lg:col-span-4">
              <label className={labelClass} htmlFor="st-title">Title</label>
              <input id="st-title" value={form.title} onChange={field("title")} className={inputClass} placeholder="e.g. Weekly TikTok videos of nurse tips" />
            </div>
            <div>
              <label className={labelClass} htmlFor="st-business">For</label>
              <select id="st-business" value={form.business} onChange={field("business")} className={inputClass}>
                {Object.entries(BUSINESS_LABEL).map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass} htmlFor="st-category">Type</label>
              <select id="st-category" value={form.category} onChange={field("category")} className={inputClass}>
                {Object.entries(STRATEGY_CATEGORY_LABEL).map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass} htmlFor="st-priority">Priority</label>
              <select id="st-priority" value={form.priority} onChange={field("priority")} className={inputClass}>
                {Object.entries(PRIORITY_META).map(([v, m]) => (
                  <option key={v} value={v}>{m.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass} htmlFor="st-budget">Estimated budget (TZS, optional)</label>
              <input id="st-budget" inputMode="decimal" value={form.estimatedBudget} onChange={field("estimatedBudget")} className={inputClass} />
            </div>
            <div className="sm:col-span-2 lg:col-span-4">
              <label className={labelClass} htmlFor="st-details">The strategy: what to do, how, and when</label>
              <textarea id="st-details" rows={5} value={form.details} onChange={field("details")} className={inputClass} />
            </div>
            <div className="sm:col-span-2 lg:col-span-4">
              <label className={labelClass} htmlFor="st-result">Expected result (optional)</label>
              <textarea id="st-result" rows={2} value={form.expectedResult} onChange={field("expectedResult")} className={inputClass} placeholder="e.g. 10 new home-care clients in 3 months" />
            </div>
          </div>
          {formError && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{formError}</p>}
          <div className="mt-4 flex gap-2">
            <button type="submit" disabled={saving} className={primaryBtn}>
              {saving ? "Saving..." : editingId ? "Save Changes" : "Send to Admins"}
            </button>
            <button type="button" onClick={() => { setForm(null); setEditingId(null); }} className={secondaryBtn}>
              Close
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <select
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          aria-label="Filter strategies"
          className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm"
        >
          <option value="OPEN">Open (new, under review, approved)</option>
          <option value="ALL">All strategies</option>
          {Object.entries(STRATEGY_STATUS_META).map(([v, m]) => (
            <option key={v} value={v}>{m.label}</option>
          ))}
        </select>
        <span className="text-xs text-zinc-500">{list ? `${shown.length} of ${list.length}` : ""}</span>
      </div>

      {failed ? (
        <p className="text-sm text-red-600">Couldn&apos;t load the strategies.</p>
      ) : !list ? (
        <p className="text-sm text-zinc-500">Loading...</p>
      ) : shown.length === 0 ? (
        <div className={`${cardClass} py-8 text-center text-sm text-zinc-500`}>
          {list.length === 0 ? "No strategies recommended yet." : "No strategies match this filter."}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {shown.map((s) => (
            <StrategyCard
              key={s.id}
              s={s}
              isAdmin={isAdmin}
              isAuthor={s.created_by_id === userId}
              onEdit={() =>
                open(
                  {
                    title: s.title,
                    business: s.business,
                    category: s.category,
                    details: s.details,
                    expectedResult: s.expected_result ?? "",
                    estimatedBudget: s.estimated_budget ?? "",
                    priority: s.priority,
                  },
                  s.id
                )
              }
              onWithdraw={() => {
                if (window.confirm("Withdraw this strategy? It stays on file as Withdrawn.")) {
                  void act(s.id, { action: "withdraw" }, "Strategy withdrawn.");
                }
              }}
              onReview={(status, response) => act(s.id, { action: "review", status, response }, "Reply saved.")}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function StrategyCard({
  s,
  isAdmin,
  isAuthor,
  onEdit,
  onWithdraw,
  onReview,
}: {
  s: Strategy;
  isAdmin: boolean;
  isAuthor: boolean;
  onEdit: () => void;
  onWithdraw: () => void;
  onReview: (status: string, response: string) => Promise<boolean>;
}) {
  const [reviewing, setReviewing] = useState(false);
  const [status, setStatus] = useState(s.status === "SUBMITTED" ? "APPROVED" : s.status);
  const [response, setResponse] = useState(s.admin_response ?? "");
  const [busy, setBusy] = useState(false);
  const meta = STRATEGY_STATUS_META[s.status] ?? STRATEGY_STATUS_META.SUBMITTED;

  return (
    <article className={cardClass}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-zinc-900">{s.title}</h2>
          <p className="text-xs text-zinc-500">
            {s.created_by_name} · {fmtDate(s.created_at)} · {BUSINESS_LABEL[s.business]} ·{" "}
            {STRATEGY_CATEGORY_LABEL[s.category]}
          </p>
        </div>
        <div className="flex flex-wrap gap-1">
          <Badge meta={meta} />
          <Badge meta={PRIORITY_META[s.priority]} />
        </div>
      </div>
      <p className="mt-3 whitespace-pre-wrap text-sm text-zinc-800">{s.details}</p>
      {(s.expected_result || s.estimated_budget) && (
        <dl className="mt-3 grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
          {s.expected_result && (
            <div>
              <dt className="text-xs text-zinc-500">Expected result</dt>
              <dd className="whitespace-pre-wrap text-zinc-800">{s.expected_result}</dd>
            </div>
          )}
          {s.estimated_budget && (
            <div>
              <dt className="text-xs text-zinc-500">Estimated budget</dt>
              <dd className="text-zinc-800">{money(s.estimated_budget)}</dd>
            </div>
          )}
        </dl>
      )}
      {s.admin_response && (
        <div className="mt-3 rounded-lg border-l-4 border-brand-blue bg-zinc-50 px-3 py-2 text-sm">
          <p className="text-xs font-medium text-zinc-500">
            Admin reply{s.reviewed_by_name ? ` · ${s.reviewed_by_name}` : ""}
            {s.reviewed_at ? ` · ${fmtDate(s.reviewed_at)}` : ""}
          </p>
          <p className="whitespace-pre-wrap text-zinc-800">{s.admin_response}</p>
        </div>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        {isAuthor && s.status === "SUBMITTED" && (
          <button type="button" onClick={onEdit} className={smallBtn}>Edit</button>
        )}
        {isAuthor && (s.status === "SUBMITTED" || s.status === "UNDER_REVIEW") && (
          <button type="button" onClick={onWithdraw} className={smallBtn}>Withdraw</button>
        )}
        {isAdmin && s.status !== "WITHDRAWN" && !reviewing && (
          <button type="button" onClick={() => setReviewing(true)} className={smallBtn}>
            {s.admin_response || s.status !== "SUBMITTED" ? "Change reply" : "Review & reply"}
          </button>
        )}
      </div>

      {isAdmin && reviewing && (
        <div className="mt-3 grid grid-cols-1 gap-2 rounded-lg bg-zinc-50 p-3 sm:grid-cols-[12rem_1fr]">
          <div>
            <label className={labelClass} htmlFor={`rv-status-${s.id}`}>Decision</label>
            <select id={`rv-status-${s.id}`} value={status} onChange={(e) => setStatus(e.target.value)} className={inputClass}>
              {REVIEW_CHOICES.map((v) => (
                <option key={v} value={v}>{STRATEGY_STATUS_META[v].label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass} htmlFor={`rv-reply-${s.id}`}>Reply to the Marketing Officer (optional)</label>
            <textarea id={`rv-reply-${s.id}`} rows={2} value={response} onChange={(e) => setResponse(e.target.value)} className={inputClass} />
          </div>
          <div className="flex gap-2 sm:col-span-2">
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                const ok = await onReview(status, response);
                setBusy(false);
                if (ok) setReviewing(false);
              }}
              className={primaryBtn}
            >
              {busy ? "Saving..." : "Save Reply"}
            </button>
            <button type="button" onClick={() => setReviewing(false)} className={secondaryBtn}>Cancel</button>
          </div>
        </div>
      )}
    </article>
  );
}
