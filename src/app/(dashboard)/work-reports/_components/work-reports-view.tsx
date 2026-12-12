"use client";

import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, ClipboardList, Send, Users } from "@/components/icons";
import {
  PERIOD_TYPES,
  PERIOD_TYPE_LABELS,
  recentPeriods,
  type PeriodType,
} from "@/lib/work-report-periods";

interface Report {
  id: string;
  user_id: string;
  period_type: PeriodType;
  period_start: string;
  period_end: string;
  achievements: string;
  challenges: string | null;
  next_plans: string | null;
  support_needed: string | null;
  admin_comment: string | null;
  reviewed_by_name: string | null;
  reviewed_at: string | null;
  updated_at: string;
  full_name: string;
  role: string;
  profession: string | null;
}

interface Missing {
  user_id: string;
  full_name: string;
  role: string;
  profession: string | null;
}

const FIELDS: { key: "achievements" | "challenges" | "nextPlans" | "supportNeeded"; label: string; hint: string }[] = [
  { key: "achievements", label: "Work done and results", hint: "What you did, with numbers where you can: visits, clients, leads, tasks finished." },
  { key: "challenges", label: "Challenges", hint: "What slowed you down or went wrong." },
  { key: "nextPlans", label: "Plans for the next period", hint: "What you will do next, and your targets." },
  { key: "supportNeeded", label: "Help needed", hint: "What you need from the office or your manager." },
];

const ROW_KEYS = {
  achievements: "achievements",
  challenges: "challenges",
  nextPlans: "next_plans",
  supportNeeded: "support_needed",
} as const;

type Draft = Record<(typeof FIELDS)[number]["key"], string>;
const EMPTY: Draft = { achievements: "", challenges: "", nextPlans: "", supportNeeded: "" };

function who(p: { role: string; profession: string | null }) {
  if (p.profession) return p.profession.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
  return p.role === "ADMIN" ? "Admin" : "Staff";
}

function ReportBody({ r }: { r: Report }) {
  return (
    <div className="flex flex-col gap-3 text-sm">
      {FIELDS.map((f) => {
        const v = r[ROW_KEYS[f.key]];
        return v ? (
          <div key={f.key}>
            <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">{f.label}</p>
            <p className="mt-0.5 whitespace-pre-wrap text-zinc-800">{v}</p>
          </div>
        ) : null;
      })}
    </div>
  );
}

function AdminComment({ r }: { r: Report }) {
  if (!r.admin_comment) return null;
  return (
    <div className="rounded-lg border border-brand-blue/20 bg-brand-blue-light px-3 py-2 text-sm">
      <p className="text-xs font-semibold text-brand-blue">
        Comment{r.reviewed_by_name ? ` from ${r.reviewed_by_name}` : ""}
      </p>
      <p className="mt-0.5 whitespace-pre-wrap text-zinc-800">{r.admin_comment}</p>
    </div>
  );
}

export function WorkReportsView({ isAdmin, today }: { isAdmin: boolean; today: string }) {
  const [type, setType] = useState<PeriodType>("WEEK");
  const periods = useMemo(() => recentPeriods(type, today, 8), [type, today]);
  const [start, setStart] = useState(periods[0].start);
  const period = periods.find((p) => p.start === start) ?? periods[0];

  const [mine, setMine] = useState<Report[]>([]);
  const [reloadMine, setReloadMine] = useState(0);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [tab, setTab] = useState<"mine" | "team">("mine");

  useEffect(() => {
    let alive = true;
    fetch("/api/work-reports")
      .then((res) => (res.ok ? res.json() : { reports: [] }))
      .then((json) => {
        if (alive) setMine(json.reports ?? []);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [reloadMine]);

  const existing = mine.find((r) => r.period_type === type && r.period_start === period.start);

  const choose = (t: PeriodType, s: string) => {
    setType(t);
    setStart(s);
    setMessage(null);
  };
  const changeType = (t: PeriodType) => choose(t, recentPeriods(t, today, 1)[0].start);

  return (
    <div className="flex flex-col gap-6 p-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-zinc-900">Work Reports</h1>
        <p className="mt-1 text-sm text-zinc-500">
          Report on your work every week, month, quarter, term (6 months) and year.
        </p>
      </div>

      {isAdmin && (
        <div className="flex gap-1 self-start rounded-lg bg-zinc-100 p-1 text-sm font-medium">
          {(["mine", "team"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`rounded-md px-3 py-1.5 ${tab === t ? "bg-white text-brand-blue shadow-sm" : "text-zinc-600 hover:text-zinc-900"}`}
            >
              {t === "mine" ? "My report" : "Team reports"}
            </button>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-end gap-3">
        <div className="flex flex-wrap gap-1.5">
          {PERIOD_TYPES.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => changeType(t)}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                type === t ? "bg-brand-blue text-white" : "border border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50"
              }`}
            >
              {PERIOD_TYPE_LABELS[t]}
            </button>
          ))}
        </div>
        <select
          value={period.start}
          onChange={(e) => choose(type, e.target.value)}
          className="rounded border border-zinc-300 bg-white px-2 py-1.5 text-sm"
          aria-label="Period"
        >
          {periods.map((p, i) => (
            <option key={p.start} value={p.start}>
              {p.label}
              {i === 0 ? " (current)" : ""}
            </option>
          ))}
        </select>
      </div>

      {tab === "team" && isAdmin ? (
        <TeamReports key={`${type}-${period.start}`} type={type} start={period.start} label={period.label} />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <ReportForm
            key={`${type}-${period.start}-${existing?.updated_at ?? "new"}`}
            type={type}
            periodStart={period.start}
            periodLabel={period.label}
            existing={existing}
            message={message}
            onSent={(msg) => {
              setMessage(msg);
              if (msg.ok) setReloadMine((n) => n + 1);
            }}
          />

          <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
            <h2 className="mb-3 text-sm font-semibold text-zinc-900">My past reports</h2>
            {mine.length === 0 ? (
              <p className="text-sm text-zinc-500">No reports yet.</p>
            ) : (
              <ul className="flex flex-col divide-y divide-zinc-100">
                {mine.map((r) => (
                  <li key={r.id}>
                    <button
                      type="button"
                      onClick={() => choose(r.period_type, r.period_start)}
                      className="flex w-full items-center justify-between gap-2 py-2 text-left text-sm hover:text-brand-blue"
                    >
                      <span>
                        <span className="font-medium">{PERIOD_TYPE_LABELS[r.period_type]}</span>{" "}
                        <span className="text-zinc-500">
                          {recentPeriods(r.period_type, r.period_start, 1)[0].label}
                        </span>
                      </span>
                      {r.admin_comment && (
                        <span className="shrink-0 rounded-full bg-brand-blue-light px-2 py-0.5 text-xs font-medium text-brand-blue">
                          Commented
                        </span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function ReportForm({
  type,
  periodStart,
  periodLabel,
  existing,
  message,
  onSent,
}: {
  type: PeriodType;
  periodStart: string;
  periodLabel: string;
  existing: Report | undefined;
  message: { ok: boolean; text: string } | null;
  onSent: (msg: { ok: boolean; text: string }) => void;
}) {
  // Keyed by period and saved version, so it starts from the saved report.
  const [draft, setDraft] = useState<Draft>(() =>
    existing
      ? {
          achievements: existing.achievements,
          challenges: existing.challenges ?? "",
          nextPlans: existing.next_plans ?? "",
          supportNeeded: existing.support_needed ?? "",
        }
      : EMPTY
  );
  const [saving, setSaving] = useState(false);
  const period = { label: periodLabel };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/work-reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ periodType: type, periodStart, ...draft }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        onSent({ ok: false, text: json.error ?? "Could not send the report." });
        return;
      }
      onSent({ ok: true, text: res.status === 201 ? "Report sent. Thank you!" : "Report updated." });
    } catch {
      onSent({ ok: false, text: "Network error." });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={submit}
      className="flex flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-5 shadow-sm"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-1.5 text-sm font-semibold text-zinc-900">
          <ClipboardList className="h-4 w-4 text-brand-blue" />
          {PERIOD_TYPE_LABELS[type]} report: {period.label}
        </h2>
        {existing && (
          <span className="inline-flex items-center gap-1 rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-700">
            <CheckCircle2 className="h-3.5 w-3.5" /> Sent
          </span>
        )}
      </div>
      {existing && <AdminComment r={existing} />}
      {FIELDS.map((f) => (
        <div key={f.key} className="flex flex-col gap-1">
          <label htmlFor={`wr-${f.key}`} className="text-xs font-medium text-zinc-600">
            {f.label}
            {f.key === "achievements" ? " *" : ""}
          </label>
          <textarea
            id={`wr-${f.key}`}
            value={draft[f.key]}
            onChange={(e) => setDraft((d) => ({ ...d, [f.key]: e.target.value }))}
            rows={f.key === "achievements" ? 5 : 3}
            placeholder={f.hint}
            className="rounded border border-zinc-300 px-2 py-1.5 text-sm"
          />
        </div>
      ))}
      {message && (
        <p className={`text-sm ${message.ok ? "text-green-700" : "text-red-600"}`}>{message.text}</p>
      )}
      <button
        type="submit"
        disabled={saving}
        className="inline-flex items-center gap-1.5 self-start rounded-lg bg-brand-blue px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-blue-dark disabled:opacity-50"
      >
        <Send className="h-4 w-4" />
        {saving ? "Sending..." : existing ? "Update report" : "Send report"}
      </button>
    </form>
  );
}

function TeamReports({ type, start, label }: { type: PeriodType; start: string; label: string }) {
  // Keyed by period in the parent, so it starts empty for each period.
  const [reports, setReports] = useState<Report[] | null>(null);
  const [missing, setMissing] = useState<Missing[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let alive = true;
    fetch(`/api/work-reports?scope=team&type=${type}&start=${start}`)
      .then(async (res) => ({ ok: res.ok, json: await res.json().catch(() => ({})) }))
      .then(({ ok, json }) => {
        if (!alive) return;
        setError(ok ? null : (json.error ?? "Could not load the reports."));
        setReports(ok ? (json.reports ?? []) : []);
        setMissing(ok ? (json.missing ?? []) : []);
      })
      .catch(() => {
        if (alive) {
          setError("Network error.");
          setReports([]);
        }
      });
    return () => {
      alive = false;
    };
  }, [type, start, reload]);
  const load = async () => setReload((n) => n + 1);

  if (reports === null) return <p className="text-sm text-zinc-500">Loading...</p>;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,1fr)]">
      <div className="flex flex-col gap-3">
        <p className="text-sm text-zinc-600">
          <span className="font-semibold text-zinc-900">{reports.length}</span> sent,{" "}
          <span className="font-semibold text-zinc-900">{missing.length}</span> not yet, for {label}.
        </p>
        {error && <p className="text-sm text-red-600">{error}</p>}
        {reports.length === 0 && !error && (
          <div className="rounded-xl border border-zinc-200 bg-white p-5 text-sm text-zinc-500 shadow-sm">
            No reports for this period yet.
          </div>
        )}
        {reports.map((r) => (
          <TeamReportCard key={r.id} r={r} onSaved={load} />
        ))}
      </div>
      <div className="self-start rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
        <h2 className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-zinc-900">
          <Users className="h-4 w-4 text-brand-orange" /> Not sent yet
        </h2>
        {error ? (
          <p className="text-sm text-zinc-500">Not available.</p>
        ) : missing.length === 0 ? (
          <p className="text-sm text-green-700">Everyone has sent a report.</p>
        ) : (
          <ul className="flex flex-col gap-1.5 text-sm">
            {missing.map((m) => (
              <li key={m.user_id} className="flex justify-between gap-2">
                <span className="truncate text-zinc-800">{m.full_name}</span>
                <span className="shrink-0 text-xs text-zinc-400">{who(m)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function TeamReportCard({ r, onSaved }: { r: Report; onSaved: () => Promise<void> }) {
  const [comment, setComment] = useState(r.admin_comment ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/work-reports/${r.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ comment }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error ?? "Could not save the comment.");
        return;
      }
      await onSaved();
    } catch {
      setError("Network error.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="font-semibold text-zinc-900">
          {r.full_name} <span className="text-xs font-normal text-zinc-500">· {who(r)}</span>
        </p>
        <p className="text-xs text-zinc-400">Updated {r.updated_at.slice(0, 16).replace("T", " ")}</p>
      </div>
      <ReportBody r={r} />
      <div className="flex flex-col gap-1.5 border-t border-zinc-100 pt-3">
        <label htmlFor={`c-${r.id}`} className="text-xs font-medium text-zinc-600">
          Your comment
        </label>
        <textarea
          id={`c-${r.id}`}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          rows={2}
          placeholder="Feedback, praise or what to change."
          className="rounded border border-zinc-300 px-2 py-1.5 text-sm"
        />
        {error && <p className="text-xs text-red-600">{error}</p>}
        <button
          type="button"
          onClick={save}
          disabled={saving || comment === (r.admin_comment ?? "")}
          className="self-start rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50"
        >
          {saving ? "Saving..." : r.admin_comment ? "Update comment" : "Save comment"}
        </button>
      </div>
    </div>
  );
}
