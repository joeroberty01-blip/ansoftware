"use client";

import { useEffect, useState } from "react";
import { DeadlineBadge } from "./tenders-tab";
import { CATEGORY_LABEL, StatCard, cardClass, fmtDate, getJson, money, monthLabel, todayIso } from "./ui";

interface Overview {
  month: string;
  monthIncome: string;
  monthExpenses: string;
  yearIncome: string;
  yearExpenses: string;
  expensesByCategory: { category: string; total: string }[];
  trend: { month: string; income: string; expenses: string }[];
  activeClients: number;
  monthlyContractValue: string;
  openTenders: number;
  closingSoon: { id: string; title: string; deadline_date: string; deadline_time: string | null }[];
  submittedTenders: number;
}

function shortMonth(m: string) {
  const [y, mo] = m.split("-").map(Number);
  return new Date(Date.UTC(y, mo - 1, 1)).toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" });
}

export function OverviewTab({ onOpenTab }: { onOpenTab: (tab: string) => void }) {
  const [month, setMonth] = useState(todayIso().slice(0, 7));
  const [data, setData] = useState<Overview | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getJson(`/api/an-group/overview?month=${month}`)
      .then((d) => !cancelled && setData(d))
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [month]);

  if (failed) return <p className="text-sm text-red-600">Couldn&apos;t load the overview.</p>;
  if (!data) return <p className="text-sm text-zinc-500">Loading...</p>;

  const profit = Number(data.monthIncome) - Number(data.monthExpenses);
  const yearProfit = Number(data.yearIncome) - Number(data.yearExpenses);
  const maxTrend = Math.max(1, ...data.trend.flatMap((t) => [Number(t.income), Number(t.expenses)]));
  const maxCat = Math.max(1, ...data.expensesByCategory.map((c) => Number(c.total)));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <label className="text-sm text-zinc-600" htmlFor="ov-month">Month</label>
        <input
          id="ov-month"
          type="month"
          value={month}
          onChange={(e) => e.target.value && setMonth(e.target.value)}
          className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm"
        />
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label={`Income, ${monthLabel(data.month)}`} value={money(data.monthIncome)} tone="good" />
        <StatCard label={`Expenses, ${monthLabel(data.month)}`} value={money(data.monthExpenses)} />
        <StatCard
          label={profit >= 0 ? "Profit this month" : "Loss this month"}
          value={money(Math.abs(profit))}
          tone={profit >= 0 ? "good" : "bad"}
        />
        <StatCard
          label={`${data.month.slice(0, 4)} so far (${yearProfit >= 0 ? "profit" : "loss"})`}
          value={money(Math.abs(yearProfit))}
          sub={`In ${money(data.yearIncome)} · Out ${money(data.yearExpenses)}`}
          tone={yearProfit >= 0 ? "plain" : "bad"}
        />
        <StatCard
          label="Active cleaning clients"
          value={String(data.activeClients)}
          sub={Number(data.monthlyContractValue) ? `${money(data.monthlyContractValue)} / month in contracts` : undefined}
        />
        <StatCard label="Open tenders" value={String(data.openTenders)} tone={data.closingSoon.length ? "warn" : "plain"} />
        <StatCard label="Submitted, awaiting result" value={String(data.submittedTenders)} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className={cardClass}>
          <h2 className="mb-3 text-sm font-semibold text-zinc-900">Income vs expenses (6 months)</h2>
          <div className="flex flex-col gap-2">
            {data.trend.map((t) => (
              <div key={t.month} className="grid grid-cols-[3rem_1fr] items-center gap-2 text-xs">
                <span className="text-zinc-500">{shortMonth(t.month)}</span>
                <div className="flex flex-col gap-0.5">
                  <div className="flex items-center gap-2">
                    <div className="h-2.5 rounded bg-green-500" style={{ width: `${(Number(t.income) / maxTrend) * 100}%`, minWidth: Number(t.income) ? 4 : 0 }} />
                    <span className="whitespace-nowrap text-zinc-600">{money(t.income)}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="h-2.5 rounded bg-red-400" style={{ width: `${(Number(t.expenses) / maxTrend) * 100}%`, minWidth: Number(t.expenses) ? 4 : 0 }} />
                    <span className="whitespace-nowrap text-zinc-600">{money(t.expenses)}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
          <p className="mt-3 flex gap-4 text-xs text-zinc-500">
            <span><span className="mr-1 inline-block h-2 w-2 rounded bg-green-500" />Income</span>
            <span><span className="mr-1 inline-block h-2 w-2 rounded bg-red-400" />Expenses</span>
          </p>
        </div>

        <div className="flex flex-col gap-4">
          <div className={cardClass}>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-zinc-900">Tender deadlines (next 14 days)</h2>
              <button type="button" onClick={() => onOpenTab("tenders")} className="text-xs font-medium text-brand-blue">
                All tenders →
              </button>
            </div>
            {data.closingSoon.length === 0 ? (
              <p className="text-sm text-zinc-500">No open tender closes in the next 14 days.</p>
            ) : (
              <ul className="divide-y divide-zinc-100">
                {data.closingSoon.map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                    <span className="min-w-0 truncate">{t.title}</span>
                    <span className="flex shrink-0 items-center gap-2 text-xs text-zinc-500">
                      {fmtDate(t.deadline_date)} {t.deadline_time ?? ""}
                      <DeadlineBadge status={null} deadline={t.deadline_date} />
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className={cardClass}>
            <h2 className="mb-3 text-sm font-semibold text-zinc-900">Expenses by category, {monthLabel(data.month)}</h2>
            {data.expensesByCategory.length === 0 ? (
              <p className="text-sm text-zinc-500">No expenses this month.</p>
            ) : (
              <div className="flex flex-col gap-2">
                {data.expensesByCategory.map((c) => (
                  <div key={c.category} className="text-xs">
                    <div className="mb-0.5 flex justify-between">
                      <span className="text-zinc-700">{CATEGORY_LABEL[c.category] ?? c.category}</span>
                      <span className="text-zinc-600">{money(c.total)}</span>
                    </div>
                    <div className="h-2 rounded bg-zinc-100">
                      <div className="h-2 rounded bg-brand-blue" style={{ width: `${(Number(c.total) / maxCat) * 100}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
