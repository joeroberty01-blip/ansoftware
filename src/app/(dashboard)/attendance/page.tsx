"use client";

import { useCallback, useEffect, useState } from "react";
import { ListToolbar } from "../_components/list-toolbar";
import { NO_GPS_LABEL, mapsUrl } from "@/lib/geo";
import { HomeSuggestions } from "./home-suggestions";
import { WEAK_ACCURACY_M } from "@/lib/locate";

interface Row {
  id: string;
  staff_name: string;
  staff_number: string | null;
  patient_id: string | null;
  patient_name: string | null;
  patient_home_lat: string | null;
  check_in_at: string;
  check_in_lat: string | null;
  check_in_lng: string | null;
  check_in_no_gps: string | null;
  check_out_no_gps: string | null;
  check_in_accuracy_m: string | null;
  check_in_distance_m: number | null;
  check_in_place: string | null;
  late_minutes: number;
  check_out_at: string | null;
  check_out_lat: string | null;
  check_out_lng: string | null;
  check_out_distance_m: number | null;
  check_out_place: string | null;
  has_photo: boolean;
  minutes_worked: number | null;
}

interface SummaryRow {
  staff_id: string;
  full_name: string;
  staff_number: string | null;
  days: number;
  shifts: number;
  minutes_worked: number;
  late_days: number;
  late_minutes: number;
  away_check_ins: number;
  no_home_check_ins: number;
  open_shifts: number;
}

const time = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
const hours = (m: number | null) =>
  m == null ? "-" : `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;

function localToday() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}
function shiftDay(date: string, days: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Where the staff member was: the place name from the GPS point. Green with ✓
 * at the patient's home, orange with ⚠ away from it, grey when the patient's
 * home isn't saved yet.
 */
function Place({ name, m, near, noGps }: { name: string | null; m: number | null; near: number; noGps?: string | null }) {
  if (noGps) {
    return (
      <span className="inline-block max-w-[16rem] rounded-lg bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">
        ⚠ No GPS: {NO_GPS_LABEL[noGps] ?? noGps}
      </span>
    );
  }
  const cls =
    m == null ? "bg-zinc-100 text-zinc-700" : m <= near ? "bg-emerald-50 text-emerald-800" : "bg-orange-50 text-orange-900";
  const mark = m == null ? "" : m <= near ? "✓ " : "⚠ ";
  return (
    <span
      className={`inline-block max-w-[16rem] rounded-lg px-2 py-0.5 text-xs font-medium ${cls}`}
      title={m == null ? undefined : m <= near ? "At the patient's home" : "Away from the patient's home"}
    >
      {mark}
      {name ?? "Place name not found yet"}
    </span>
  );
}

export default function AttendancePage() {
  const [view, setView] = useState<"day" | "month">("day");
  const [date, setDate] = useState(localToday);
  const [month, setMonth] = useState(() => localToday().slice(0, 7));
  const [rows, setRows] = useState<Row[]>([]);
  const [missing, setMissing] = useState<{ staff_id: string; full_name: string }[]>([]);
  const [summary, setSummary] = useState<SummaryRow[]>([]);
  const [near, setNear] = useState(200);
  const [shiftStart, setShiftStartValue] = useState("07:00");
  const [savedShift, setSavedShift] = useState("07:00");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const url = view === "day" ? `/api/attendance?date=${date}` : `/api/attendance?month=${month}`;
      const res = await fetch(url);
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Could not load attendance.");
        return;
      }
      setNear(json.nearMeters ?? 200);
      if (view === "day") {
        setRows(json.rows ?? []);
        setMissing(json.missing ?? []);
        setShiftStartValue(json.shiftStart);
        setSavedShift(json.shiftStart);
      } else {
        setSummary(json.summary ?? []);
      }
    } catch {
      setError("No network connection. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [view, date, month]);

  useEffect(() => {
    load();
  }, [load]);

  const saveShift = async () => {
    const res = await fetch("/api/attendance", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ shiftStart }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(json.error ?? "Could not save the time.");
      return;
    }
    setSavedShift(json.shiftStart);
  };

  const setHome = async (r: Row) => {
    if (
      !window.confirm(
        `Set this check-in's location (${r.staff_name}, ${time(r.check_in_at)}) as ${r.patient_name}'s home? Future check-ins will be measured from here.`
      )
    ) {
      return;
    }
    setBusyId(r.id);
    try {
      const res = await fetch(`/api/attendance/${r.id}/set-home`, { method: "POST" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error ?? "Something went wrong.");
        return;
      }
      await load();
    } finally {
      setBusyId(null);
    }
  };

  const late = rows.filter((r) => r.late_minutes > 0).length;
  const away = rows.filter((r) => r.check_in_distance_m != null && r.check_in_distance_m > near).length;
  const staffIn = new Set(rows.map((r) => r.staff_name)).size;

  const csvRows = summary.map((s) => ({
    ...s,
    hours: hours(s.minutes_worked),
  }));

  return (
    <div className="flex flex-col gap-4 p-4 sm:gap-6 sm:p-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-zinc-900">Staff Attendance</h1>
        <p className="text-sm text-zinc-500">
          Staff check-ins and check-outs at patients' homes: time, location (GPS) and selfie.
        </p>
      </div>

      <div className="flex flex-wrap gap-2 print:hidden" role="tablist">
        {(["day", "month"] as const).map((v) => (
          <button
            key={v}
            type="button"
            role="tab"
            aria-selected={view === v}
            onClick={() => setView(v)}
            className={`min-h-9 rounded-lg px-4 text-sm font-semibold ${
              view === v ? "bg-brand-blue text-white" : "border border-zinc-300 text-zinc-700 hover:bg-zinc-50"
            }`}
          >
            {v === "day" ? "By day" : "Monthly summary"}
          </button>
        ))}
      </div>

      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      {view === "day" ? (
        <>
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <button
              type="button"
              onClick={() => setDate((d) => shiftDay(d, -1))}
              className="min-h-9 rounded-lg border border-zinc-300 px-3 text-sm text-zinc-700 hover:bg-zinc-50"
            >
              ← Previous day
            </button>
            <input
              type="date"
              value={date}
              onChange={(e) => e.target.value && setDate(e.target.value)}
              aria-label="Date"
              className="rounded-lg border border-zinc-300 px-2 py-2 text-sm"
            />
            {date < localToday() && (
              <button
                type="button"
                onClick={() => setDate((d) => shiftDay(d, 1))}
                className="min-h-9 rounded-lg border border-zinc-300 px-3 text-sm text-zinc-700 hover:bg-zinc-50"
              >
                Next day →
              </button>
            )}
            <span className="mx-1 hidden h-6 w-px bg-zinc-200 sm:block" />
            <label className="flex items-center gap-2 text-sm text-zinc-700">
              Shift starts
              <input
                type="time"
                value={shiftStart}
                onChange={(e) => setShiftStartValue(e.target.value)}
                className="rounded-lg border border-zinc-300 px-2 py-1.5 text-sm"
              />
            </label>
            {shiftStart !== savedShift && (
              <button
                type="button"
                onClick={saveShift}
                className="min-h-9 rounded-lg bg-brand-blue px-3 text-sm font-semibold text-white hover:bg-brand-blue-dark"
              >
                Save
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              { label: "Staff checked in", value: staffIn },
              { label: "Late", value: late, warn: late > 0 },
              { label: `Away from home (> ${near} m)`, value: away, warn: away > 0 },
              { label: "Not checked in", value: missing.length, warn: missing.length > 0 },
            ].map((c) => (
              <div
                key={c.label}
                className={`rounded-xl border p-4 shadow-sm ${
                  c.warn ? "border-orange-200 bg-orange-50" : "border-zinc-200 bg-white"
                }`}
              >
                <p className="text-xs font-medium text-zinc-600">{c.label}</p>
                <p className="mt-1 text-2xl font-bold text-zinc-900">{c.value}</p>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-zinc-200 bg-white p-3 shadow-sm sm:p-5">
            {loading ? (
              <p className="text-sm text-zinc-500">Loading...</p>
            ) : rows.length === 0 ? (
              <p className="text-sm text-zinc-500">No check-ins for this day.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-zinc-200 text-xs font-semibold uppercase tracking-wide text-zinc-500">
                      <th className="py-2 pr-4">Staff</th>
                      <th className="py-2 pr-4">Patient</th>
                      <th className="py-2 pr-4">Checked in</th>
                      <th className="py-2 pr-4">Location</th>
                      <th className="py-2 pr-4">Checked out</th>
                      <th className="py-2 pr-4">Hours</th>
                      <th className="py-2 pr-4">Selfie</th>
                      <th className="py-2 pr-4"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.id} className="border-b border-zinc-100 align-top last:border-0">
                        <td className="py-2 pr-4 font-medium text-zinc-900">{r.staff_name}</td>
                        <td className="py-2 pr-4">{r.patient_name ?? "-"}</td>
                        <td className="py-2 pr-4">
                          <span className="block">{time(r.check_in_at)}</span>
                          {r.late_minutes > 0 && (
                            <span className="text-xs font-semibold text-red-700">
                              {r.late_minutes} min late
                            </span>
                          )}
                        </td>
                        <td className="py-2 pr-4">
                          <span className="flex flex-col items-start gap-1">
                            <Place name={r.check_in_place} m={r.check_in_distance_m} near={near} noGps={r.check_in_no_gps} />
                            {r.check_in_lat && r.check_in_lng && (
                              <a
                                href={mapsUrl(r.check_in_lat, r.check_in_lng)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-xs text-brand-blue underline"
                              >
                                Map
                                {r.check_in_accuracy_m ? ` (±${Math.round(Number(r.check_in_accuracy_m))} m)` : ""}
                              </a>
                            )}
                            {Number(r.check_in_accuracy_m ?? 0) > WEAK_ACCURACY_M && (
                              <span className="text-xs font-semibold text-amber-700">
                                Weak GPS signal
                              </span>
                            )}
                          </span>
                        </td>
                        <td className="py-2 pr-4">
                          {r.check_out_at && !r.check_out_lat && !r.check_out_no_gps ? (
                            <span className="text-xs font-semibold text-amber-700">Did not check out</span>
                          ) : r.check_out_at ? (
                            <span className="flex flex-col items-start gap-1">
                              {time(r.check_out_at)}
                              <Place name={r.check_out_place} m={r.check_out_distance_m} near={near} noGps={r.check_out_no_gps} />
                            </span>
                          ) : (
                            <span className="text-xs font-semibold text-emerald-700">Still on shift</span>
                          )}
                        </td>
                        <td className="py-2 pr-4">{hours(r.minutes_worked)}</td>
                        <td className="py-2 pr-4">
                          {r.has_photo ? (
                            <a href={`/api/attendance/${r.id}/photo`} target="_blank" rel="noopener noreferrer">
                              {/* eslint-disable-next-line @next/next/no-img-element -- private, auth-checked image */}
                              <img
                                src={`/api/attendance/${r.id}/photo`}
                                alt={`Selfie of ${r.staff_name}`}
                                loading="lazy"
                                className="h-12 w-12 rounded-lg object-cover"
                              />
                            </a>
                          ) : (
                            "-"
                          )}
                        </td>
                        <td className="py-2 pr-4">
                          {r.patient_id &&
                            r.check_in_lat &&
                            (!r.patient_home_lat ||
                              (r.check_in_distance_m != null && r.check_in_distance_m > near)) && (
                              <button
                                type="button"
                                onClick={() => setHome(r)}
                                disabled={busyId === r.id}
                                className="text-xs font-semibold text-brand-blue underline disabled:opacity-50"
                              >
                                Set this as the patient's home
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

          <HomeSuggestions onSaved={load} />

          {missing.length > 0 && (
            <div className="rounded-xl border border-orange-200 bg-orange-50 p-4">
              <h2 className="text-sm font-semibold text-orange-900">
                Not checked in {date === localToday() ? "today" : "this day"} ({missing.length})
              </h2>
              <p className="mt-1 text-sm text-orange-900">{missing.map((m) => m.full_name).join(", ")}</p>
            </div>
          )}
        </>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <input
              type="month"
              value={month}
              onChange={(e) => e.target.value && setMonth(e.target.value)}
              aria-label="Month"
              className="rounded-lg border border-zinc-300 px-2 py-2 text-sm"
            />
            <ListToolbar
              filename={`attendance-${month}`}
              columns={[
                { key: "full_name", label: "Staff" },
                { key: "staff_number", label: "Number" },
                { key: "days", label: "Days" },
                { key: "shifts", label: "Shifts" },
                { key: "hours", label: "Hours" },
                { key: "minutes_worked", label: "Minutes" },
                { key: "late_days", label: "Late days" },
                { key: "late_minutes", label: "Minutes late" },
                { key: "away_check_ins", label: "Check-ins away from home" },
                { key: "no_home_check_ins", label: "Check-ins with no home set" },
                { key: "open_shifts", label: "Shifts not closed" },
              ]}
              rows={csvRows}
            />
          </div>
          <div className="rounded-xl border border-zinc-200 bg-white p-3 shadow-sm sm:p-5">
            {loading ? (
              <p className="text-sm text-zinc-500">Loading...</p>
            ) : summary.length === 0 ? (
              <p className="text-sm text-zinc-500">No attendance this month.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-zinc-200 text-xs font-semibold uppercase tracking-wide text-zinc-500">
                      <th className="py-2 pr-4">Staff</th>
                      <th className="py-2 pr-4">Days</th>
                      <th className="py-2 pr-4">Hours</th>
                      <th className="py-2 pr-4">Late</th>
                      <th className="py-2 pr-4">Away from home</th>
                      <th className="py-2 pr-4">Not closed</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.map((s) => (
                      <tr key={s.staff_id} className="border-b border-zinc-100 last:border-0">
                        <td className="py-2 pr-4 font-medium text-zinc-900">
                          {s.full_name}
                          {s.staff_number && <span className="block text-xs text-zinc-500">{s.staff_number}</span>}
                        </td>
                        <td className="py-2 pr-4">{s.days}</td>
                        <td className="py-2 pr-4">{hours(s.minutes_worked)}</td>
                        <td className="py-2 pr-4">
                          {s.late_days > 0 ? `${s.late_days} days (${s.late_minutes} min)` : "-"}
                        </td>
                        <td className="py-2 pr-4">{s.away_check_ins > 0 ? s.away_check_ins : "-"}</td>
                        <td className="py-2 pr-4">{s.open_shifts > 0 ? s.open_shifts : "-"}</td>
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
