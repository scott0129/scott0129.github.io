import { Body, Equator, Horizon, Illumination, MoonPhase, Observer, SearchAltitude, SearchSunLongitude, SunPosition } from 'astronomy-engine';
import { SHOWERS, radiantAt, zhrAt, type Shower } from './showers';

const HOUR = 3600_000;
const DEG = Math.PI / 180;

// Shower solar longitudes are J2000; astronomy-engine's SunPosition is of-date.
// General precession moves the equinox about 1.3970° per century.
function precessionDeg(date: Date): number {
  const centuries = (date.getTime() - Date.UTC(2000, 0, 1, 12)) / (36525 * 86400_000);
  return 1.397 * centuries;
}

/** J2000 solar longitude in degrees. */
export function solarLongitude(date: Date): number {
  return (SunPosition(date).elon - precessionDeg(date) + 360) % 360;
}

/** When the Sun next reaches a J2000 solar longitude after `start`. */
export function dateOfSolarLongitude(sol: number, start: Date): Date | null {
  const target = (sol + precessionDeg(start) + 360) % 360;
  // SearchSunLongitude can skip a target only a few degrees ahead of its start
  // and return the following year's, so start it a week before a rough estimate.
  const ahead = (((target - SunPosition(start).elon) % 360) + 360) % 360;
  const estimate = start.getTime() + (ahead / 0.98565) * 86400_000;
  const t = SearchSunLongitude(target, new Date(estimate - 7 * 86400_000), 14);
  return t ? t.date : null;
}

export interface AltAz {
  alt: number;
  az: number;
}

export function raDecToAltAz(obs: Observer, date: Date, raDeg: number, decDeg: number): AltAz {
  const h = Horizon(date, obs, raDeg / 15, decDeg, 'normal');
  return { alt: h.altitude, az: h.azimuth };
}

export function bodyAltAz(obs: Observer, date: Date, body: Body): AltAz {
  const eq = Equator(body, date, obs, true, true);
  const h = Horizon(date, obs, eq.ra, eq.dec, 'normal');
  return { alt: h.altitude, az: h.azimuth };
}

export function moonIllumination(date: Date): number {
  return Illumination(Body.Moon, date).phase_fraction;
}

export function moonPhaseName(date: Date): string {
  const p = MoonPhase(date);
  if (p < 22.5 || p >= 337.5) return 'New moon';
  if (p < 67.5) return 'Waxing crescent';
  if (p < 112.5) return 'First quarter';
  if (p < 157.5) return 'Waxing gibbous';
  if (p < 202.5) return 'Full moon';
  if (p < 247.5) return 'Waning gibbous';
  if (p < 292.5) return 'Last quarter';
  return 'Waning crescent';
}

/** Angular separation between two alt/az directions, degrees. */
export function separation(a: AltAz, b: AltAz): number {
  const c = Math.sin(a.alt * DEG) * Math.sin(b.alt * DEG) + Math.cos(a.alt * DEG) * Math.cos(b.alt * DEG) * Math.cos((a.az - b.az) * DEG);
  return Math.acos(Math.max(-1, Math.min(1, c))) / DEG;
}

// Naked-eye limiting magnitude for each Bortle class (middle of its range).
export const BORTLE_LM = [0, 7.8, 7.3, 6.8, 6.3, 5.8, 5.3, 4.8, 4.3, 4.0];
export const BORTLE_LABEL = [
  '',
  '1 · Excellent dark site',
  '2 · Truly dark site',
  '3 · Rural sky',
  '4 · Rural/suburban transition',
  '5 · Suburban sky',
  '6 · Bright suburban sky',
  '7 · Suburban/urban transition',
  '8 · City sky',
  '9 · Inner-city sky',
];

/**
 * Limiting magnitude after moonlight and twilight. These are rough rules of
 * thumb: a high full moon costs about two magnitudes, and the sky only counts
 * as properly dark once the Sun is 18° down.
 */
export function effectiveLM(baseLM: number, sunAlt: number, moonAlt: number, moonIllum: number): number {
  let lm = baseLM;
  if (moonAlt > 0) lm -= 2.2 * moonIllum * Math.sqrt(Math.sin(moonAlt * DEG));
  if (sunAlt > -18) lm -= Math.min(3, ((sunAlt + 18) / 6) * 1.5);
  return Math.max(lm, 2);
}

/** Expected meteors per hour for one observer: ZHR corrected for radiant height and sky. */
export function hourlyRate(zhr: number, r: number, radiantAlt: number, lm: number, sunAlt: number): number {
  if (zhr <= 0 || radiantAlt <= 0 || sunAlt > -12) return 0;
  return zhr * Math.sin(radiantAlt * DEG) * Math.pow(r, lm - 6.5);
}

export interface NightWindow {
  /** Plot range: an hour before sunset to an hour after sunrise. */
  start: Date;
  end: Date;
  sunset: Date | null;
  sunrise: Date | null;
  duskAstro: Date | null;
  dawnAstro: Date | null;
}

/**
 * The night that begins on the evening of `isoDay` (YYYY-MM-DD, the observer's
 * calendar date). Starts searching from the observer's local solar noon, so it
 * works for any location whatever the browser's time zone is. Falls back to a
 * fixed evening-to-morning span when the Sun doesn't set or rise (polar
 * summer/winter).
 */
export function nightWindow(obs: Observer, isoDay: string): NightWindow {
  const [y, m, d] = isoDay.split('-').map(Number);
  const noon = new Date(Date.UTC(y, m - 1, d, 12) - (obs.longitude / 15) * HOUR);
  const sunset = SearchAltitude(Body.Sun, obs, -1, noon, 1, -0.833)?.date ?? null;
  const duskAstro = SearchAltitude(Body.Sun, obs, -1, noon, 1, -18)?.date ?? null;
  const from = sunset ?? noon;
  const sunrise = SearchAltitude(Body.Sun, obs, +1, from, 1, -0.833)?.date ?? null;
  const dawnAstro = SearchAltitude(Body.Sun, obs, +1, duskAstro ?? from, 1, -18)?.date ?? null;
  let start = sunset ? new Date(sunset.getTime() - HOUR) : new Date(noon.getTime() + 6 * HOUR);
  let end = sunrise ? new Date(sunrise.getTime() + HOUR) : new Date(noon.getTime() + 18 * HOUR);
  if (end.getTime() - start.getTime() > 20 * HOUR || end <= start) {
    start = new Date(noon.getTime() + 4 * HOUR);
    end = new Date(noon.getTime() + 20 * HOUR);
  }
  return { start, end, sunset, sunrise, duskAstro, dawnAstro };
}

export interface ShowerSample {
  shower: Shower;
  zhr: number;
  radiant: AltAz;
  rate: number;
}

export interface Sample {
  t: Date;
  sunAlt: number;
  moon: AltAz;
  moonIllum: number;
  lm: number;
  showers: ShowerSample[];
  totalRate: number;
}

/** Everything the charts need, every `stepMin` minutes across the night. */
export function sampleNight(obs: Observer, night: NightWindow, baseLM: number, showers: Shower[], stepMin = 10): Sample[] {
  const out: Sample[] = [];
  for (let t = night.start.getTime(); t <= night.end.getTime(); t += stepMin * 60_000) {
    const date = new Date(t);
    const sunAlt = bodyAltAz(obs, date, Body.Sun).alt;
    const moon = bodyAltAz(obs, date, Body.Moon);
    const moonIllum = moonIllumination(date);
    const lm = effectiveLM(baseLM, sunAlt, moon.alt, moonIllum);
    const sol = solarLongitude(date);
    const ss = showers.map((shower) => {
      const zhr = zhrAt(shower, sol);
      const rd = radiantAt(shower, sol);
      const radiant = raDecToAltAz(obs, date, rd.ra, rd.dec);
      return { shower, zhr, radiant, rate: hourlyRate(zhr, shower.r, radiant.alt, lm, sunAlt) };
    });
    out.push({ t: date, sunAlt, moon, moonIllum, lm, showers: ss, totalRate: ss.reduce((a, s) => a + s.rate, 0) });
  }
  return out;
}

/** Showers worth plotting on a given night: modelled ZHR of at least 2 at some point. */
export function showersForNight(night: NightWindow): Shower[] {
  const mid = new Date((night.start.getTime() + night.end.getTime()) / 2);
  const sol = solarLongitude(mid);
  return SHOWERS.filter((s) => zhrAt(s, sol) >= 2).sort((a, b) => zhrAt(b, sol) - zhrAt(a, sol));
}

/**
 * Best direction to face: meteors are most often seen 30-50° from the radiant,
 * fairly high up (less atmosphere in the way), and away from the Moon.
 */
export function bestLookDirection(sample: Sample): AltAz | null {
  if (sample.sunAlt > -12) return null;
  let best: AltAz | null = null;
  let bestScore = -Infinity;
  for (const alt of [45, 55, 65]) {
    for (let az = 0; az < 360; az += 5) {
      const dir = { alt, az };
      let score = 0;
      for (const s of sample.showers) {
        if (s.rate <= 0) continue;
        const d = separation(dir, s.radiant);
        score += s.rate * Math.exp(-(((d - 40) / 25) ** 2));
      }
      if (score === 0) score = 0.01 * Math.sin(alt * DEG); // no showers: just look high
      if (sample.moon.alt > 0) {
        const dm = separation(dir, sample.moon);
        score *= 1 - 0.85 * sample.moonIllum * Math.exp(-((dm / 35) ** 2));
      }
      if (score > bestScore) {
        bestScore = score;
        best = dir;
      }
    }
  }
  return best;
}

const COMPASS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
export function compass(az: number): string {
  return COMPASS[Math.round(((az % 360) + 360) % 360 / 22.5) % 16];
}

// Bright stars for orientation on the sky dome (J2000 RA/Dec, degrees; V mag).
export const BRIGHT_STARS: { name: string; ra: number; dec: number; mag: number }[] = [
  { name: 'Sirius', ra: 101.29, dec: -16.72, mag: -1.46 },
  { name: 'Canopus', ra: 95.99, dec: -52.7, mag: -0.74 },
  { name: 'Arcturus', ra: 213.92, dec: 19.18, mag: -0.05 },
  { name: 'Vega', ra: 279.23, dec: 38.78, mag: 0.03 },
  { name: 'Capella', ra: 79.17, dec: 46.0, mag: 0.08 },
  { name: 'Rigel', ra: 78.63, dec: -8.2, mag: 0.13 },
  { name: 'Procyon', ra: 114.83, dec: 5.22, mag: 0.34 },
  { name: 'Betelgeuse', ra: 88.79, dec: 7.41, mag: 0.5 },
  { name: 'Achernar', ra: 24.43, dec: -57.24, mag: 0.46 },
  { name: 'Altair', ra: 297.7, dec: 8.87, mag: 0.77 },
  { name: 'Aldebaran', ra: 68.98, dec: 16.51, mag: 0.85 },
  { name: 'Antares', ra: 247.35, dec: -26.43, mag: 0.96 },
  { name: 'Spica', ra: 201.3, dec: -11.16, mag: 0.97 },
  { name: 'Pollux', ra: 116.33, dec: 28.03, mag: 1.14 },
  { name: 'Fomalhaut', ra: 344.41, dec: -29.62, mag: 1.16 },
  { name: 'Deneb', ra: 310.36, dec: 45.28, mag: 1.25 },
  { name: 'Regulus', ra: 152.09, dec: 11.97, mag: 1.35 },
  { name: 'Polaris', ra: 37.95, dec: 89.26, mag: 1.98 },
];

export const PLANETS = [Body.Venus, Body.Mars, Body.Jupiter, Body.Saturn];
