import {
  Body,
  EclipseKind,
  NextGlobalSolarEclipse,
  NextLocalSolarEclipse,
  NextLunarEclipse,
  Observer,
  SearchGlobalSolarEclipse,
  SearchLocalSolarEclipse,
  SearchLunarEclipse,
} from 'astronomy-engine';
import {
  bodyAltAz,
  dateOfSolarLongitude,
  effectiveLM,
  hourlyRate,
  moonIllumination,
  raDecToAltAz,
  solarLongitude,
} from './astro';
import { distanceKm } from './darkSites';
import { darknessOf, limitingMagOf, type LightMap } from './lightPollution';
import type { CloudForecast } from './remote';
import { SHOWERS, radiantAt, zhrAt, type Shower } from './showers';

const DEG = Math.PI / 180;
const HOUR = 3600_000;

// ------------------------------------------------------- viewing quality score

/** 0 in daylight and civil twilight, rising to 1 once the Sun is 18° down. */
export function sunFactor(sunAlt: number): number {
  if (sunAlt >= -6) return 0;
  if (sunAlt <= -18) return 1;
  return ((-6 - sunAlt) / 12) ** 1.5;
}

/** 1 with no Moon up; 0 for a bright Moon high in the sky. */
export function moonFactor(moonAlt: number, illum: number): number {
  if (moonAlt <= 0) return 1;
  return Math.max(0, 1 - 1.15 * illum * Math.sqrt(Math.sin(moonAlt * DEG)));
}

/** 1 for clear skies, 0 once cloud cover reaches 85%. */
export function cloudFactor(cloud: number): number {
  return Math.pow(Math.max(0, 1 - cloud / 85), 1.3);
}

export interface Quality {
  t: Date;
  score: number; // 0-10
  sunAlt: number;
  moonAlt: number;
  moonIllum: number;
  cloud: number | null;
  sqm: number;
  parts: { sky: number; sun: number; moon: number; clouds: number };
}

export function viewingQuality(obs: Observer, t: Date, sqm: number, cloud: number | null): Quality {
  const sunAlt = bodyAltAz(obs, t, Body.Sun).alt;
  const moonAlt = bodyAltAz(obs, t, Body.Moon).alt;
  const moonIllum = moonIllumination(t);
  const parts = {
    sky: darknessOf(sqm),
    sun: sunFactor(sunAlt),
    moon: moonFactor(moonAlt, moonIllum),
    clouds: cloud == null ? 1 : cloudFactor(cloud),
  };
  const score = 10 * parts.sky * parts.sun * parts.moon * parts.clouds;
  return { t, score, sunAlt, moonAlt, moonIllum, cloud, sqm, parts };
}

/** Cloud cover for the forecast hour containing t, or null if t is outside the forecast. */
export function cloudAt(f: CloudForecast | null, t: Date): number | null {
  if (!f) return null;
  const i = f.times.findIndex((x) => x.getTime() <= t.getTime() && t.getTime() < x.getTime() + HOUR);
  return i < 0 ? null : f.total[i] ?? null;
}

/** Hourly viewing quality over the next `hours`, for finding the best window. */
export function qualityTimeline(obs: Observer, now: Date, sqm: number, clouds: CloudForecast | null, hours = 24): Quality[] {
  const out: Quality[] = [];
  const start = Math.ceil(now.getTime() / HOUR) * HOUR;
  for (let h = 0; h < hours; h++) {
    const t = new Date(start + h * HOUR + 30 * 60_000);
    out.push(viewingQuality(obs, t, sqm, cloudAt(clouds, t)));
  }
  return out;
}

/** The hours of the coming (or current) night when the Sun is at least 12° down. */
export function darkHours(obs: Observer, now: Date, hours = 24): Date[] {
  const out: Date[] = [];
  const start = Math.floor(now.getTime() / HOUR) * HOUR;
  for (let h = 0; h < hours; h++) {
    const t = new Date(start + h * HOUR + 30 * 60_000);
    if (bodyAltAz(obs, t, Body.Sun).alt < -12) out.push(t);
    else if (out.length) break; // stop at the end of the first night
  }
  return out;
}

// ------------------------------------------------------------ nearest dark spot

export interface SpotCandidate {
  lat: number;
  lon: number;
  sqm: number;
  km: number;
}

/**
 * Points within `radiusKm` whose sky alone would score `minScore` or more,
 * nearest first, thinned so no two are closer than `spacingKm`.
 */
export function darkCandidates(map: LightMap, lat: number, lon: number, radiusKm: number, minScore: number, max = 40, spacingKm = 8): SpotCandidate[] {
  const step = 1 / 40;
  const dLat = radiusKm / 111;
  const dLon = radiusKm / (111 * Math.max(0.2, Math.cos(lat * DEG)));
  const all: SpotCandidate[] = [];
  for (let la = lat - dLat; la <= lat + dLat; la += step) {
    for (let lo = lon - dLon; lo <= lon + dLon; lo += step / Math.max(0.2, Math.cos(la * DEG))) {
      const km = distanceKm(lat, lon, la, lo);
      if (km > radiusKm) continue;
      const sqm = map.sqm(la, lo);
      if (sqm != null && 10 * darknessOf(sqm) >= minScore) all.push({ lat: la, lon: ((lo + 540) % 360) - 180, sqm, km });
    }
  }
  all.sort((a, b) => a.km - b.km);
  const picked: SpotCandidate[] = [];
  for (const c of all) {
    if (picked.every((p) => distanceKm(p.lat, p.lon, c.lat, c.lon) >= spacingKm)) picked.push(c);
    if (picked.length >= max) break;
  }
  return picked;
}

export function bearing(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const p1 = lat1 * DEG;
  const p2 = lat2 * DEG;
  const dl = (lon2 - lon1) * DEG;
  const y = Math.sin(dl) * Math.cos(p2);
  const x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
  return ((Math.atan2(y, x) / DEG) + 360) % 360;
}

// ---------------------------------------------------------------------- events

export interface ShowerWindow {
  shower: Shower;
  peakRate: number;
  peakTime: Date;
}

/** Strongest shower over the next `hours`, as meteors/hour you'd see from here. */
export function bestShowerWithin(obs: Observer, now: Date, sqm: number, hours = 12): ShowerWindow | null {
  const baseLM = limitingMagOf(sqm);
  let best: ShowerWindow | null = null;
  for (let m = 0; m <= hours * 60; m += 15) {
    const t = new Date(now.getTime() + m * 60_000);
    const sunAlt = bodyAltAz(obs, t, Body.Sun).alt;
    if (sunAlt > -12) continue;
    const moon = bodyAltAz(obs, t, Body.Moon);
    const lm = effectiveLM(baseLM, sunAlt, moon.alt, moonIllumination(t));
    const sol = solarLongitude(t);
    for (const s of SHOWERS) {
      const zhr = zhrAt(s, sol);
      if (zhr <= 0) continue;
      const rd = radiantAt(s, sol);
      const rate = hourlyRate(zhr, s.r, raDecToAltAz(obs, t, rd.ra, rd.dec).alt, lm, sunAlt);
      if (!best || rate > best.peakRate) best = { shower: s, peakRate: rate, peakTime: t };
    }
  }
  return best;
}

export interface ShowerPeak {
  shower: Shower;
  peak: Date;
  moonIllum: number;
  /** Radiant altitude at 3 AM local solar time on the peak night. */
  radiantAlt: number;
}

/** Next peak of a major shower (ZHR 15+), counting one that's peaking within the last day. */
export function nextMajorShower(obs: Observer, now: Date): ShowerPeak | null {
  const from = new Date(now.getTime() - 86400_000);
  let best: ShowerPeak | null = null;
  for (const s of SHOWERS.filter((x) => x.zhr >= 15)) {
    const peak = dateOfSolarLongitude(s.solMax, from);
    if (!peak || (best && peak > best.peak)) continue;
    const solarNoon = Date.UTC(peak.getUTCFullYear(), peak.getUTCMonth(), peak.getUTCDate(), 12) - (obs.longitude / 15) * HOUR;
    const threeAm = new Date(solarNoon + 15 * HOUR);
    const rd = radiantAt(s, s.solMax);
    best = { shower: s, peak, moonIllum: moonIllumination(peak), radiantAlt: raDecToAltAz(obs, threeAm, rd.ra, rd.dec).alt };
  }
  return best;
}

const kindName = (k: EclipseKind) =>
  k === EclipseKind.Total ? 'Total' : k === EclipseKind.Annular ? 'Annular' : k === EclipseKind.Partial ? 'Partial' : 'Penumbral';

export interface LunarEclipseEvent {
  kind: string;
  peak: Date;
  moonAlt: number;
}

/** Next partial or total lunar eclipse with the Moon above the horizon here at mid-eclipse. */
export function nextLunarEclipse(obs: Observer, now: Date): LunarEclipseEvent | null {
  let e = SearchLunarEclipse(new Date(now.getTime() - 4 * HOUR));
  for (let k = 0; k < 40; k++) {
    if (e.kind === EclipseKind.Partial || e.kind === EclipseKind.Total) {
      const alt = bodyAltAz(obs, e.peak.date, Body.Moon).alt;
      if (alt > 0) return { kind: kindName(e.kind), peak: e.peak.date, moonAlt: alt };
    }
    e = NextLunarEclipse(e.peak);
  }
  return null;
}

export interface SolarEclipseEvent {
  kind: string;
  peak: Date;
  sunAlt: number;
  obscuration: number;
}

/** Next solar eclipse visible from here, at least partially, with the Sun up at maximum. */
export function nextLocalSolarEclipse(obs: Observer, now: Date): SolarEclipseEvent | null {
  let e = SearchLocalSolarEclipse(new Date(now.getTime() - 4 * HOUR), obs);
  for (let k = 0; k < 40; k++) {
    if (e.peak.altitude > 0) return { kind: kindName(e.kind), peak: e.peak.time.date, sunAlt: e.peak.altitude, obscuration: e.obscuration };
    e = NextLocalSolarEclipse(e.peak.time, obs);
  }
  return null;
}

export interface GlobalEclipseEvent {
  kind: string;
  peak: Date;
  lat: number;
  lon: number;
  km: number;
}

/** Next total or annular solar eclipse anywhere, and how far its point of greatest eclipse is. */
export function nextCentralSolarEclipse(lat: number, lon: number, now: Date): GlobalEclipseEvent | null {
  let e = SearchGlobalSolarEclipse(now);
  for (let k = 0; k < 10; k++) {
    if ((e.kind === EclipseKind.Total || e.kind === EclipseKind.Annular) && e.latitude != null && e.longitude != null) {
      return { kind: kindName(e.kind), peak: e.peak.date, lat: e.latitude, lon: e.longitude, km: distanceKm(lat, lon, e.latitude, e.longitude) };
    }
    e = NextGlobalSolarEclipse(e.peak);
  }
  return null;
}
