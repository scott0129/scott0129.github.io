// Data for /sky that browsers can't fetch themselves (no CORS), saved into
// public/sky-data/ at build time:
//   comets.json  orbits and brightness models of comets near perihelion (JPL SBDB)
//   iss.txt      the ISS's latest orbit (CelesTrak), a fallback for live sources
// The deploy workflow rebuilds daily so these stay fresh. If a source is
// unreachable the previous file is kept (or an empty one written), so a
// network hiccup never fails the build.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';

const OUT = 'public/sky-data';
mkdirSync(OUT, { recursive: true });

async function get(url, as = 'text') {
  const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return as === 'json' ? res.json() : res.text();
}

function keepOrDefault(file, fallback, err) {
  console.warn(`sky-data: ${file} not updated (${err.message ?? err})`);
  if (!existsSync(`${OUT}/${file}`)) writeFileSync(`${OUT}/${file}`, fallback);
}

const DAY = 86400_000;
const jdNow = Date.now() / DAY + 2440587.5;

try {
  const fields = 'full_name,e,q,i,om,w,tp,M1,K1';
  const j = await get(`https://ssd-api.jpl.nasa.gov/sbdb_query.api?fields=${fields}&sb-kind=c`, 'json');
  const idx = Object.fromEntries(j.fields.map((f, k) => [f, k]));
  const comets = [];
  for (const row of j.data) {
    const num = (f) => (row[idx[f]] == null ? NaN : Number(row[idx[f]]));
    const c = {
      name: String(row[idx.full_name]).trim(),
      e: num('e'),
      q: num('q'),
      i: num('i'),
      om: num('om'),
      w: num('w'),
      tp: num('tp'),
      M1: num('M1'),
      K1: Number.isFinite(num('K1')) ? num('K1') : 10,
    };
    if (![c.e, c.q, c.i, c.om, c.w, c.tp, c.M1].every(Number.isFinite)) continue;
    // Perihelion from a year ago to three years ahead, close enough to the Sun
    // to matter, and bright enough to plausibly reach binocular range (mag 10)
    // even on the most favourable geometry.
    if (c.tp < jdNow - 365 || c.tp > jdNow + 3 * 365 || c.q > 4) continue;
    const bestCase = c.M1 + c.K1 * Math.log10(c.q) + 5 * Math.log10(Math.max(0.1, Math.abs(c.q - 1)));
    if (bestCase > 10) continue;
    comets.push(c);
  }
  writeFileSync(`${OUT}/comets.json`, JSON.stringify({ updated: new Date().toISOString(), comets }));
  console.log(`sky-data: ${comets.length} comets`);
} catch (e) {
  keepOrDefault('comets.json', JSON.stringify({ updated: null, comets: [] }), e);
}

try {
  const tle = await get('https://celestrak.org/NORAD/elements/gp.php?CATNR=25544&FORMAT=TLE');
  if (!/^1 25544/m.test(tle)) throw new Error('unexpected response');
  writeFileSync(`${OUT}/iss.txt`, tle);
  console.log('sky-data: ISS orbit saved');
} catch (e) {
  keepOrDefault('iss.txt', '', e);
}
