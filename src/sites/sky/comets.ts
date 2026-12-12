import { Body, HelioVector, Observer } from 'astronomy-engine';
import { bodyAltAz, raDecToAltAz } from './astro';

// Comet orbits come from JPL's Small-Body Database, fetched when the site is
// built (scripts/fetch-sky-data.mjs) because JPL's API can't be called from a
// browser. Positions are worked out here from the orbital elements with plain
// two-body Kepler motion, and brightness from JPL's total-magnitude model
// m = M1 + 5 log Δ + K1 log r. Comet brightness is notoriously hard to
// predict, so everything shown is labelled a prediction.

export interface Comet {
  name: string;
  e: number;
  q: number; // perihelion distance, AU
  i: number; // degrees, ecliptic J2000
  om: number; // longitude of ascending node
  w: number; // argument of perihelion
  tp: number; // perihelion time, Julian date
  M1: number;
  K1: number;
}

export interface CometData {
  updated: string | null;
  comets: Comet[];
}

export async function fetchComets(): Promise<CometData> {
  const res = await fetch('/sky-data/comets.json');
  if (!res.ok) throw new Error(`comets.json: HTTP ${res.status}`);
  return res.json();
}

const K = 0.01720209895; // Gaussian gravitational constant, AU^1.5 / day
const DEG = Math.PI / 180;
const OBLIQUITY = 23.4392911 * DEG;

export const julianDate = (d: Date) => d.getTime() / 86400_000 + 2440587.5;

/** Heliocentric distance and true anomaly at a Julian date. */
function anomaly(c: Comet, jd: number): { r: number; nu: number } {
  const dt = jd - c.tp;
  const { e, q } = c;
  if (Math.abs(e - 1) < 1e-4) {
    // Parabolic: Barker's equation s³ + 3s = Y, s = tan(ν/2).
    const Y = (3 * K * dt) / Math.sqrt(2 * q * q * q);
    const root = Math.sqrt(1 + (Y * Y) / 4);
    const s = Math.cbrt(Y / 2 + root) + Math.cbrt(Y / 2 - root);
    return { r: q * (1 + s * s), nu: 2 * Math.atan(s) };
  }
  if (e < 1) {
    const a = q / (1 - e);
    let M = ((K / Math.pow(a, 1.5)) * dt) % (2 * Math.PI);
    if (M > Math.PI) M -= 2 * Math.PI;
    if (M < -Math.PI) M += 2 * Math.PI;
    let E = e > 0.8 ? (Math.abs(M) < 0.1 ? Math.cbrt(6 * M) : Math.sign(M) * Math.PI) : M;
    for (let k = 0; k < 60; k++) {
      const f = E - e * Math.sin(E) - M;
      const step = f / (1 - e * Math.cos(E));
      E -= step;
      if (Math.abs(step) < 1e-12) break;
    }
    const nu = 2 * Math.atan2(Math.sqrt(1 + e) * Math.sin(E / 2), Math.sqrt(1 - e) * Math.cos(E / 2));
    return { r: a * (1 - e * Math.cos(E)), nu };
  }
  const a = q / (e - 1);
  const M = (K / Math.pow(a, 1.5)) * dt;
  let H = Math.asinh(M / e);
  for (let k = 0; k < 60; k++) {
    const f = e * Math.sinh(H) - H - M;
    const step = f / (e * Math.cosh(H) - 1);
    H -= step;
    if (Math.abs(step) < 1e-12) break;
  }
  const nu = 2 * Math.atan(Math.sqrt((e + 1) / (e - 1)) * Math.tanh(H / 2));
  return { r: a * (e * Math.cosh(H) - 1), nu };
}

export interface CometPosition {
  ra: number; // degrees, J2000
  dec: number;
  r: number; // from the Sun, AU
  delta: number; // from the Earth, AU
  mag: number;
  elongation: number; // degrees from the Sun
}

export function cometPosition(c: Comet, date: Date, earth = HelioVector(Body.Earth, date)): CometPosition {
  const { r, nu } = anomaly(c, julianDate(date));
  const u = c.w * DEG + nu;
  const om = c.om * DEG;
  const inc = c.i * DEG;
  const X = r * (Math.cos(om) * Math.cos(u) - Math.sin(om) * Math.sin(u) * Math.cos(inc));
  const Y = r * (Math.sin(om) * Math.cos(u) + Math.cos(om) * Math.sin(u) * Math.cos(inc));
  const Z = r * Math.sin(u) * Math.sin(inc);
  // Ecliptic -> equatorial J2000.
  const hx = X;
  const hy = Y * Math.cos(OBLIQUITY) - Z * Math.sin(OBLIQUITY);
  const hz = Y * Math.sin(OBLIQUITY) + Z * Math.cos(OBLIQUITY);
  const gx = hx - earth.x;
  const gy = hy - earth.y;
  const gz = hz - earth.z;
  const delta = Math.hypot(gx, gy, gz);
  const re = Math.hypot(earth.x, earth.y, earth.z);
  const cosEl = -(gx * earth.x + gy * earth.y + gz * earth.z) / (delta * re);
  return {
    ra: ((Math.atan2(gy, gx) / DEG) + 360) % 360,
    dec: Math.asin(gz / delta) / DEG,
    r,
    delta,
    mag: c.M1 + 5 * Math.log10(delta) + c.K1 * Math.log10(r),
    elongation: Math.acos(Math.max(-1, Math.min(1, cosEl))) / DEG,
  };
}

export interface CometSighting {
  comet: Comet;
  /** A good moment to look: the comet at its highest in a dark-enough sky that night. */
  time: Date;
  alt: number;
  az: number;
  mag: number;
}

/**
 * Best moment on the night starting around `from` (within 24 h) when the
 * comet is at least 10° up with the Sun 9° or more below the horizon.
 */
export function sightingWithin(c: Comet, obs: Observer, from: Date, hours = 24): CometSighting | null {
  let best: CometSighting | null = null;
  const pos = cometPosition(c, new Date(from.getTime() + (hours / 2) * 3600_000));
  for (let m = 0; m <= hours * 60; m += 30) {
    const t = new Date(from.getTime() + m * 60_000);
    if (bodyAltAz(obs, t, Body.Sun).alt > -9) continue;
    const h = raDecToAltAz(obs, t, pos.ra, pos.dec);
    if (h.alt >= 10 && (!best || h.alt > best.alt)) best = { comet: c, time: t, alt: h.alt, az: h.az, mag: pos.mag };
  }
  return best;
}

/**
 * The soonest night in the next `days` when some comet is predicted to be at
 * least as bright as `limit` and is up in a dark sky from here.
 */
export function nextBrightComet(data: CometData, obs: Observer, start: Date, limit: number, days = 730): CometSighting | null {
  const t0 = start.getTime();
  // Day by day, all comets at once, so the Earth's position is worked out once per day.
  for (let d = 0; d < days; d++) {
    const t = new Date(t0 + d * 86400_000);
    const earth = HelioVector(Body.Earth, t);
    let best: CometSighting | null = null;
    for (const c of data.comets) {
      if (cometPosition(c, t, earth).mag > limit) continue;
      const s = sightingWithin(c, obs, t);
      if (s && s.mag <= limit && (!best || s.mag < best.mag)) best = s;
    }
    if (best) return best;
  }
  return null;
}
