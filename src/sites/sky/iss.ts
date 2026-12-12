import { Body, GeoVector, Rotation_EQJ_EQD, RotateVector } from 'astronomy-engine';
import { eciToGeodetic, gstime, propagate, twoline2satrec, type EciVec3, type SatRec } from 'satellite.js';
import { distanceKm } from './darkSites';

// ISS lunar transits. The ISS crosses the Moon's face for under a second,
// and only along a path a few km wide. To find that path we follow the
// "transit centre line": the point on the ground where the line from the Moon
// through the ISS meets the Earth. When that point passes close to you, a
// transit is visible from there.

export interface Tle {
  line1: string;
  line2: string;
  epoch: Date;
}

function tleEpoch(line1: string): Date {
  const yy = Number(line1.slice(18, 20));
  const day = Number(line1.slice(20, 32));
  const year = yy < 57 ? 2000 + yy : 1900 + yy;
  return new Date(Date.UTC(year, 0, 1) + (day - 1) * 86400_000);
}

function parseTle(text: string): Tle | null {
  const lines = text.split(/\r?\n/).map((l) => l.trim());
  const i = lines.findIndex((l) => l.startsWith('1 25544'));
  if (i < 0 || !lines[i + 1]?.startsWith('2 25544')) return null;
  return { line1: lines[i], line2: lines[i + 1], epoch: tleEpoch(lines[i]) };
}

/** Latest ISS orbit: CelesTrak, then wheretheiss.at, then the copy saved at build time. */
export async function fetchIssTle(signal: AbortSignal): Promise<Tle> {
  const sources: (() => Promise<Tle | null>)[] = [
    async () => parseTle(await (await fetch('https://celestrak.org/NORAD/elements/gp.php?CATNR=25544&FORMAT=TLE', { signal })).text()),
    async () => {
      const j = await (await fetch('https://api.wheretheiss.at/v1/satellites/25544/tles', { signal })).json();
      return j.line1 && j.line2 ? { line1: j.line1, line2: j.line2, epoch: tleEpoch(j.line1) } : null;
    },
    async () => parseTle(await (await fetch('/sky-data/iss.txt', { signal })).text()),
  ];
  for (const source of sources) {
    try {
      const tle = await source();
      if (tle) return tle;
    } catch (e) {
      if (signal.aborted) throw e;
    }
  }
  throw new Error('No ISS orbit available');
}

export interface Transit {
  time: Date;
  /** Closest point of the transit centre line to you. */
  lat: number;
  lon: number;
  distanceKm: number;
  moonAlt: number;
}

const AU_KM = 149597870.7;
const RE = 6378.137;
const FLAT = 6378.137 / 6356.752; // stretch z so the ellipsoid becomes a sphere

/** The ISS position (TEME, km) at a time, or null if propagation failed. */
function issAt(sat: SatRec, t: Date): EciVec3<number> | null {
  const p = propagate(sat, t).position;
  return typeof p === 'boolean' ? null : p;
}

/** Ground point of the transit centre line at time t, or null if the line misses the Earth. */
function centreLine(sat: SatRec, t: Date, moon: EciVec3<number>): { lat: number; lon: number } | null {
  const iss = issAt(sat, t);
  if (!iss) return null;
  // Work in a frame where the Earth is a sphere of radius RE.
  const sx = iss.x, sy = iss.y, sz = iss.z * FLAT;
  let ux = iss.x - moon.x, uy = iss.y - moon.y, uz = (iss.z - moon.z) * FLAT;
  const len = Math.hypot(ux, uy, uz);
  ux /= len; uy /= len; uz /= len;
  const b = sx * ux + sy * uy + sz * uz;
  const c = sx * sx + sy * sy + sz * sz - RE * RE;
  const disc = b * b - c;
  if (disc < 0) return null;
  const s = -b - Math.sqrt(disc);
  if (s <= 0) return null;
  const ground = { x: sx + s * ux, y: sy + s * uy, z: (sz + s * uz) / FLAT };
  const g = eciToGeodetic(ground, gstime(t));
  return { lat: (g.latitude * 180) / Math.PI, lon: ((((g.longitude * 180) / Math.PI) + 540) % 360) - 180 };
}

/** Moon position in the ISS's frame (equator and equinox of date), km. */
function moonOfDate(t: Date): EciVec3<number> {
  const v = RotateVector(Rotation_EQJ_EQD(t), GeoVector(Body.Moon, t, true));
  return { x: v.x * AU_KM, y: v.y * AU_KM, z: v.z * AU_KM };
}

/**
 * Lunar transits whose centre line passes within `maxKm` of (lat, lon)
 * between `from` and `to`, soonest first.
 */
export function findTransits(tle: Tle, lat: number, lon: number, from: Date, to: Date, maxKm: number): { transits: Transit[]; closest: Transit | null } {
  const sat = twoline2satrec(tle.line1, tle.line2);
  const STEP = 15_000;
  const t0 = from.getTime();
  const t1 = to.getTime();

  // The Moon moves slowly, so compute it hourly and interpolate.
  const moonCache = new Map<number, EciVec3<number>>();
  const moonAt = (t: number) => {
    const h = Math.floor(t / 3600_000);
    const get = (k: number) => {
      let m = moonCache.get(k);
      if (!m) moonCache.set(k, (m = moonOfDate(new Date(k * 3600_000))));
      return m;
    };
    const a = get(h);
    const b = get(h + 1);
    const f = t / 3600_000 - h;
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f };
  };
  const dist = (t: number) => {
    const p = centreLine(sat, new Date(t), moonAt(t));
    return p ? { d: distanceKm(lat, lon, p.lat, p.lon), p } : null;
  };

  const transits: Transit[] = [];
  let closest: Transit | null = null;
  let prev: number | null = null;
  let prev2: number | null = null;
  for (let t = t0; t <= t1; t += STEP) {
    const cur = dist(t)?.d ?? null;
    // A local minimum at the previous step: refine it.
    if (prev !== null && prev2 !== null && cur !== null && prev <= prev2 && prev <= cur && prev < 1500) {
      let a = t - 2 * STEP;
      let b = t;
      for (let k = 0; k < 40; k++) {
        const m1 = a + (b - a) / 3;
        const m2 = b - (b - a) / 3;
        if ((dist(m1)?.d ?? Infinity) < (dist(m2)?.d ?? Infinity)) b = m2;
        else a = m1;
      }
      const tm = (a + b) / 2;
      const r = dist(tm);
      if (r) {
        const moon = moonAt(tm);
        const tr: Transit = { time: new Date(tm), lat: r.p.lat, lon: r.p.lon, distanceKm: r.d, moonAlt: moonAltitudeAt(r.p.lat, r.p.lon, moon, tm) };
        if (!closest || tr.distanceKm < closest.distanceKm) closest = tr;
        if (tr.distanceKm <= maxKm) transits.push(tr);
      }
    }
    prev2 = prev;
    prev = cur;
  }
  return { transits, closest };
}

/** Altitude of the Moon seen from a ground point (rough, for display). */
function moonAltitudeAt(lat: number, lon: number, moon: EciVec3<number>, t: number): number {
  const gmst = gstime(new Date(t));
  const la = (lat * Math.PI) / 180;
  const lo = (lon * Math.PI) / 180 + gmst;
  const up = { x: Math.cos(la) * Math.cos(lo), y: Math.cos(la) * Math.sin(lo), z: Math.sin(la) };
  const site = { x: RE * up.x, y: RE * up.y, z: RE * up.z };
  const v = { x: moon.x - site.x, y: moon.y - site.y, z: moon.z - site.z };
  const n = Math.hypot(v.x, v.y, v.z);
  return (Math.asin((v.x * up.x + v.y * up.y + v.z * up.z) / n) * 180) / Math.PI;
}
