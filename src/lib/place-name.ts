/**
 * Turns a GPS point into a readable place name ("Mwai Kibaki Road, Mikocheni,
 * Kinondoni, Dar es Salaam") with OpenStreetMap's Nominatim, the same map data
 * the app's maps use. Returns null when the lookup fails or is slow, so
 * attendance never depends on it.
 */
export async function placeName(lat: number, lng: number): Promise<string | null> {
  const url =
    `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&addressdetails=1` +
    `&accept-language=en&lat=${lat.toFixed(6)}&lon=${lng.toFixed(6)}`;
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "AfyaNyumbaniERP/1.0 (staff attendance)" },
      signal: AbortSignal.timeout(6000),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { address?: Record<string, string>; display_name?: string };
    return formatPlace(json.address, json.display_name);
  } catch {
    return null;
  }
}

export function formatPlace(a: Record<string, string> | undefined, fallback?: string): string | null {
  if (!a) return fallback ? fallback.split(",").slice(0, 4).join(",").trim() : null;
  const spot = a.amenity ?? a.building ?? a.shop ?? a.office ?? a.house_name;
  const street = a.road ? (a.house_number ? `${a.house_number} ${a.road}` : a.road) : undefined;
  const area = a.suburb ?? a.ward ?? a.neighbourhood ?? a.quarter ?? a.village ?? a.hamlet;
  const district = a.city_district ?? a.municipality ?? a.county ?? a.district;
  const city = a.city ?? a.town ?? a.state;
  const parts: string[] = [];
  for (const p of [spot, street, area, district, city]) {
    if (p && !parts.includes(p)) parts.push(p);
  }
  return parts.length ? parts.join(", ") : fallback ?? null;
}
