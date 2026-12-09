"use client";

import { useEffect, useState } from "react";
import { StatCard, cardClass, getJson, monthLabel, smallBtn, todayIso } from "../../an-group/_components/ui";

interface Summary {
  month: string;
  homeVisits: { total: number; completed: number; scheduled: number; cancelled: number };
  completedByType: { fullTime: number; partTime: number };
  partTimeVisits: number;
  daily: { day: string; completed: number }[];
  trend: { month: string; completed: number }[];
  patients: { total: number; newThisMonth: number; visitedThisMonth: number };
  staffOnVisits: number;
  topStaff: { staff_name: string; completed: number }[];
}

function shiftMonth(m: string, by: number) {
  const [y, mo] = m.split("-").map(Number);
  const d = new Date(Date.UTC(y, mo - 1 + by, 1));
  return d.toISOString().slice(0, 7);
}

function shortMonth(m: string) {
  const [y, mo] = m.split("-").map(Number);
  return new Date(Date.UTC(y, mo - 1, 1)).toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" });
}

/** Counts only: no patient names, addresses or clinical notes reach this page. */
export function VisitsView() {
  const [month, setMonth] = useState(todayIso().slice(0, 7));
  const [data, setData] = useState<Summary | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getJson(`/api/marketing/visits?month=${month}`)
      .then((j: Summary) => {
        if (cancelled) return;
        setFailed(false);
        setData(j);
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [month]);

  const d = data && data.month === month ? data : null;
  const maxTrend = Math.max(1, ...(d?.trend ?? []).map((t) => t.completed));
  const maxDay = Math.max(1, ...(d?.daily ?? []).map((t) => t.completed));

  return (
    <div className="flex flex-col gap-4 p-4 sm:p-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-zinc-900">Visit Summary</h1>
        <p className="text-sm text-zinc-500">
          How much care Afya Nyumbani gave, for posts and reports. Counts only: no patient names or medical details.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setMonth(shiftMonth(month, -1))} className={smallBtn} aria-label="Previous month">←</button>
        <input
          type="month"
          value={month}
          onChange={(e) => e.target.value && setMonth(e.target.value)}
          aria-label="Month"
          className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm"
        />
        <button type="button" onClick={() => setMonth(shiftMonth(month, 1))} className={smallBtn} aria-label="Next month">→</button>
      </div>

      {failed && <p className="text-sm text-red-600">Couldn&apos;t load the visit summary.</p>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label={`Visits done, ${monthLabel(month)}`}
          value={d ? String(d.homeVisits.completed) : "..."}
          sub={d ? `${d.homeVisits.scheduled} still scheduled · ${d.homeVisits.cancelled} cancelled` : undefined}
          tone="good"
        />
        <StatCard label="Patients cared for" value={d ? String(d.patients.visitedThisMonth) : "..."} sub={d ? `${d.patients.total} patients in total` : undefined} />
        <StatCard label="New patients this month" value={d ? String(d.patients.newThisMonth) : "..."} />
        <StatCard
          label="Nurses & carers on visits"
          value={d ? String(d.staffOnVisits) : "..."}
          sub={d ? `${d.partTimeVisits} part-time cover visit${d.partTimeVisits === 1 ? "" : "s"}` : undefined}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className={cardClass}>
          <h2 className="mb-3 text-sm font-semibold text-zinc-900">Visits done, last 6 months</h2>
          {!d ? (
            <p className="text-sm text-zinc-500">Loading...</p>
          ) : (
            <div className="flex h-40 items-end gap-2" role="img" aria-label="Completed visits per month">
              {d.trend.map((t) => (
                <div key={t.month} className="flex flex-1 flex-col items-center gap-1">
                  <span className="text-xs font-medium text-zinc-700">{t.completed}</span>
                  <div
                    className={`w-full rounded-t ${t.month === month ? "bg-brand-blue" : "bg-blue-200"}`}
                    style={{ height: `${Math.max(2, (t.completed / maxTrend) * 110)}px` }}
                  />
                  <span className="text-[11px] text-zinc-500">{shortMonth(t.month)}</span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className={cardClass}>
          <h2 className="mb-3 text-sm font-semibold text-zinc-900">Most visits this month</h2>
          {!d ? (
            <p className="text-sm text-zinc-500">Loading...</p>
          ) : d.topStaff.length === 0 ? (
            <p className="text-sm text-zinc-500">No visits done this month yet.</p>
          ) : (
            <ol className="flex flex-col gap-2">
              {d.topStaff.map((s, i) => (
                <li key={s.staff_name} className="flex items-center justify-between gap-2 text-sm">
                  <span className="text-zinc-800">
                    <span className="mr-2 inline-block w-5 text-zinc-400">{i + 1}.</span>
                    {s.staff_name}
                  </span>
                  <span className="font-semibold text-zinc-900">{s.completed}</span>
                </li>
              ))}
            </ol>
          )}
          {d && (
            <p className="mt-3 text-xs text-zinc-500">
              Full-time visits {d.completedByType.fullTime} · part-time {d.completedByType.partTime}
            </p>
          )}
        </section>
      </div>

      <section className={cardClass}>
        <h2 className="mb-3 text-sm font-semibold text-zinc-900">Visits done each day, {monthLabel(month)}</h2>
        {!d ? (
          <p className="text-sm text-zinc-500">Loading...</p>
        ) : d.daily.length === 0 ? (
          <p className="text-sm text-zinc-500">No visits done this month yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <div className="flex h-32 min-w-[36rem] items-end gap-1" role="img" aria-label="Completed visits per day">
              {d.daily.map((x) => (
                <div key={x.day} className="flex flex-1 flex-col items-center gap-1" title={`${x.day}: ${x.completed}`}>
                  <div className="w-full rounded-t bg-green-400" style={{ height: `${Math.max(2, (x.completed / maxDay) * 90)}px` }} />
                  <span className="text-[10px] text-zinc-500">{Number(x.day.slice(8, 10))}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
