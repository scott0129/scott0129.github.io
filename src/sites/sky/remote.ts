// Browser-side calls to free, key-less, CORS-enabled APIs. The site is static
// (GitHub Pages), so everything here has to work straight from the browser and
// degrade quietly when a service is down or blocked.

export interface CloudForecast {
  timezone: string;
  times: Date[];
  total: number[];
  low: number[];
  mid: number[];
  high: number[];
}

/** Hourly cloud cover (%) for the next 3 days from Open-Meteo. */
export async function fetchClouds(lat: number, lon: number, signal: AbortSignal): Promise<CloudForecast> {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}` +
    '&hourly=cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high&forecast_days=3&timezone=auto&timeformat=unixtime';
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`Open-Meteo: HTTP ${res.status}`);
  const j = await res.json();
  const h = j.hourly;
  return {
    timezone: j.timezone,
    times: (h.time as number[]).map((s) => new Date(s * 1000)),
    total: h.cloud_cover,
    low: h.cloud_cover_low,
    mid: h.cloud_cover_mid,
    high: h.cloud_cover_high,
  };
}

export interface Place {
  name: string;
  detail: string;
  lat: number;
  lon: number;
}

export async function searchPlaces(query: string, signal: AbortSignal): Promise<Place[]> {
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=6&format=json`;
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`Geocoding: HTTP ${res.status}`);
  const j = await res.json();
  return ((j.results ?? []) as any[]).map((r) => ({
    name: r.name,
    detail: [r.admin1, r.country].filter(Boolean).join(', '),
    lat: r.latitude,
    lon: r.longitude,
  }));
}

export interface Drive {
  km: number;
  minutes: number;
}

/**
 * Driving distance and time from one point to many, via the public OSRM demo
 * server's table service (one request for the whole list). Entries are null
 * where there's no road route.
 */
export async function fetchDrives(
  from: { lat: number; lon: number },
  to: { lat: number; lon: number }[],
  signal: AbortSignal,
): Promise<(Drive | null)[]> {
  const coords = [from, ...to].map((p) => `${p.lon.toFixed(5)},${p.lat.toFixed(5)}`).join(';');
  const url = `https://router.project-osrm.org/table/v1/driving/${coords}?sources=0&annotations=duration,distance`;
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`OSRM: HTTP ${res.status}`);
  const j = await res.json();
  if (j.code !== 'Ok') throw new Error(`OSRM: ${j.code}`);
  const durations: (number | null)[] = j.durations[0].slice(1);
  const distances: (number | null)[] = j.distances[0].slice(1);
  return durations.map((d, i) => (d == null || distances[i] == null ? null : { km: distances[i]! / 1000, minutes: d / 60 }));
}

export interface RoadPoint {
  /** Where the nearest road is, and how far the point was from it. */
  lat: number;
  lon: number;
  snapKm: number;
  drive: Drive | null;
}

/**
 * For each target, the nearest drivable road and the drive there from `from`
 * (OSRM table service). Used to throw out dark spots in the sea or wilderness.
 */
export async function fetchRoadAccess(
  from: { lat: number; lon: number },
  to: { lat: number; lon: number }[],
  signal: AbortSignal,
): Promise<RoadPoint[]> {
  const coords = [from, ...to].map((p) => `${p.lon.toFixed(5)},${p.lat.toFixed(5)}`).join(';');
  const url = `https://router.project-osrm.org/table/v1/driving/${coords}?sources=0&annotations=duration,distance`;
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`OSRM: HTTP ${res.status}`);
  const j = await res.json();
  if (j.code !== 'Ok') throw new Error(`OSRM: ${j.code}`);
  return (j.destinations as { location: [number, number]; distance: number }[]).slice(1).map((d, i) => {
    const dur = j.durations[0][i + 1];
    const dist = j.distances?.[0]?.[i + 1];
    return {
      lon: d.location[0],
      lat: d.location[1],
      snapKm: d.distance / 1000,
      drive: dur == null || dist == null ? null : { km: dist / 1000, minutes: dur / 60 },
    };
  });
}

/** Hourly cloud cover at several points in one Open-Meteo request. */
export async function fetchCloudsAt(points: { lat: number; lon: number }[], signal: AbortSignal): Promise<{ times: Date[]; total: number[] }[]> {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${points.map((p) => p.lat.toFixed(3)).join(',')}` +
    `&longitude=${points.map((p) => p.lon.toFixed(3)).join(',')}&hourly=cloud_cover&forecast_days=2&timeformat=unixtime`;
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`Open-Meteo: HTTP ${res.status}`);
  const j = await res.json();
  const list = Array.isArray(j) ? j : [j];
  return list.map((x: any) => ({ times: (x.hourly.time as number[]).map((s) => new Date(s * 1000)), total: x.hourly.cloud_cover }));
}
