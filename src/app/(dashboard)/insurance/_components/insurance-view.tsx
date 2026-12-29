"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ShieldCheck } from "@/components/icons";
import {
  CLAIM_STATUSES,
  CLAIM_STATUS_LABELS,
  CLAIM_STATUS_STYLES,
  COVER_STATE_LABELS,
  COVER_STATUSES,
  COVER_STATUS_LABELS,
  RELATIONSHIPS,
  RELATIONSHIP_LABELS,
  coverState,
  type ClaimStatus,
  type CoverStatus,
  type Relationship,
} from "@/lib/insurance";
import { shortDate } from "@/lib/billing-cycles";
import { tzs } from "@/lib/invoice-messages";
import type { ClaimRow, CoverRow, InsuranceSummary, PatientOption } from "@/lib/repo/insurance";

interface Data {
  summary: InsuranceSummary;
  covers: CoverRow[];
  claims: ClaimRow[];
  patients: PatientOption[];
}

interface CoverForm {
  patientId: string;
  insurer: string;
  planName: string;
  memberNumber: string;
  policyHolder: string;
  relationship: Relationship;
  validFrom: string;
  validTo: string;
  status: CoverStatus;
  notes: string;
}

interface ClaimForm {
  coverId: string;
  serviceDate: string;
  serviceDescription: string;
  amountClaimed: string;
  amountApproved: string;
  amountPaid: string;
  status: ClaimStatus;
  submittedOn: string;
  decidedOn: string;
  paidOn: string;
  rejectionReason: string;
  notes: string;
}

const input = "rounded border border-zinc-300 bg-white px-2 py-1.5 text-sm";
const label = "flex flex-col gap-1 text-xs font-medium text-zinc-600";
const card = "rounded-xl border border-zinc-200 bg-white p-5 shadow-sm";
const primary =
  "rounded-lg bg-brand-blue px-4 py-2 text-sm font-semibold text-white hover:bg-brand-blue-dark disabled:opacity-50";

const emptyCover = (): CoverForm => ({
  patientId: "",
  insurer: "",
  planName: "",
  memberNumber: "",
  policyHolder: "",
  relationship: "SELF",
  validFrom: "",
  validTo: "",
  status: "ACTIVE",
  notes: "",
});

const emptyClaim = (today: string): ClaimForm => ({
  coverId: "",
  serviceDate: today,
  serviceDescription: "",
  amountClaimed: "",
  amountApproved: "",
  amountPaid: "",
  status: "DRAFT",
  submittedOn: "",
  decidedOn: "",
  paidOn: "",
  rejectionReason: "",
  notes: "",
});

const plain = (v: string) => v.replace(/,/g, "").replace(/\.00$/, "").trim();

export function InsuranceView({ today }: { today: string }) {
  const [data, setData] = useState<Data | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [tab, setTab] = useState<"claims" | "covers">("claims");
  const [claimFilter, setClaimFilter] = useState<"ALL" | "OPEN" | ClaimStatus>("OPEN");
  const [search, setSearch] = useState("");

  const [cover, setCover] = useState<CoverForm>(emptyCover);
  const [editingCover, setEditingCover] = useState<string | null>(null);
  const [coverError, setCoverError] = useState<string | null>(null);

  const [claim, setClaim] = useState<ClaimForm>(() => emptyClaim(today));
  const [editingClaim, setEditingClaim] = useState<string | null>(null);
  const [claimError, setClaimError] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    fetch("/api/insurance")
      .then(async (r) => ({ ok: r.ok, json: await r.json().catch(() => ({})) }))
      .then((res) => {
        if (!alive) return;
        if (!res.ok) {
          setLoadError(res.json.error ?? "Could not load Afya Insurance.");
          return;
        }
        setLoadError(null);
        setData(res.json);
      })
      .catch(() => alive && setLoadError("Network error."));
    return () => {
      alive = false;
    };
  }, [reload]);

  const refresh = () => setReload((n) => n + 1);

  const usableCovers = useMemo(
    () => (data?.covers ?? []).filter((c) => c.status !== "ENDED" || c.id === claim.coverId),
    [data, claim.coverId]
  );

  const q = search.trim().toLowerCase();
  const shownClaims = (data?.claims ?? []).filter((c) => {
    if (claimFilter === "OPEN" && !["DRAFT", "SUBMITTED", "APPROVED", "PARTLY_PAID"].includes(c.status)) return false;
    if (claimFilter !== "OPEN" && claimFilter !== "ALL" && c.status !== claimFilter) return false;
    return !q || `${c.patient_name} ${c.insurer} ${c.claim_number} ${c.member_number}`.toLowerCase().includes(q);
  });
  const shownCovers = (data?.covers ?? []).filter(
    (c) => !q || `${c.patient_name} ${c.insurer} ${c.member_number} ${c.patient_number ?? ""}`.toLowerCase().includes(q)
  );

  async function send(url: string, method: string, body: unknown): Promise<string | null> {
    setSaving(true);
    try {
      const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const json = await res.json().catch(() => ({}));
      return res.ok ? null : (json.error ?? "Could not save.");
    } catch {
      return "Network error.";
    } finally {
      setSaving(false);
    }
  }

  const saveCover = async (e: React.FormEvent) => {
    e.preventDefault();
    setCoverError(null);
    const err = await send(
      editingCover ? `/api/insurance/covers/${editingCover}` : "/api/insurance/covers",
      editingCover ? "PUT" : "POST",
      cover
    );
    if (err) return setCoverError(err);
    cancelCover();
    refresh();
  };

  const saveClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    setClaimError(null);
    const err = await send(
      editingClaim ? `/api/insurance/claims/${editingClaim}` : "/api/insurance/claims",
      editingClaim ? "PUT" : "POST",
      {
        ...claim,
        amountClaimed: claim.amountClaimed.replace(/,/g, "").trim(),
        amountApproved: claim.amountApproved.replace(/,/g, "").trim(),
        amountPaid: claim.amountPaid.replace(/,/g, "").trim(),
      }
    );
    if (err) return setClaimError(err);
    cancelClaim();
    refresh();
  };

  const cancelCover = () => {
    setEditingCover(null);
    setCover(emptyCover());
    setCoverError(null);
  };
  const cancelClaim = () => {
    setEditingClaim(null);
    setClaim(emptyClaim(today));
    setClaimError(null);
  };

  const editCover = (c: CoverRow) => {
    setTab("covers");
    setEditingCover(c.id);
    setCoverError(null);
    setCover({
      patientId: c.patient_id,
      insurer: c.insurer,
      planName: c.plan_name ?? "",
      memberNumber: c.member_number,
      policyHolder: c.policy_holder ?? "",
      relationship: c.relationship,
      validFrom: c.valid_from ?? "",
      validTo: c.valid_to ?? "",
      status: c.status,
      notes: c.notes ?? "",
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const editClaim = (c: ClaimRow) => {
    setTab("claims");
    setEditingClaim(c.id);
    setClaimError(null);
    setClaim({
      coverId: c.cover_id,
      serviceDate: c.service_date,
      serviceDescription: c.service_description,
      amountClaimed: plain(c.amount_claimed),
      amountApproved: c.amount_approved ? plain(c.amount_approved) : "",
      amountPaid: Number(c.amount_paid) > 0 ? plain(c.amount_paid) : "",
      status: c.status,
      submittedOn: c.submitted_on ?? "",
      decidedOn: c.decided_on ?? "",
      paidOn: c.paid_on ?? "",
      rejectionReason: c.rejection_reason ?? "",
      notes: c.notes ?? "",
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const newClaimFor = (c: CoverRow) => {
    setTab("claims");
    setEditingClaim(null);
    setClaim({ ...emptyClaim(today), coverId: c.id });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const s = data?.summary;

  return (
    <div className="flex flex-col gap-6 p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-zinc-900">
            <ShieldCheck className="h-6 w-6 text-brand-blue" /> Afya Insurance
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-zinc-500">
            Patients who pay through health insurance: their insurer and member number, and the claims we send for their
            care, from the first draft until the insurer has paid. Nothing is deleted: a cover is marked Ended and a
            claim Cancelled.
          </p>
        </div>
        <Link
          href="/patients"
          className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
        >
          Patients
        </Link>
      </div>

      {loadError && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{loadError}</p>}

      {s && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <Stat title="Insured patients" value={String(s.insured_patients)} note={s.ending_soon ? `${s.ending_soon} cover(s) end within 30 days` : "covers in force"} />
          <Stat title="With the insurer" value={String(s.awaiting_decision_count)} note={`TZS ${tzs(s.awaiting_decision_amount)} awaiting a decision`} />
          <Stat title="Approved, not paid" value={`TZS ${tzs(s.owed_amount)}`} note="the insurer still owes us" tone="amber" />
          <Stat title="Rejected claims" value={String(s.rejected_count)} note="may need a reply or a new claim" tone={s.rejected_count ? "red" : undefined} />
          <Stat title="Paid this year" value={`TZS ${tzs(s.paid_this_year)}`} note="received from insurers" tone="green" />
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {(["claims", "covers"] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`rounded-full px-4 py-1.5 text-sm font-semibold ${
              tab === t ? "bg-brand-blue text-white" : "border border-zinc-300 text-zinc-700 hover:bg-zinc-50"
            }`}
          >
            {t === "claims" ? "Claims" : "Insured patients"}
          </button>
        ))}
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search patient, insurer, member no. or claim no."
          className={`${input} ml-auto w-full sm:w-80`}
        />
      </div>

      {tab === "covers" ? (
        <>
          <form onSubmit={saveCover} className={`${card} flex flex-col gap-3`}>
            <h2 className="text-sm font-semibold text-zinc-900">
              {editingCover ? "Edit insurance details" : "Add a patient's insurance"}
            </h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <label className={label}>
                Patient
                <select value={cover.patientId} onChange={(e) => setCover({ ...cover, patientId: e.target.value })} className={input}>
                  <option value="">-- choose patient --</option>
                  {(data?.patients ?? []).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.full_name}
                      {p.patient_number ? ` (${p.patient_number})` : ""}
                    </option>
                  ))}
                </select>
              </label>
              <label className={label}>
                Insurance company
                <input value={cover.insurer} onChange={(e) => setCover({ ...cover, insurer: e.target.value })} placeholder="e.g. NHIF, Jubilee, AAR, Strategis" className={input} />
              </label>
              <label className={label}>
                Plan / package (optional)
                <input value={cover.planName} onChange={(e) => setCover({ ...cover, planName: e.target.value })} className={input} />
              </label>
              <label className={label}>
                Member / card number
                <input value={cover.memberNumber} onChange={(e) => setCover({ ...cover, memberNumber: e.target.value })} className={input} />
              </label>
              <label className={label}>
                Main member (if not the patient)
                <input value={cover.policyHolder} onChange={(e) => setCover({ ...cover, policyHolder: e.target.value })} className={input} />
              </label>
              <label className={label}>
                Patient is
                <select value={cover.relationship} onChange={(e) => setCover({ ...cover, relationship: e.target.value as Relationship })} className={input}>
                  {RELATIONSHIPS.map((r) => (
                    <option key={r} value={r}>
                      {RELATIONSHIP_LABELS[r]}
                    </option>
                  ))}
                </select>
              </label>
              <label className={label}>
                Cover starts
                <input type="date" value={cover.validFrom} onChange={(e) => setCover({ ...cover, validFrom: e.target.value })} className={input} />
              </label>
              <label className={label}>
                Cover ends
                <input type="date" value={cover.validTo} onChange={(e) => setCover({ ...cover, validTo: e.target.value })} className={input} />
              </label>
              <label className={label}>
                Status
                <select value={cover.status} onChange={(e) => setCover({ ...cover, status: e.target.value as CoverStatus })} className={input}>
                  {COVER_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {COVER_STATUS_LABELS[st]}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className={label}>
              Notes (optional)
              <input value={cover.notes} onChange={(e) => setCover({ ...cover, notes: e.target.value })} placeholder="e.g. needs pre-authorisation for visits over 5 days" className={input} />
            </label>
            {coverError && <p className="text-sm text-red-600">{coverError}</p>}
            <div className="flex items-center gap-3">
              <button type="submit" disabled={saving} className={primary}>
                {saving ? "Saving..." : editingCover ? "Save changes" : "Add insurance"}
              </button>
              {editingCover && (
                <button type="button" onClick={cancelCover} className="text-sm font-medium text-zinc-600">
                  Cancel
                </button>
              )}
            </div>
          </form>

          <div className={card}>
            <h2 className="mb-3 text-sm font-semibold text-zinc-900">Insured patients</h2>
            {!data ? (
              <p className="text-sm text-zinc-500">{loadError ? "" : "Loading..."}</p>
            ) : shownCovers.length === 0 ? (
              <p className="text-sm text-zinc-500">{data.covers.length === 0 ? "No insured patients yet. Add the first one above." : "Nothing matches your search."}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[820px] text-left text-sm">
                  <thead className="text-xs uppercase tracking-wide text-zinc-500">
                    <tr>
                      <th className="py-2 pr-3">Patient</th>
                      <th className="py-2 pr-3">Insurer / plan</th>
                      <th className="py-2 pr-3">Member no.</th>
                      <th className="py-2 pr-3">Cover</th>
                      <th className="py-2 pr-3 text-right">Claims</th>
                      <th className="py-2 pr-3 text-right">Insurer owes</th>
                      <th className="py-2" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {shownCovers.map((c) => {
                      const st = COVER_STATE_LABELS[coverState(c, today)];
                      return (
                        <tr key={c.id}>
                          <td className="py-2 pr-3">
                            <Link href={`/patients/${c.patient_id}`} className="font-medium text-brand-blue hover:underline">
                              {c.patient_name}
                            </Link>
                            {c.relationship !== "SELF" && (
                              <div className="text-xs text-zinc-500">
                                {RELATIONSHIP_LABELS[c.relationship]}
                                {c.policy_holder ? `: ${c.policy_holder}` : ""}
                              </div>
                            )}
                          </td>
                          <td className="py-2 pr-3">
                            {c.insurer}
                            {c.plan_name && <div className="text-xs text-zinc-500">{c.plan_name}</div>}
                          </td>
                          <td className="py-2 pr-3 font-mono text-xs">{c.member_number}</td>
                          <td className="py-2 pr-3">
                            <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${st.cls}`}>{st.text}</span>
                            <div className="mt-0.5 text-xs text-zinc-500">
                              {c.valid_from ? shortDate(c.valid_from) : "–"} to {c.valid_to ? shortDate(c.valid_to) : "open"}
                            </div>
                          </td>
                          <td className="py-2 pr-3 text-right">{c.claim_count}</td>
                          <td className="py-2 pr-3 text-right">{Number(c.owed) > 0 ? `TZS ${tzs(c.owed)}` : "–"}</td>
                          <td className="py-2 text-right whitespace-nowrap">
                            <button type="button" onClick={() => newClaimFor(c)} className="mr-3 text-xs font-semibold text-brand-blue">
                              New claim
                            </button>
                            <button type="button" onClick={() => editCover(c)} className="text-xs font-semibold text-zinc-600">
                              Edit
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      ) : (
        <>
          <form onSubmit={saveClaim} className={`${card} flex flex-col gap-3`}>
            <h2 className="text-sm font-semibold text-zinc-900">{editingClaim ? "Update claim" : "New claim"}</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <label className={label}>
                Patient and insurance
                <select value={claim.coverId} onChange={(e) => setClaim({ ...claim, coverId: e.target.value })} className={input}>
                  <option value="">-- choose --</option>
                  {usableCovers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.patient_name} · {c.insurer} · {c.member_number}
                    </option>
                  ))}
                </select>
              </label>
              <label className={label}>
                Date of care
                <input type="date" value={claim.serviceDate} onChange={(e) => setClaim({ ...claim, serviceDate: e.target.value })} className={input} />
              </label>
              <label className={label}>
                Care given
                <input value={claim.serviceDescription} onChange={(e) => setClaim({ ...claim, serviceDescription: e.target.value })} placeholder="e.g. Home nursing, 5 visits" className={input} />
              </label>
              <label className={label}>
                Amount claimed (TZS)
                <input inputMode="decimal" value={claim.amountClaimed} onChange={(e) => setClaim({ ...claim, amountClaimed: e.target.value })} className={input} />
              </label>
              <label className={label}>
                Status
                <select value={claim.status} onChange={(e) => setClaim({ ...claim, status: e.target.value as ClaimStatus })} className={input}>
                  {CLAIM_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {CLAIM_STATUS_LABELS[st]}
                    </option>
                  ))}
                </select>
              </label>
              {["APPROVED", "PARTLY_PAID", "PAID"].includes(claim.status) && (
                <>
                  <label className={label}>
                    Amount approved (TZS)
                    <input inputMode="decimal" value={claim.amountApproved} onChange={(e) => setClaim({ ...claim, amountApproved: e.target.value })} placeholder="leave empty = the full amount" className={input} />
                  </label>
                  <label className={label}>
                    Amount received so far (TZS)
                    <input inputMode="decimal" value={claim.amountPaid} onChange={(e) => setClaim({ ...claim, amountPaid: e.target.value })} className={input} />
                  </label>
                  <label className={label}>
                    Date received
                    <input type="date" value={claim.paidOn} onChange={(e) => setClaim({ ...claim, paidOn: e.target.value })} className={input} />
                  </label>
                </>
              )}
              {claim.status === "REJECTED" && (
                <label className={`${label} sm:col-span-2`}>
                  Reason the insurer gave
                  <input value={claim.rejectionReason} onChange={(e) => setClaim({ ...claim, rejectionReason: e.target.value })} className={input} />
                </label>
              )}
              {claim.status !== "DRAFT" && claim.status !== "CANCELLED" && (
                <label className={label}>
                  Sent to the insurer on
                  <input type="date" value={claim.submittedOn} onChange={(e) => setClaim({ ...claim, submittedOn: e.target.value })} className={input} />
                </label>
              )}
            </div>
            <label className={label}>
              Notes (optional)
              <input value={claim.notes} onChange={(e) => setClaim({ ...claim, notes: e.target.value })} placeholder="e.g. authorisation no., invoice no., who we spoke to" className={input} />
            </label>
            {claimError && <p className="text-sm text-red-600">{claimError}</p>}
            <div className="flex items-center gap-3">
              <button type="submit" disabled={saving} className={primary}>
                {saving ? "Saving..." : editingClaim ? "Save claim" : "Create claim"}
              </button>
              {editingClaim && (
                <button type="button" onClick={cancelClaim} className="text-sm font-medium text-zinc-600">
                  Cancel
                </button>
              )}
              {!data?.covers.length && data && <span className="text-xs text-amber-700">Add a patient&apos;s insurance first (Insured patients tab).</span>}
            </div>
          </form>

          <div className={card}>
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <h2 className="mr-2 text-sm font-semibold text-zinc-900">Claims</h2>
              {(["OPEN", "ALL", ...CLAIM_STATUSES] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setClaimFilter(f)}
                  className={`rounded-full px-3 py-1 text-xs font-medium ${
                    claimFilter === f ? "bg-zinc-900 text-white" : "border border-zinc-300 text-zinc-600 hover:bg-zinc-50"
                  }`}
                >
                  {f === "OPEN" ? "Open" : f === "ALL" ? "All" : CLAIM_STATUS_LABELS[f]}
                </button>
              ))}
            </div>
            {!data ? (
              <p className="text-sm text-zinc-500">{loadError ? "" : "Loading..."}</p>
            ) : shownClaims.length === 0 ? (
              <p className="text-sm text-zinc-500">{data.claims.length === 0 ? "No claims yet." : "No claims match."}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[860px] text-left text-sm">
                  <thead className="text-xs uppercase tracking-wide text-zinc-500">
                    <tr>
                      <th className="py-2 pr-3">Claim</th>
                      <th className="py-2 pr-3">Patient</th>
                      <th className="py-2 pr-3">Care</th>
                      <th className="py-2 pr-3 text-right">Claimed</th>
                      <th className="py-2 pr-3 text-right">Approved</th>
                      <th className="py-2 pr-3 text-right">Received</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {shownClaims.map((c) => (
                      <tr key={c.id} className={c.status === "CANCELLED" ? "text-zinc-400" : ""}>
                        <td className="py-2 pr-3 font-mono text-xs">{c.claim_number}</td>
                        <td className="py-2 pr-3">
                          <div className="font-medium">{c.patient_name}</div>
                          <div className="text-xs text-zinc-500">{c.insurer}</div>
                        </td>
                        <td className="py-2 pr-3">
                          {c.service_description}
                          <div className="text-xs text-zinc-500">{shortDate(c.service_date)}</div>
                          {c.status === "REJECTED" && c.rejection_reason && (
                            <div className="text-xs text-red-600">{c.rejection_reason}</div>
                          )}
                        </td>
                        <td className="py-2 pr-3 text-right">{tzs(c.amount_claimed)}</td>
                        <td className="py-2 pr-3 text-right">{c.amount_approved ? tzs(c.amount_approved) : "–"}</td>
                        <td className="py-2 pr-3 text-right">{Number(c.amount_paid) > 0 ? tzs(c.amount_paid) : "–"}</td>
                        <td className="py-2 pr-3">
                          <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${CLAIM_STATUS_STYLES[c.status]}`}>
                            {CLAIM_STATUS_LABELS[c.status]}
                          </span>
                        </td>
                        <td className="py-2 text-right">
                          <button type="button" onClick={() => editClaim(c)} className="text-xs font-semibold text-brand-blue">
                            Update
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function Stat({ title, value, note, tone }: { title: string; value: string; note: string; tone?: "amber" | "red" | "green" }) {
  const color = tone === "amber" ? "text-amber-700" : tone === "red" ? "text-red-600" : tone === "green" ? "text-green-700" : "text-zinc-900";
  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm">
      <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">{title}</p>
      <p className={`mt-1 text-xl font-bold ${color}`}>{value}</p>
      <p className="mt-0.5 text-xs text-zinc-500">{note}</p>
    </div>
  );
}
