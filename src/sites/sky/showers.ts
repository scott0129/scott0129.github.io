// Annual meteor showers the page knows about.
//
// Activity windows (sol begin / max / end, J2000 solar longitude in degrees) and
// the population index r are taken from the Global Meteor Network's operational
// shower table (https://globalmeteornetwork.org/flux/), so they also name GMN's
// flux plots. Radiant positions, radiant drift, entry speed and peak ZHR are
// typical values from the IMO Meteor Shower Calendar, good to a few degrees.
// The rise/fall slopes describe how fast activity falls off around the peak:
// ZHR(sol) = peak * 10^(-B * |sol - solMax|), the usual IMO activity profile.

export interface Shower {
  code: string;
  name: string;
  solBegin: number;
  solMax: number;
  solEnd: number;
  /** Population index from GMN: how much fainter the average meteor is. */
  r: number;
  zhr: number;
  /** Radiant at the peak, J2000, degrees. */
  ra: number;
  dec: number;
  /** Radiant drift, degrees per degree of solar longitude (≈ per day). */
  dRa: number;
  dDec: number;
  /** Geocentric entry speed, km/s. */
  speed: number;
  bRise: number;
  bFall: number;
  note: string;
}

export const SHOWERS: Shower[] = [
  { code: 'QUA', name: 'Quadrantids', solBegin: 281, solMax: 283, solEnd: 285, r: 2.1, zhr: 80, ra: 230, dec: 49, dRa: 0.8, dDec: -0.2, speed: 41, bRise: 1.8, bFall: 1.8, note: 'Strong but only a few hours wide. Best from the Northern Hemisphere before dawn.' },
  { code: 'LYR', name: 'April Lyrids', solBegin: 30, solMax: 32.4, solEnd: 34, r: 2.1, zhr: 18, ra: 272, dec: 33, dRa: 1.1, dDec: 0, speed: 49, bRise: 0.9, bFall: 0.9, note: 'Modest, with the odd bright fireball. Radiant rises late evening.' },
  { code: 'ETA', name: 'eta Aquariids', solBegin: 30, solMax: 46, solEnd: 66, r: 2.1, zhr: 50, ra: 338, dec: -1, dRa: 0.9, dDec: 0.4, speed: 66, bRise: 0.08, bFall: 0.08, note: "Halley's Comet debris. Fast meteors, best from the tropics and south, last hours before dawn." },
  { code: 'SDA', name: 'Southern delta Aquariids', solBegin: 114, solMax: 125.5, solEnd: 145, r: 2.3, zhr: 25, ra: 340, dec: -16, dRa: 0.8, dDec: 0.2, speed: 41, bRise: 0.07, bFall: 0.07, note: 'A long, steady late-July shower. Favours southern latitudes.' },
  { code: 'CAP', name: 'alpha Capricornids', solBegin: 110, solMax: 127.1, solEnd: 135, r: 2.5, zhr: 5, ra: 307, dec: -8, dRa: 0.9, dDec: 0.3, speed: 23, bRise: 0.1, bFall: 0.1, note: 'Low rates, but slow and often bright.' },
  { code: 'PER', name: 'Perseids', solBegin: 123, solMax: 140.4, solEnd: 147, r: 2.0, zhr: 100, ra: 48, dec: 58, dRa: 1.35, dDec: 0.12, speed: 59, bRise: 0.2, bFall: 0.4, note: 'The classic warm-night shower. Rates build steadily after midnight.' },
  { code: 'KCG', name: 'kappa Cygnids', solBegin: 130, solMax: 145, solEnd: 152.2, r: 2.1, zhr: 3, ra: 286, dec: 59, dRa: 0.5, dDec: 0, speed: 23, bRise: 0.1, bFall: 0.1, note: 'Sparse, slow meteors overlapping the Perseids.' },
  { code: 'AUR', name: 'Aurigids', solBegin: 154.2, solMax: 158.6, solEnd: 167.7, r: 2.6, zhr: 6, ra: 91, dec: 39, dRa: 1.1, dDec: 0, speed: 66, bRise: 0.6, bFall: 0.6, note: 'Short shower with occasional outbursts. Radiant up after midnight.' },
  { code: 'DRA', name: 'October Draconids', solBegin: 192, solMax: 195.5, solEnd: 197, r: 2.5, zhr: 10, ra: 262, dec: 54, dRa: 0, dDec: 0, speed: 20, bRise: 1.5, bFall: 1.5, note: 'Usually quiet, occasionally storms. Unusually, best in the evening.' },
  { code: 'STA', name: 'Southern Taurids', solBegin: 190, solMax: 216, solEnd: 230, r: 2.3, zhr: 5, ra: 45, dec: 14, dRa: 0.8, dDec: 0.3, speed: 27, bRise: 0.03, bFall: 0.03, note: 'Slow, low-rate, known for fireballs. Up most of the night.' },
  { code: 'ORI', name: 'Orionids', solBegin: 198, solMax: 209, solEnd: 225, r: 2.2, zhr: 20, ra: 95, dec: 16, dRa: 0.7, dDec: 0.1, speed: 66, bRise: 0.12, bFall: 0.12, note: "Halley's other shower. Fast meteors, best after 2 AM." },
  { code: 'NTA', name: 'Northern Taurids', solBegin: 217, solMax: 224.5, solEnd: 241, r: 2.3, zhr: 5, ra: 53, dec: 21, dRa: 0.8, dDec: 0.2, speed: 29, bRise: 0.03, bFall: 0.03, note: 'Companion to the Southern Taurids; slow fireballs.' },
  { code: 'LEO', name: 'Leonids', solBegin: 224, solMax: 235, solEnd: 245, r: 2.9, zhr: 15, ra: 152, dec: 22, dRa: 0.7, dDec: -0.4, speed: 71, bRise: 0.4, bFall: 0.4, note: 'The fastest meteors of the year. Radiant rises around midnight.' },
  { code: 'HYD', name: 'sigma Hydrids', solBegin: 238, solMax: 256, solEnd: 270, r: 3.0, zhr: 7, ra: 122, dec: 1, dRa: 0.7, dDec: -0.2, speed: 58, bRise: 0.1, bFall: 0.1, note: 'Minor shower, best in the hours after midnight.' },
  { code: 'MON', name: 'December Monocerotids', solBegin: 250, solMax: 261, solEnd: 266, r: 3.0, zhr: 3, ra: 100, dec: 8, dRa: 0.8, dDec: 0, speed: 41, bRise: 0.25, bFall: 0.25, note: 'Faint, minor shower near the Geminids.' },
  { code: 'GEM', name: 'Geminids', solBegin: 256, solMax: 262, solEnd: 266, r: 1.9, zhr: 150, ra: 112, dec: 33, dRa: 1.0, dDec: -0.15, speed: 35, bRise: 0.39, bFall: 0.81, note: 'The best shower of the year. Radiant is up from mid-evening, so even early nights are good.' },
  { code: 'URS', name: 'Ursids', solBegin: 269, solMax: 270.4, solEnd: 272, r: 1.7, zhr: 10, ra: 217, dec: 76, dRa: 0, dDec: 0, speed: 33, bRise: 0.8, bFall: 0.8, note: 'Circumpolar radiant for northern observers, so it never sets.' },
];

/** Signed difference a - b in degrees, wrapped to (-180, 180]. */
export function solDiff(a: number, b: number): number {
  let d = (a - b) % 360;
  if (d > 180) d -= 360;
  if (d <= -180) d += 360;
  return d;
}

export function isActive(s: Shower, sol: number): boolean {
  const fromBegin = solDiff(sol, s.solBegin);
  const span = solDiff(s.solEnd, s.solBegin) + (s.solEnd < s.solBegin ? 360 : 0);
  const along = fromBegin < 0 ? fromBegin + 360 : fromBegin;
  return along <= span;
}

/** Modelled ZHR at a solar longitude; 0 outside the activity window. */
export function zhrAt(s: Shower, sol: number): number {
  if (!isActive(s, sol)) return 0;
  const d = solDiff(sol, s.solMax);
  const b = d < 0 ? s.bRise : s.bFall;
  return s.zhr * Math.pow(10, -b * Math.abs(d));
}

/** Radiant position at a solar longitude, allowing for drift. */
export function radiantAt(s: Shower, sol: number): { ra: number; dec: number } {
  const d = solDiff(sol, s.solMax);
  return { ra: (s.ra + s.dRa * d + 360) % 360, dec: s.dec + s.dDec * d };
}

/** GMN flux plot for a shower. `year` is a 4-digit year or 'all'. */
export function gmnPlotUrl(s: Shower, year: number | 'all'): string {
  const range = `${s.solBegin.toFixed(2)}-${s.solEnd.toFixed(2)}`;
  const suffix = year === 'all' ? 'all_years' : `year_${year}`;
  return `https://globalmeteornetwork.org/flux/plots/flux_${s.code}_sol%3D${range}_${suffix}.png`;
}
