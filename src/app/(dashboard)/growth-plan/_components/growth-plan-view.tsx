"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  AlertTriangle,
  BarChart3,
  CalendarClock,
  Heart,
  ClipboardList,
  Lightbulb,
  Megaphone,
  RotateCcw,
  StickyNote,
  TrendingUp,
  Trophy,
  UserPlus,
  Users,
  Wallet,
  type LucideIcon,
} from "@/components/icons";
import {
  CHANNELS,
  DEADLINES,
  DEFAULT_PLAN,
  FOUNDATIONS,
  MONTHS,
  RECOMMENDATIONS,
  SERVICES,
  computePlan,
  deadlineLabel,
  fmtM,
  fmtN,
  loadPlan,
  planSummary,
  savePlan,
  type Impact,
  type PlanState,
} from "@/lib/growth-plan";

const inputClass =
  "w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-brand-blue focus:outline-none";
const labelClass = "mb-1 block text-xs font-medium text-zinc-600";
const cardClass = "rounded-xl border border-zinc-200 bg-white p-4 shadow-sm sm:p-5";

export default function GrowthPlanView() {
  const [s, setS] = useState<PlanState>(loadPlan);
  const [copied, setCopied] = useState<"" | "summary" | "notes" | "failed">("");
  const r = useMemo(() => computePlan(s), [s]);

  useEffect(() => savePlan(s), [s]);

  const set = <K extends keyof PlanState>(key: K, value: PlanState[K]) =>
    setS((prev) => ({ ...prev, [key]: value }));
  const setIn = <K extends "price" | "mix" | "ch">(key: K, id: string, value: number) =>
    setS((prev) => ({ ...prev, [key]: { ...prev[key], [id]: value } }));

  const copy = (text: string, what: "summary" | "notes") => {
    navigator.clipboard.writeText(text).then(
      () => setCopied(what),
      () => setCopied("failed")
    );
    setTimeout(() => setCopied(""), 1800);
  };

  const careGap = r.careNeed - r.careRev;
  const cleanGap = r.cleanNeed - r.cleanRev;
  const deadline = deadlineLabel(r.dl);

  return (
    <div className="flex flex-col gap-6 p-4 sm:p-6">
      {/* Hero */}
      <div className="relative overflow-hidden rounded-3xl bg-brand-blue p-6 text-white shadow-lg sm:p-8">
        <div className="pointer-events-none absolute -top-16 -right-10 h-56 w-56 rounded-full bg-white/10" />
        <div className="pointer-events-none absolute -bottom-20 right-40 h-44 w-44 rounded-full bg-brand-orange/25" />
        <div className="relative flex flex-col gap-6 xl:flex-row xl:items-center xl:justify-between">
          <div className="max-w-xl">
            <p className="text-sm font-medium text-blue-100">Growth Plan 2027 · draft · amounts in TZS</p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight text-white sm:text-4xl">
              {fmtM(r.need * 12)} a year
            </h1>
            <p className="mt-2 text-sm text-blue-100">
              {fmtM(r.need)} a month by {deadline}: {fmtM(s.target)} home care + {fmtM(s.cleanT)} cleaning
              {s.mode === "pro" ? ` profit at a ${s.margin}% margin` : ""}.
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <div className="flex rounded-full bg-white/15 p-1">
                {(["rev", "pro"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => set("mode", m)}
                    className={`rounded-full px-4 py-1.5 text-xs font-semibold whitespace-nowrap sm:text-sm ${
                      s.mode === m ? "bg-white text-brand-blue" : "text-white hover:bg-white/10"
                    }`}
                  >
                    {fmtM(r.tgt)} is {m === "rev" ? "revenue" : "profit"}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => copy(planSummary(s, r), "summary")}
                className="rounded-full bg-brand-orange px-4 py-2 text-xs font-semibold whitespace-nowrap text-white hover:bg-brand-orange-dark sm:text-sm"
              >
                {copied === "summary" ? "Copied" : copied === "failed" ? "Copy blocked" : "Copy summary"}
              </button>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3 xl:w-[520px]">
            <HeroTile label="Clients needed" value={fmtN(r.clients)} sub="served each month" />
            <HeroTile label="Before 1 March" value={fmtN(r.toLand)} sub="clients to land" />
            <HeroTile label="2027 total" value={fmtM(r.year2027)} sub="on this roadmap" />
          </div>
        </div>
      </div>

      {/* Funnel + settings */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className={`${cardClass} lg:col-span-2`}>
          <SectionTitle icon={TrendingUp}>Sales funnel</SectionTitle>
          <p className="mb-4 text-sm text-zinc-500">
            {s.lead}% of people reached become leads, and {s.close}% of leads become clients.
          </p>
          <div className="flex flex-col gap-2.5">
            <FunnelRow label="Targeted reaches" value={fmtN(r.reach)} pct={100} tone="bg-brand-blue-dark" />
            <FunnelRow label="Leads" value={fmtN(r.leads)} pct={78} tone="bg-brand-blue" />
            <FunnelRow label="Clients" value={fmtN(r.clients)} pct={56} tone="bg-sky-600" />
            <FunnelRow label="Revenue a month" value={fmtM(r.rev)} pct={38} tone="bg-brand-orange" />
          </div>
          <p className="mt-4 rounded-lg bg-brand-blue-light px-3 py-2 text-xs text-brand-blue">
            That&apos;s if every client had to be won new in one month. Once clients stay {s.stay} months on
            average, about {fmtN(r.steadyReach)} reaches a month keep you there.
          </p>
        </div>

        <div className={cardClass}>
          <SectionTitle icon={ClipboardList}>Plan settings</SectionTitle>
          <div className="grid grid-cols-2 gap-3">
            <NumField id="target" label="Home care target (M/month)" value={s.target} onChange={(v) => set("target", v)} />
            <NumField id="cleanT" label="Cleaning target (M/month)" value={s.cleanT} onChange={(v) => set("cleanT", v)} />
            <NumField id="cur" label="Revenue today (M/month)" value={s.cur} step={0.5} onChange={(v) => set("cur", v)} />
            <div>
              <label htmlFor="dl" className={labelClass}>Deadline</label>
              <select id="dl" value={r.dl} onChange={(e) => set("dl", Number(e.target.value))} className={inputClass}>
                {DEADLINES.map((d) => (
                  <option key={d.value} value={d.value}>{d.label}</option>
                ))}
              </select>
            </div>
            <NumField id="lead" label="Reaches → leads (%)" value={s.lead} step={0.1} onChange={(v) => set("lead", v)} />
            <NumField id="close" label="Leads → clients (%)" value={s.close} onChange={(v) => set("close", v)} />
            <NumField id="stay" label="Months a client stays" value={s.stay} onChange={(v) => set("stay", v)} />
            <NumField id="margin" label="Profit margin (%)" value={s.margin} onChange={(v) => set("margin", v)} />
          </div>
          <div className="mt-4 flex items-center justify-between gap-3">
            <p className="text-xs text-zinc-400">Saved in this browser. Margin and months-a-client-stays are assumptions.</p>
            <button
              type="button"
              onClick={() => setS({ ...structuredClone(DEFAULT_PLAN), notes: s.notes })}
              className="flex shrink-0 items-center gap-1.5 rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset
            </button>
          </div>
        </div>
      </div>

      {/* Key numbers */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={Wallet} color="blue" label="Revenue needed" value={fmtM(r.need)} sub={`a month · ${(s.cur > 0 ? r.need / s.cur : 0).toFixed(1)}× today's ${fmtM(s.cur)}`} />
        <StatCard icon={UserPlus} color="orange" label="New clients a month" value={fmtN(r.newSteady)} sub="at steady state" />
        <StatCard icon={Megaphone} color="green" label="Reaches a month" value={fmtN(r.steadyReach)} sub={`steady state · ${fmtN(r.reach / 4.33)} a week while growing`} />
        <StatCard icon={Users} color="purple" label="Staff needed" value={fmtN(r.staffNeed)} sub={`your plan: ${fmtN(s.staffT)}`} />
      </div>

      {(careGap > 0.05 || cleanGap > 0.05) && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <div>
            {careGap > 0.05 && (
              <p>Home care is {fmtM(careGap)} short of {fmtM(r.careNeed)}: add about {fmtN(Math.ceil(careGap / (s.price.c12 || 1)))} more 12-hour clients.</p>
            )}
            {cleanGap > 0.05 && (
              <p>Cleaning is {fmtM(cleanGap)} short of {fmtM(r.cleanNeed)}: add about {fmtN(Math.ceil(cleanGap / (s.price.perm || 1)))} more permanent cleaning clients.</p>
            )}
          </div>
        </div>
      )}

      {/* Service mix */}
      <div className={cardClass}>
        <SectionTitle icon={BarChart3}>Service mix</SectionTitle>
        <p className="mb-4 text-sm text-zinc-500">
          Home care and cleaning each have their own target. Set how many clients of each kind you plan for.
        </p>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
          <div className="overflow-x-auto lg:col-span-3">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-zinc-200 text-left text-xs text-zinc-500">
                  <th className="py-2 pr-3 font-medium">Service</th>
                  <th className="py-2 pr-3 font-medium">Price / month (M)</th>
                  <th className="py-2 pr-3 font-medium">Clients</th>
                  <th className="py-2 text-right font-medium">Revenue</th>
                </tr>
              </thead>
              <tbody>
                {SERVICES.map((sv) => (
                  <tr key={sv.id} className="border-b border-zinc-100 last:border-0">
                    <td className="py-2 pr-3">
                      <p className="font-medium text-zinc-900">{sv.name}</p>
                      <p className="text-xs text-zinc-400">{sv.side === "care" ? "Home care" : "Cleaning (usafi)"}</p>
                    </td>
                    <td className="py-2 pr-3">
                      <input aria-label={`${sv.name} price`} type="number" min={0} step={0.05} value={s.price[sv.id]} onChange={(e) => setIn("price", sv.id, Number(e.target.value) || 0)} className={`${inputClass} max-w-[110px]`} />
                    </td>
                    <td className="py-2 pr-3">
                      <input aria-label={`${sv.name} clients`} type="number" min={0} step={1} value={s.mix[sv.id]} onChange={(e) => setIn("mix", sv.id, Number(e.target.value) || 0)} className={`${inputClass} max-w-[90px]`} />
                    </td>
                    <td className="py-2 text-right font-semibold whitespace-nowrap text-zinc-900">{fmtM(s.price[sv.id] * s.mix[sv.id])}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-3 text-xs text-zinc-400">
              Confirm the cleaning prices: 3M a month and 750k a job are high next to care. Lower prices mean more cleaning clients.
            </p>
          </div>
          <div className="flex flex-col gap-4 lg:col-span-2">
            <TargetBar label="Home care" value={r.careRev} target={r.careNeed} tone="bg-brand-blue" />
            <TargetBar label="Cleaning (usafi)" value={r.cleanRev} target={r.cleanNeed} tone="bg-brand-orange" />
            <TargetBar label="Total" value={r.rev} target={r.need} tone="bg-brand-blue-dark" />
            <p className="text-xs text-zinc-500">At a {s.margin}% margin this mix makes about {fmtM(r.profit)} profit a month.</p>
          </div>
        </div>
      </div>

      {/* Roadmap + March milestone */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className={`${cardClass} lg:col-span-2`}>
          <SectionTitle icon={CalendarClock}>Road to {deadline}</SectionTitle>
          <p className="mb-4 text-sm text-zinc-500">
            From {fmtM(s.cur)} today to {fmtM(r.need)} a month: about {fmtM((r.need - s.cur) / r.dl)} more revenue each month.
          </p>
          <div className="flex h-52 items-end gap-2 border-b border-zinc-200 pt-6">
            {r.ramp.map((v, i) => {
              const max = Math.max(...r.ramp, 1);
              const tone = i === r.dl - 1 ? "bg-brand-blue-dark" : i === 1 ? "bg-brand-orange" : "bg-brand-blue/70";
              return (
                <div key={i} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end">
                  <span className="mb-1 text-[11px] font-semibold whitespace-nowrap text-zinc-700">{fmtM(v)}</span>
                  <div className={`w-full rounded-t-md ${tone} transition-all duration-500`} style={{ height: `${(v / max) * 80}%` }} />
                </div>
              );
            })}
          </div>
          <div className="mt-1.5 flex gap-2">
            {MONTHS.slice(0, r.dl).map((m) => (
              <span key={m} className="min-w-0 flex-1 text-center text-xs text-zinc-500">{m}</span>
            ))}
          </div>
          <p className="mt-3 text-xs text-zinc-400">Orange is the end of February (the March milestone). Check yourself against every bar at month end.</p>
        </div>

        <div className="flex flex-col gap-4">
          <div className="rounded-2xl bg-brand-orange p-5 text-white shadow-sm">
            <p className="text-xs font-semibold tracking-wide text-orange-50 uppercase">Clients to land before 1 March 2027</p>
            <p className="font-display mt-1 text-5xl leading-none font-bold">{fmtN(r.toLand)}</p>
            <p className="mt-2 text-sm text-orange-50">
              {fmtN(r.grow)} to grow and {fmtN(r.replace)} to replace clients who leave: about {fmtN(r.byMarch)} active clients on 1 March (today about {fmtN(r.now)}).
            </p>
          </div>
          <div className={`${cardClass} grid grid-cols-2 gap-3`}>
            <MiniStat label="New clients a week" value={r.perWeekToMarch.toFixed(1)} sub="until March" />
            <MiniStat label="New clients a month" value={fmtN(r.newPerMonthPush)} sub="to hit the deadline" />
            <MiniStat label="Reaches a month" value={fmtN(r.pushReach)} sub="during the push" />
            <MiniStat label="End of February" value={fmtM(r.ramp[1] ?? 0)} sub="revenue a month" />
          </div>
        </div>
      </div>

      {/* Channels + staffing */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className={cardClass}>
          <SectionTitle icon={Megaphone}>Where the reaches come from</SectionTitle>
          <p className="mb-4 text-sm text-zinc-500">Each channel&apos;s share of {fmtN(r.reach)} reaches a month.</p>
          <div className="flex flex-col gap-3">
            {CHANNELS.map((c) => {
              const pct = Number(s.ch[c.id]) || 0;
              return (
                <div key={c.id} className="grid grid-cols-[minmax(0,1fr)_72px] items-center gap-x-3 gap-y-1">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-zinc-900">{c.name}</p>
                    <p className="truncate text-xs text-zinc-400">{c.measure}</p>
                  </div>
                  <div className="relative">
                    <input aria-label={`${c.name} share`} type="number" min={0} max={100} value={pct} onChange={(e) => setIn("ch", c.id, Number(e.target.value) || 0)} className={`${inputClass} pr-6 text-right`} />
                    <span className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-xs text-zinc-400">%</span>
                  </div>
                  <div className="col-span-2 flex items-center gap-2">
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-zinc-100">
                      <div className="h-full rounded-full bg-brand-blue transition-all duration-500" style={{ width: `${Math.min(pct, 100)}%` }} />
                    </div>
                    <span className="w-20 text-right text-xs font-semibold text-zinc-700">{fmtN((r.reach * pct) / 100)}</span>
                  </div>
                </div>
              );
            })}
          </div>
          <p className={`mt-3 text-xs ${r.channelTotal === 100 ? "text-zinc-400" : "font-semibold text-red-600"}`}>
            {r.channelTotal === 100 ? "Shares add up to 100%." : `Shares add up to ${r.channelTotal}%. Adjust them to 100%.`}
          </p>
        </div>

        <div className={cardClass}>
          <SectionTitle icon={Users}>Staffing</SectionTitle>
          <p className="mb-4 text-sm text-zinc-500">How many people this service mix needs, so you hire in step with clients.</p>
          <div className="grid grid-cols-2 gap-3">
            <NumField id="staffT" label="Staff in your plan" value={s.staffT} onChange={(v) => set("staffT", v)} />
            <NumField id="sup" label="Field staff per office role" value={s.sup} onChange={(v) => set("sup", v)} />
            <NumField id="r24" label="Caregivers per 24-hr client" value={s.r24} step={0.5} onChange={(v) => set("r24", v)} />
            <NumField id="r12" label="Caregivers per 12-hr client" value={s.r12} step={0.5} onChange={(v) => set("r12", v)} />
            <NumField id="rPerm" label="Cleaners per permanent client" value={s.rPerm} step={0.5} onChange={(v) => set("rPerm", v)} />
            <NumField id="jobs" label="One-time jobs per cleaner a month" value={s.jobs} onChange={(v) => set("jobs", v)} />
          </div>
          <div className="mt-4 grid grid-cols-3 gap-3">
            <MiniStat label="Field staff" value={fmtN(Math.ceil(r.field))} sub="caregivers and cleaners" />
            <MiniStat label="Office" value={fmtN(r.office)} sub="supervisors and admin" />
            <MiniStat label="Revenue per staff" value={`${fmtN(r.revPerStaff * 1000)}k`} sub="a month" />
          </div>
          <div className="mt-4">
            <TargetBar label="Staff needed vs your plan" value={r.staffNeed} target={s.staffT} tone="bg-brand-blue" unit="" />
          </div>
          {s.staffT > r.staffNeed * 1.15 && (
            <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
              {fmtN(s.staffT)} staff on {fmtM(r.rev)} is about {fmtN(r.revPerStaff * 1000)}k per person a month, to cover salary, transport, training and profit. At your prices {fmtN(s.staffT)} staff can support about {fmtM(r.staffCapRev)} revenue: hire towards {fmtN(s.staffT)} as clients grow.
            </p>
          )}
          {r.staffNeed > s.staffT && (
            <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
              This mix needs {fmtN(r.staffNeed - s.staffT)} more staff than your plan. Start recruiting and training early.
            </p>
          )}
          <p className="mt-3 text-xs text-zinc-400">A 24-hour client needs about 3 people on rotation and a 12-hour client about 1.5, to cover days off.</p>
        </div>
      </div>

      {/* Foundations */}
      <div className={cardClass}>
        <SectionTitle icon={Trophy}>Foundations that hold the plan up</SectionTitle>
        <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {FOUNDATIONS.map((f) => (
            <div key={f.title} className="rounded-xl bg-zinc-50 p-4">
              <p className="text-sm font-semibold text-zinc-900">{f.title}</p>
              <p className="mt-1 text-xs text-zinc-500">{f.text}</p>
              <p className="mt-3 text-xs font-semibold text-brand-blue">KPI: {f.kpi}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Recommendations */}
      <div className={cardClass}>
        <SectionTitle icon={Lightbulb}>Expert recommendations (mapendekezo)</SectionTitle>
        <p className="mb-2 text-sm text-zinc-500">Ranked by how much they move the target.</p>
        <ul className="divide-y divide-zinc-100">
          {RECOMMENDATIONS.map((rec) => (
            <li key={rec.title} className="flex flex-col gap-1.5 py-3 sm:flex-row sm:items-start sm:gap-4">
              <ImpactBadge impact={rec.impact} />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-zinc-900">{rec.title}</p>
                <p className="mt-0.5 text-sm text-zinc-500">{rec.text}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>

      {/* Brand kit + notes */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className={cardClass}>
          <SectionTitle icon={Heart}>Brand kit</SectionTitle>
          <div className="mt-2 flex flex-col gap-4 sm:flex-row sm:items-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/brand/afya-nyumbani-logo-3d.png"
              alt="Afya Nyumbani logo: orange house with a cream cross, navy stethoscope"
              width={640}
              height={639}
              className="h-32 w-32 shrink-0 rounded-2xl bg-brand-orange-light object-contain p-3"
            />
            <div className="grid min-w-0 flex-1 grid-cols-3 gap-2">
              {[
                ["Brand blue", "#0D4EA6", "bg-brand-blue text-white"],
                ["Blue dark", "#0A3D80", "bg-brand-blue-dark text-white"],
                ["Blue light", "#E8F0FB", "bg-brand-blue-light text-brand-blue"],
                ["Brand orange", "#F58220", "bg-brand-orange text-white"],
                ["Orange dark", "#D96F10", "bg-brand-orange-dark text-white"],
                ["Orange light", "#FEF1E5", "bg-brand-orange-light text-brand-orange-dark"],
              ].map(([name, hex, cls]) => (
                <div key={hex} className={`rounded-lg px-2.5 pt-6 pb-2 ${cls}`}>
                  <p className="truncate text-xs font-semibold">{name}</p>
                  <p className="text-[11px] opacity-80">{hex}</p>
                </div>
              ))}
            </div>
          </div>
          <ul className="mt-4 grid grid-cols-1 gap-2 text-sm text-zinc-600 sm:grid-cols-2">
            <li><span className="font-semibold text-zinc-900">Type:</span> Sora for headings, Plus Jakarta Sans for text, as in this app.</li>
            <li><span className="font-semibold text-zinc-900">Voice:</span> warm, calm, expert. Swahili first; talk to the family deciding.</li>
            <li><span className="font-semibold text-zinc-900">Show it on:</span> uniforms, ID badges, WhatsApp and Google profiles, vehicles, invoices.</li>
            <li><span className="font-semibold text-zinc-900">Proof:</span> real family stories only with written consent; no stock &ldquo;patients&rdquo;.</li>
          </ul>
        </div>

        <div className={cardClass}>
          <div className="flex items-center justify-between gap-3">
            <SectionTitle icon={StickyNote}>Notes and additions</SectionTitle>
            <button
              type="button"
              onClick={() => copy(s.notes, "notes")}
              className="mb-3 rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
            >
              {copied === "notes" ? "Copied" : "Copy notes"}
            </button>
          </div>
          <textarea
            id="notes"
            value={s.notes}
            onChange={(e) => set("notes", e.target.value)}
            rows={9}
            placeholder="Andika hapa… new services, partners, price changes"
            className={`${inputClass} resize-y`}
          />
          <p className="mt-2 text-xs text-zinc-400">Saved in this browser only. Copy them out to keep or share.</p>
        </div>
      </div>
    </div>
  );
}

function SectionTitle({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return (
    <h2 className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-zinc-900">
      <Icon className="h-4 w-4 text-brand-blue" />
      {children}
    </h2>
  );
}

function HeroTile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-2xl bg-white/15 p-4 backdrop-blur-sm">
      <p className="text-[11px] font-semibold tracking-wide text-blue-100 uppercase">{label}</p>
      <p className="font-display mt-1 text-2xl leading-tight font-bold text-white">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-blue-100">{sub}</p>}
    </div>
  );
}

const STAT_COLORS: Record<string, string> = {
  blue: "bg-brand-blue-light text-brand-blue",
  orange: "bg-brand-orange-light text-brand-orange",
  green: "bg-green-50 text-green-600",
  purple: "bg-purple-50 text-purple-600",
};

function StatCard({ icon: Icon, color, label, value, sub }: { icon: LucideIcon; color: string; label: string; value: string; sub?: string }) {
  return (
    <div className="flex items-center gap-4 rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm sm:p-5">
      <span className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl ${STAT_COLORS[color]}`}>
        <Icon className="h-7 w-7" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-semibold tracking-wide text-zinc-500 uppercase">{label}</p>
        <p className="font-display text-2xl leading-tight font-bold whitespace-nowrap text-zinc-900 sm:text-[26px]">{value}</p>
        {sub && <p className="truncate text-xs text-zinc-400">{sub}</p>}
      </div>
    </div>
  );
}

function MiniStat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="min-w-0 rounded-lg bg-zinc-50 p-3">
      <p className="truncate text-xs text-zinc-500">{label}</p>
      <p className="font-display text-lg font-bold text-zinc-900">{value}</p>
      {sub && <p className="truncate text-xs text-zinc-400">{sub}</p>}
    </div>
  );
}

function FunnelRow({ label, value, pct, tone }: { label: string; value: string; pct: number; tone: string }) {
  return (
    <div className="flex justify-center">
      <div
        className={`flex h-12 items-center justify-between gap-3 rounded-xl px-4 text-white shadow-sm ${tone}`}
        style={{ width: `${pct}%`, minWidth: "13rem" }}
      >
        <span className="truncate text-xs font-medium opacity-90 sm:text-sm">{label}</span>
        <span className="font-display text-lg font-bold whitespace-nowrap sm:text-xl">{value}</span>
      </div>
    </div>
  );
}

function TargetBar({ label, value, target, tone, unit = "M" }: { label: string; value: number; target: number; tone: string; unit?: string }) {
  const top = Math.max(value, target) * 1.1 || 1;
  const fmt = unit === "M" ? fmtM : fmtN;
  const short = value < target - 0.05;
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between gap-2 text-xs">
        <span className="font-medium text-zinc-700">{label}</span>
        <span className={short ? "font-semibold text-amber-700" : "font-semibold text-green-700"}>
          {fmt(value)} of {fmt(target)}
        </span>
      </div>
      <div className="relative h-3 overflow-hidden rounded-full bg-zinc-100">
        <div className={`h-full rounded-full ${tone} transition-all duration-500`} style={{ width: `${(value / top) * 100}%` }} />
        <div className="absolute top-0 h-full border-r-2 border-zinc-900/60" style={{ left: `${(target / top) * 100}%` }} />
      </div>
    </div>
  );
}

function ImpactBadge({ impact }: { impact: Impact }) {
  const cls = {
    "Biggest impact": "bg-brand-orange-light text-brand-orange-dark",
    High: "bg-brand-blue-light text-brand-blue",
    Medium: "bg-zinc-100 text-zinc-600",
  }[impact];
  return (
    <span className={`inline-flex w-fit shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap sm:mt-0.5 sm:w-28 sm:justify-center ${cls}`}>
      {impact}
    </span>
  );
}

function NumField({ id, label, value, step = 1, onChange }: { id: string; label: string; value: number; step?: number; onChange: (v: number) => void }) {
  return (
    <div>
      <label htmlFor={id} className={labelClass}>{label}</label>
      <input
        id={id}
        type="number"
        min={0}
        step={step}
        value={value}
        onChange={(e) => {
          const v = parseFloat(e.target.value);
          if (!Number.isNaN(v)) onChange(v);
        }}
        className={inputClass}
      />
    </div>
  );
}
