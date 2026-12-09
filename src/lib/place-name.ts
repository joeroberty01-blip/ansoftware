import { distanceMeters } from "./geo";

/**
 * Turns a GPS point into the most exact place name OpenStreetMap has, e.g.
 * "Crystal Residency, 47 Mindu Street, Upanga Magharibi, Ilala" or, where the
 * street has no name on the map, "near Malaika Street (≈150 m), Teta,
 * Kinondoni". Returns null when every lookup fails, so attendance never
 * depends on it.
 *
 * Nominatim allows one request a second, so its calls are spaced out.
 */

const UA = { "User-Agent": "AfyaNyumbaniERP/1.0 (staff attendance)" };
const NOMINATIM = "https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&accept-language=en";

type Address = Record<string, string>;
interface NominatimResult {
  address?: Address;
  display_name?: string;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function getJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, { headers: UA, signal: AbortSignal.timeout(6000), cache: "no-store" });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

/** The building, shop, school... at the point, if the map names it. */
function spotOf(a: Address): string | undefined {
  return a.amenity ?? a.building ?? a.shop ?? a.office ?? a.house_name ?? a.man_made ?? a.leisure ?? a.tourism ?? a.craft;
}

/** Smallest to largest: mtaa (subward), neighbourhood, ward/suburb, village. */
function areasOf(a: Address): string[] {
  return [a.subward, a.neighbourhood, a.quarter, a.residential, a.hamlet, a.suburb, a.ward, a.village].filter(
    (v): v is string => !!v
  );
}

function districtOf(a: Address): string | undefined {
  const d = a.city_district ?? a.municipality ?? a.county ?? a.district;
  return d?.replace(/ Municipal(ity)?$/i, "");
}

/** Nearest named street or landmark around the point (Photon, OpenStreetMap data). */
async function nearestNamed(lat: number, lng: number): Promise<{ name: string; meters: number } | null> {
  const j = await getJson<{
    features?: { properties?: { name?: string }; geometry?: { coordinates?: [number, number] } }[];
  }>(`https://photon.komoot.io/reverse?lat=${lat.toFixed(6)}&lon=${lng.toFixed(6)}&limit=3&radius=1`);
  for (const f of j?.features ?? []) {
    const name = f.properties?.name;
    const c = f.geometry?.coordinates;
    if (!name || !c) continue;
    const meters = distanceMeters({ lat, lng }, { lat: c[1], lng: c[0] });
    if (meters <= 1000) return { name, meters };
  }
  return null;
}

export async function placeName(lat: number, lng: number): Promise<string | null> {
  const p = `&lat=${lat.toFixed(6)}&lon=${lng.toFixed(6)}`;
  const exact = await getJson<NominatimResult>(`${NOMINATIM}&zoom=18${p}`);
  const a: Address = { ...(exact?.address ?? {}) };

  let near: string | undefined;
  if (!a.road) {
    // No named street here on the map: say what named street or landmark is closest.
    const n = await nearestNamed(lat, lng);
    if (n) near = `near ${n.name} (≈${Math.max(10, Math.round(n.meters / 10) * 10)} m)`;
  }
  if (areasOf(a).length === 0) {
    // No mtaa/ward at street level: the village or suburb from a wider look.
    await sleep(1100);
    const wider = await getJson<NominatimResult>(`${NOMINATIM}&zoom=15${p}`);
    for (const [k, v] of Object.entries(wider?.address ?? {})) if (!a[k]) a[k] = v;
  }

  const street = a.road ? (a.house_number ? `${a.house_number} ${a.road}` : a.road) : near;
  const city = a.city ?? a.town ?? a.state;
  const parts: string[] = [];
  for (const v of [spotOf(a), street, ...areasOf(a), districtOf(a), city]) {
    if (v && !parts.includes(v)) parts.push(v);
  }
  if (parts.length) return parts.join(", ");
  return exact?.display_name ? exact.display_name.split(",").slice(0, 4).join(",").trim() : null;
}
