"use client";

import { useEffect, useState } from "react";

interface Suggestion {
  patient_id: string;
  patient_number: string;
  patient_name: string;
  attendance_id: string;
  check_in_at: string;
  staff_name: string;
  place: string | null;
  accuracy_m: number | null;
  check_ins: number;
}

const fmt = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Africa/Dar_es_Salaam" });

/**
 * Patients whose home isn't saved yet. Without it the ERP can't tell whether
 * a nurse checked in at the patient's home, so each comes with the most
 * accurate check-in made there: one tap saves it as the home.
 */
export function HomeSuggestions({ onSaved }: { onSaved: () => void }) {
  const [list, setList] = useState<Suggestion[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/attendance/home-suggestions")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((j: { suggestions: Suggestion[] }) => !cancelled && setList(j.suggestions))
      .catch(() => !cancelled && setList([]));
    return () => {
      cancelled = true;
    };
  }, [reload]);

  if (!list || list.length === 0) return null;

  const save = async (s: Suggestion) => {
    if (!window.confirm(`Save "${s.place ?? "this check-in's location"}" as ${s.patient_name}'s home?`)) return;
    setBusy(s.attendance_id);
    setError(null);
    try {
      const res = await fetch(`/api/attendance/${s.attendance_id}/set-home`, { method: "POST" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error ?? "Couldn't save the home.");
        return;
      }
      setReload((n) => n + 1);
      onSaved();
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="rounded-xl border border-blue-200 bg-blue-50 p-4">
      <p className="text-sm font-semibold text-blue-900">
        {list.length === 1 ? "1 patient has" : `${list.length} patients have`} no home location saved
      </p>
      <p className="mt-1 text-xs text-blue-900/80">
        Without it the ERP can&apos;t tell whether staff checked in at the patient&apos;s home. Check the place, then save
        it. The most accurate check-in at each patient is shown.
      </p>
      <ul className="mt-3 flex flex-col gap-2">
        {list.map((s) => (
          <li key={s.patient_id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 text-sm">
            <span className="min-w-0">
              <span className="font-medium text-zinc-900">{s.patient_name}</span>
              <span className="text-xs text-zinc-500"> · {s.patient_number}</span>
              <span className="block text-xs text-zinc-700">{s.place ?? "Place name not found yet"}</span>
              <span className="block text-xs text-zinc-500">
                {s.staff_name}, {fmt(s.check_in_at)}
                {s.accuracy_m != null ? ` · GPS ±${s.accuracy_m} m` : ""}
                {s.check_ins > 1 ? ` · ${s.check_ins} check-ins here` : ""}
                {s.accuracy_m != null && s.accuracy_m > 100 ? " · weak GPS: check before saving" : ""}
              </span>
            </span>
            <button
              type="button"
              disabled={busy === s.attendance_id}
              onClick={() => save(s)}
              className="min-h-9 rounded-lg bg-brand-blue px-3 text-xs font-semibold text-white hover:bg-brand-blue-dark disabled:opacity-50"
            >
              {busy === s.attendance_id ? "Saving..." : "Save as home"}
            </button>
          </li>
        ))}
      </ul>
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
    </div>
  );
}
