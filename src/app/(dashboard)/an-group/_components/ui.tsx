"use client";

export const inputClass = "w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900";
export const labelClass = "mb-1 block text-xs font-medium text-zinc-600";
export const cardClass = "rounded-xl border border-zinc-200 bg-white p-3 shadow-sm sm:p-5";
export const primaryBtn =
  "rounded-lg bg-brand-blue px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-brand-blue-dark disabled:opacity-50";
export const secondaryBtn =
  "rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50";
export const smallBtn =
  "rounded-lg border border-zinc-300 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50";

export const PAYMENT_METHODS: { value: string; label: string }[] = [
  { value: "CASH", label: "Cash" },
  { value: "MPESA", label: "M-Pesa" },
  { value: "AIRTEL_MONEY", label: "Airtel Money" },
  { value: "MIXX_BY_YAS", label: "Mixx by Yas" },
  { value: "BANK_TRANSFER", label: "Bank Transfer" },
];
export const PAYMENT_LABEL: Record<string, string> = Object.fromEntries(
  PAYMENT_METHODS.map((m) => [m.value, m.label])
);

export const EXPENSE_CATEGORIES: { value: string; label: string }[] = [
  { value: "SUPPLIES", label: "Cleaning supplies & chemicals" },
  { value: "EQUIPMENT", label: "Equipment" },
  { value: "TRANSPORT", label: "Transport" },
  { value: "WAGES", label: "Wages & allowances" },
  { value: "TENDER_COSTS", label: "Tender costs" },
  { value: "RENT_UTILITIES", label: "Rent & utilities" },
  { value: "OTHER", label: "Other" },
];
export const CATEGORY_LABEL: Record<string, string> = Object.fromEntries(
  EXPENSE_CATEGORIES.map((c) => [c.value, c.label])
);

export function money(v: string | number | null | undefined) {
  if (v == null || v === "") return "—";
  return `TZS ${new Intl.NumberFormat("en-TZ", { maximumFractionDigits: 2 }).format(Number(v))}`;
}

export function fmtDate(d: string | null | undefined) {
  if (!d) return "—";
  const [y, m, day] = d.slice(0, 10).split("-");
  return `${day}/${m}/${y}`;
}

export function todayIso() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Dar_es_Salaam" }).format(new Date());
}

export function monthLabel(month: string) {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
}

export function getJson(url: string) {
  return fetch(url).then((r) => (r.ok ? r.json() : Promise.reject(new Error("load failed"))));
}

/** POST/PATCH JSON; resolves to { ok, json }. */
export async function sendJson(url: string, method: "POST" | "PATCH", body: unknown) {
  try {
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const json = await res.json().catch(() => ({}));
    return { ok: res.ok, json };
  } catch {
    return { ok: false, json: { error: "Network error. Try again." } };
  }
}

export function StatCard({
  label,
  value,
  sub,
  tone = "plain",
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: "plain" | "warn" | "good" | "bad";
}) {
  const toneCls = {
    plain: "border-zinc-200 bg-white",
    warn: "border-amber-300 bg-amber-50",
    good: "border-green-200 bg-green-50",
    bad: "border-red-200 bg-red-50",
  }[tone];
  return (
    <div className={`rounded-xl border p-3 shadow-sm sm:p-4 ${toneCls}`}>
      <p className="text-xs text-zinc-500">{label}</p>
      <p className="text-lg font-bold text-zinc-900 sm:text-xl">{value}</p>
      {sub && <p className="text-xs text-zinc-500">{sub}</p>}
    </div>
  );
}
