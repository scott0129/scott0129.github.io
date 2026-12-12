import { useEffect, useMemo, useState } from 'react';
import { Observer } from 'astronomy-engine';
import { compass } from './astro';
import { fetchComets, nextBrightComet, sightingWithin, type CometData, type CometSighting } from './comets';
import { distanceKm } from './darkSites';
import { timeFormatter } from './format';
import {
  bearing,
  bestShowerWithin,
  cloudAt,
  cloudFactor,
  darkCandidates,
  darkHours,
  nextCentralSolarEclipse,
  nextLocalSolarEclipse,
  nextLunarEclipse,
  nextMajorShower,
  qualityTimeline,
  viewingQuality,
  type Quality,
} from './outlook';
import { fetchIssTle, findTransits, type Tle, type Transit } from './iss';
import { BORTLE_SQM, darknessOf, loadLightMap, type LightMap } from './lightPollution';
import { fetchCloudsAt, fetchRoadAccess, type CloudForecast, type Drive } from './remote';

const RADIUS_KM = 160.934; // 100 miles
const GOOD = 5;
const ISS_DAYS = 10;

const useMiles = typeof navigator !== 'undefined' && /^en-(US|GB|LR|MM)/.test(navigator.language);
const fmtDist = (km: number) => (useMiles ? `${Math.round(km * 0.621371)} mi` : `${Math.round(km)} km`);
const fmtDuration = (min: number) => {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return h ? `${h} h ${m.toString().padStart(2, '0')} min` : `${m} min`;
};

function dateTimeFormatter(tz: string | undefined) {
  const f = new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    ...(tz ? { timeZone: tz } : {}),
  });
  return (d: Date) => f.format(d);
}

function dateFormatter(tz: string | undefined) {
  const f = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric', ...(tz ? { timeZone: tz } : {}) });
  return (d: Date) => f.format(d);
}

function useNow(everyMs: number): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), everyMs);
    return () => clearInterval(id);
  }, [everyMs]);
  return now;
}

/** Run a slow synchronous calculation after the page has painted. */
function useDeferred<T>(fn: () => T, deps: unknown[]): T | undefined {
  const [value, setValue] = useState<T>();
  useEffect(() => {
    setValue(undefined);
    const id = setTimeout(() => setValue(fn()), 30);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return value;
}

interface GlanceProps {
  lat: number;
  lon: number;
  bortle: number;
  clouds: CloudForecast | null;
  onPlan: (lat: number, lon: number) => void;
}

export default function Glance({ lat, lon, bortle, clouds, onPlan }: GlanceProps) {
  const obs = useMemo(() => new Observer(lat, lon, 0), [lat, lon]);
  const now = useNow(5 * 60_000);
  const tz = clouds?.timezone;

  const [lightMap, setLightMap] = useState<LightMap | null>(null);
  const [lightError, setLightError] = useState(false);
  useEffect(() => {
    let live = true;
    setLightMap(null);
    setLightError(false);
    loadLightMap(lat, lon, RADIUS_KM + 10)
      .then((m) => live && setLightMap(m))
      .catch((e) => {
        console.warn(e);
        if (live) setLightError(true);
      });
    return () => {
      live = false;
    };
  }, [lat, lon]);

  const atlasSqm = lightMap?.sqm(lat, lon) ?? null;
  const sqm = atlasSqm ?? BORTLE_SQM[bortle];

  return (
    <section className="sky-glance">
      <div className="sky-glance-row">
        <QualityCard obs={obs} now={now} sqm={sqm} fromAtlas={atlasSqm != null} clouds={clouds} tz={tz} />
        <SpotCard lat={lat} lon={lon} obs={obs} now={now} lightMap={lightMap} lightError={lightError} onPlan={onPlan} />
        <EventsCard lat={lat} lon={lon} obs={obs} now={now} sqm={sqm} tz={tz} />
      </div>
    </section>
  );
}

// ----------------------------------------------------------- viewing quality

const verdict = (s: number) => (s < 2 ? 'Poor' : s < 4 ? 'Fair' : s < 6 ? 'Decent' : s < 8 ? 'Good' : 'Excellent');

function limitingReason(q: Quality): string {
  if (q.sunAlt > -6) return "It's daytime.";
  if (q.parts.clouds < 0.3) return `Too cloudy (${q.cloud}% cover).`;
  if (q.parts.moon < 0.3) return `A bright Moon is up (${Math.round(q.moonIllum * 100)}% lit).`;
  if (q.parts.sun < 0.6) return 'Still twilight.';
  if (q.parts.sky < 0.4) return 'Light pollution washes out the sky here.';
  if (q.score >= 8) return 'Dark, clear and moonless. Get outside!';
  return 'Worth a look.';
}

function QualityCard({ obs, now, sqm, fromAtlas, clouds, tz }: { obs: Observer; now: Date; sqm: number; fromAtlas: boolean; clouds: CloudForecast | null; tz?: string }) {
  const q = viewingQuality(obs, now, sqm, cloudAt(clouds, now));
  const timeline = useMemo(() => qualityTimeline(obs, now, sqm, clouds), [obs, now, sqm, clouds]);
  const best = timeline.reduce<Quality | null>((b, x) => (!b || x.score > b.score ? x : b), null);
  const fmt = timeFormatter(tz, true);

  return (
    <div className="sky-card sky-tile">
      <h2>Star viewing quality</h2>
      <Dial value={q.score} />
      <p className="sky-tile-big">
        {q.score.toFixed(1)} <span>/ 10 · {verdict(q.score)}</span>
      </p>
      <p className="sky-tile-why">{limitingReason(q)}</p>
      <ul className="sky-factors">
        <li>Sun {q.sunAlt > 0 ? 'up' : `${Math.round(-q.sunAlt)}° down`}</li>
        <li>{q.cloud == null ? 'Clouds unknown' : `${q.cloud}% cloud`}</li>
        <li>Moon {q.moonAlt > 0 ? `up, ${Math.round(q.moonIllum * 100)}% lit` : 'down'}</li>
        <li title={fromAtlas ? 'From the Light Pollution Atlas 2025' : 'Estimated from the sky darkness you picked'}>
          Sky {sqm.toFixed(1)} mag/arcsec²
        </li>
      </ul>
      {best && best.score > q.score + 0.5 && (
        <p className="sky-note">
          Best in the next 24 h: <strong>{best.score.toFixed(1)}</strong> around {fmt(best.t)}.
        </p>
      )}
    </div>
  );
}

function Dial({ value }: { value: number }) {
  const r = 70;
  const cx = 90;
  const cy = 86;
  const pt = (frac: number, rad = r) => {
    const a = Math.PI * (1 - frac);
    return { x: cx + rad * Math.cos(a), y: cy - rad * Math.sin(a) };
  };
  const f = Math.max(0, Math.min(1, value / 10));
  const end = pt(f);
  const needle = pt(f, r - 18);
  return (
    <svg viewBox="0 0 180 104" className="sky-dial" role="img" aria-label={`Viewing quality ${value.toFixed(1)} out of 10`}>
      <path d={`M${cx - r},${cy} A${r},${r} 0 0 1 ${cx + r},${cy}`} fill="none" stroke="#e4dcc4" strokeWidth={14} strokeLinecap="round" />
      {f > 0.005 && (
        <path d={`M${cx - r},${cy} A${r},${r} 0 0 1 ${end.x.toFixed(2)},${end.y.toFixed(2)}`} fill="none" stroke="#268bd2" strokeWidth={14} strokeLinecap="round" />
      )}
      {[0, 5, 10].map((v) => {
        const p = pt(v / 10, r + 13);
        return (
          <text key={v} x={p.x} y={p.y + 4} textAnchor="middle" className="sky-axis">
            {v}
          </text>
        );
      })}
      <line x1={cx} y1={cy} x2={needle.x} y2={needle.y} stroke="#073642" strokeWidth={3} strokeLinecap="round" />
      <circle cx={cx} cy={cy} r={5} fill="#073642" />
    </svg>
  );
}

// ---------------------------------------------------------- nearest good spot

interface Spot {
  lat: number;
  lon: number;
  km: number;
  sqm: number;
  score: number;
  drive: Drive | null;
  cloud: number | null;
}

type SpotState =
  | { status: 'loading'; step: string }
  | { status: 'done'; spots: Spot[]; here: boolean; noRoads: boolean; noClouds: boolean }
  | { status: 'error'; message: string };

function SpotCard({ lat, lon, obs, now, lightMap, lightError, onPlan }: { lat: number; lon: number; obs: Observer; now: Date; lightMap: LightMap | null; lightError: boolean; onPlan: (lat: number, lon: number) => void }) {
  const [state, setState] = useState<SpotState>({ status: 'loading', step: 'Reading the light pollution atlas…' });
  // Refresh the search hourly, not on every tick.
  const hourKey = Math.floor(now.getTime() / 3600_000);

  useEffect(() => {
    if (lightError) {
      setState({ status: 'error', message: "The light pollution atlas couldn't be loaded, so dark spots can't be found right now." });
      return;
    }
    if (!lightMap) return;
    const ac = new AbortController();
    (async () => {
      setState({ status: 'loading', step: 'Looking for dark skies within 100 miles…' });
      const candidates = darkCandidates(lightMap, lat, lon, RADIUS_KM, GOOD);
      if (!candidates.length) {
        setState({ status: 'done', spots: [], here: false, noRoads: false, noClouds: false });
        return;
      }
      // Keep only spots near a road, using where the road actually is.
      let roadOk = true;
      let spots: Spot[] = [];
      try {
        setState({ status: 'loading', step: 'Checking which dark spots you can drive to…' });
        const roads = await fetchRoadAccess({ lat, lon }, candidates, ac.signal);
        candidates.forEach((c, i) => {
          const r = roads[i];
          if (!r || r.snapKm > 1.5 || !r.drive) return;
          const sqm = lightMap.sqm(r.lat, r.lon) ?? c.sqm;
          if (10 * darknessOf(sqm) < GOOD) return;
          spots.push({ lat: r.lat, lon: r.lon, km: distanceKm(lat, lon, r.lat, r.lon), sqm, score: 10 * darknessOf(sqm), drive: r.drive, cloud: null });
        });
      } catch (e) {
        if (ac.signal.aborted) return;
        console.warn(e);
        roadOk = false;
        spots = candidates.map((c) => ({ ...c, score: 10 * darknessOf(c.sqm), drive: null, cloud: null }));
      }
      spots.sort((a, b) => a.km - b.km);
      spots = spots.slice(0, 12);

      // Factor in tonight's clouds at each spot.
      let cloudOk = true;
      const hours = darkHours(obs, now);
      if (spots.length && hours.length) {
        try {
          setState({ status: 'loading', step: "Checking tonight's clouds at each spot…" });
          const fc = await fetchCloudsAt(spots, ac.signal);
          spots.forEach((s, i) => {
            const vals = hours
              .map((t) => {
                const k = fc[i]?.times.findIndex((x) => x.getTime() <= t.getTime() && t.getTime() < x.getTime() + 3600_000) ?? -1;
                return k >= 0 ? fc[i].total[k] : null;
              })
              .filter((v): v is number => v != null);
            if (vals.length) {
              s.cloud = Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
              s.score = 10 * darknessOf(s.sqm) * cloudFactor(s.cloud);
            }
          });
        } catch (e) {
          if (ac.signal.aborted) return;
          console.warn(e);
          cloudOk = false;
        }
      }
      const good = spots.filter((s) => s.score >= GOOD);
      const here = good.length > 0 && good[0].km < 3;
      setState({ status: 'done', spots: good, here, noRoads: !roadOk, noClouds: !cloudOk });
    })();
    return () => ac.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lightMap, lightError, lat, lon, hourKey]);

  return (
    <div className="sky-card sky-tile">
      <h2>Nearest good viewing spot</h2>
      {state.status === 'loading' && <p className="sky-note">{state.step}</p>}
      {state.status === 'error' && <p className="sky-note">{state.message}</p>}
      {state.status === 'done' && state.spots.length === 0 && (
        <>
          <Compass bearing={null} />
          <p className="sky-tile-why">No spot within 100 miles scores {GOOD}+ tonight.</p>
          <p className="sky-note">Either the skies around you are too bright, or the dark ones are clouded over.</p>
        </>
      )}
      {state.status === 'done' && state.spots.length > 0 && (() => {
        const s = state.spots[0];
        const b = bearing(lat, lon, s.lat, s.lon);
        return (
          <>
            <Compass bearing={state.here ? null : b} />
            <p className="sky-tile-big">
              {state.here ? "You're on it" : fmtDist(s.km)} <span>{state.here ? '' : compass(b)}</span>
            </p>
            <p className="sky-tile-why">
              Scores <strong>{s.score.toFixed(1)}</strong> tonight
              {s.drive && !state.here ? ` · ${fmtDuration(s.drive.minutes)} drive` : ''}
            </p>
            <ul className="sky-factors">
              <li>Sky {s.sqm.toFixed(1)} mag/arcsec²</li>
              <li>{s.cloud == null ? 'Clouds unknown' : `${s.cloud}% cloud after dark`}</li>
            </ul>
            <p className="sky-actions">
              <a href={`https://www.google.com/maps/dir/?api=1&origin=${lat},${lon}&destination=${s.lat.toFixed(5)},${s.lon.toFixed(5)}`}>Directions</a>
              <button type="button" className="paper-btn btn-small" onClick={() => onPlan(s.lat, s.lon)}>
                Plan here
              </button>
            </p>
            <p className="sky-note">
              Score is sky darkness × tonight's clouds there (the Moon is the same everywhere nearby). Spots are points next to
              a road, so check it's somewhere you can safely stop.
              {state.noRoads && ' Road check unavailable right now, so a spot might be off-road.'}
              {state.noClouds && " Cloud check unavailable, so this ignores tonight's clouds."}
            </p>
          </>
        );
      })()}
    </div>
  );
}

function Compass({ bearing: b }: { bearing: number | null }) {
  const c = 60;
  return (
    <svg viewBox="0 0 120 120" className="sky-compass" role="img" aria-label={b == null ? 'Compass' : `Compass pointing ${compass(b)}`}>
      <circle cx={c} cy={c} r={50} fill="#fdf6e3" stroke="#586e75" strokeWidth={2} />
      {[0, 90, 180, 270].map((a) => {
        const rad = (a * Math.PI) / 180;
        return (
          <text key={a} x={c + 40 * Math.sin(rad)} y={c - 40 * Math.cos(rad) + 4} textAnchor="middle" className="sky-compass-label">
            {'NESW'[a / 90]}
          </text>
        );
      })}
      {b != null ? (
        <g transform={`rotate(${b} ${c} ${c})`}>
          <path d={`M${c},${c - 32} L${c + 8},${c + 6} L${c},${c} L${c - 8},${c + 6} Z`} fill="#cb4b16" />
          <path d={`M${c},${c + 26} L${c + 5},${c + 4} L${c - 5},${c + 4} Z`} fill="#93a1a1" />
        </g>
      ) : (
        <circle cx={c} cy={c} r={8} fill="#93a1a1" />
      )}
    </svg>
  );
}

// ------------------------------------------------------------------- events

interface UpcomingRow {
  kind: string;
  when: Date | null;
  text: string;
  detail?: string;
  soon: boolean;
}

function EventsCard({ lat, lon, obs, now, sqm, tz }: { lat: number; lon: number; obs: Observer; now: Date; sqm: number; tz?: string }) {
  const dayKey = Math.floor(now.getTime() / 3600_000);
  const fmtWhen = dateTimeFormatter(tz);
  const fmtDay = dateFormatter(tz);
  const fmtTime = timeFormatter(tz, true);
  const soonUntil = now.getTime() + 12 * 3600_000;
  const isSoon = (d: Date | null | undefined) => !!d && d.getTime() >= now.getTime() - 3600_000 && d.getTime() <= soonUntil;

  const astro = useDeferred(
    () => ({
      shower12: bestShowerWithin(obs, now, sqm, 12),
      shower: nextMajorShower(obs, now),
      lunar: nextLunarEclipse(obs, now),
      solar: nextLocalSolarEclipse(obs, now),
      central: nextCentralSolarEclipse(lat, lon, now),
    }),
    [obs, dayKey, sqm],
  );

  const [comets, setComets] = useState<CometData | null | 'error'>(null);
  useEffect(() => {
    fetchComets()
      .then(setComets)
      .catch((e) => {
        console.warn(e);
        setComets('error');
      });
  }, []);
  const comet = useDeferred<{ tonight: CometSighting | null; next: CometSighting | null } | null>(() => {
    if (!comets || comets === 'error') return null;
    let tonight: CometSighting | null = null;
    for (const c of comets.comets) {
      const s = sightingWithin(c, obs, now, 12);
      if (s && s.mag <= 6 && (!tonight || s.mag < tonight.mag)) tonight = s;
    }
    return { tonight, next: nextBrightComet(comets, obs, now, 7) };
  }, [comets, obs, dayKey]);

  const [tle, setTle] = useState<Tle | null | 'error'>(null);
  useEffect(() => {
    const ac = new AbortController();
    fetchIssTle(ac.signal)
      .then(setTle)
      .catch((e) => {
        if (!ac.signal.aborted) {
          console.warn(e);
          setTle('error');
        }
      });
    return () => ac.abort();
  }, []);
  const iss = useDeferred<{ next: Transit | null; closest: Transit | null; until: Date } | null>(() => {
    if (!tle || tle === 'error') return null;
    const until = new Date(Math.min(now.getTime() + ISS_DAYS * 86400_000, tle.epoch.getTime() + 14 * 86400_000));
    if (until <= now) return { next: null, closest: null, until };
    const r = findTransits(tle, lat, lon, now, until, RADIUS_KM);
    return { next: r.transits[0] ?? null, closest: r.closest, until };
  }, [tle, lat, lon, dayKey]);

  const rows: UpcomingRow[] = [];
  // ISS
  if (iss) {
    if (iss.next) {
      const t = iss.next;
      const b = bearing(lat, lon, t.lat, t.lon);
      rows.push({
        kind: 'ISS lunar transit',
        when: t.time,
        soon: isSoon(t.time),
        text: t.distanceKm < 3 ? 'Visible from right here' : `Centre line ${fmtDist(t.distanceKm)} ${compass(b)} of you`,
        detail: `At ${t.lat.toFixed(3)}, ${t.lon.toFixed(3)}, Moon ${Math.round(t.moonAlt)}° up. The ISS crosses the Moon in under a second along a path a few km wide; check the exact spot on transit-finder.com.${(t.time.getTime() - now.getTime()) / 86400_000 > 3 ? ' More than 3 days out, so the path may shift by tens of km.' : ''}`,
      });
    } else {
      rows.push({
        kind: 'ISS lunar transit',
        when: null,
        soon: false,
        text: `None within ${fmtDist(RADIUS_KM)} before ${fmtDay(iss.until)}`,
        detail: iss.closest ? `Closest: ${fmtDist(iss.closest.distanceKm)} away on ${fmtDay(iss.closest.time)}. ISS orbits can only be predicted about ${ISS_DAYS} days ahead.` : undefined,
      });
    }
  } else {
    rows.push({ kind: 'ISS lunar transit', when: null, soon: false, text: tle === 'error' ? "Couldn't get the ISS's orbit right now." : 'Calculating…' });
  }

  // Meteor showers
  if (astro) {
    const w = astro.shower12;
    if (w && w.peakRate >= 8) {
      rows.push({
        kind: 'Meteor shower',
        when: w.peakTime,
        soon: true,
        text: `${w.shower.name}: up to ~${Math.round(w.peakRate)}/hr from here`,
        detail: `Best around ${fmtTime(w.peakTime)}. ${w.shower.note}`,
      });
    }
    const s = astro.shower;
    if (s && !(w && w.peakRate >= 8 && w.shower.code === s.shower.code && isSoon(s.peak))) {
      rows.push({
        kind: 'Meteor shower',
        when: s.peak,
        soon: false,
        text: `${s.shower.name} peak (up to ${s.shower.zhr}/hr in perfect skies)`,
        detail: `${s.radiantAlt > 20 ? 'Well placed from here' : s.radiantAlt > 0 ? 'Radiant low from here' : 'Radiant stays low or below the horizon from here'}; Moon ${Math.round(s.moonIllum * 100)}% lit.`,
      });
    }
    // Eclipses
    if (astro.lunar) {
      const e = astro.lunar;
      rows.push({ kind: 'Lunar eclipse', when: e.peak, soon: isSoon(e.peak), text: `${e.kind} lunar eclipse`, detail: `Moon ${Math.round(e.moonAlt)}° up at mid-eclipse.` });
    }
    if (astro.solar) {
      const e = astro.solar;
      rows.push({
        kind: 'Solar eclipse',
        when: e.peak,
        soon: isSoon(e.peak),
        text: `${e.kind} solar eclipse from here`,
        detail: `${Math.round(e.obscuration * 100)}% of the Sun covered, Sun ${Math.round(e.sunAlt)}° up. Never look without eclipse glasses.`,
      });
    }
    if (astro.central && (!astro.solar || astro.solar.kind === 'Partial')) {
      const e = astro.central;
      rows.push({
        kind: 'Solar eclipse',
        when: e.peak,
        soon: false,
        text: `Next ${e.kind.toLowerCase()} eclipse anywhere`,
        detail: `Greatest eclipse at ${e.lat.toFixed(1)}, ${e.lon.toFixed(1)}, ${fmtDist(e.km)} from you.`,
      });
    }
  } else {
    rows.push({ kind: 'Meteor shower', when: null, soon: false, text: 'Calculating…' });
  }

  // Comets
  if (comet) {
    if (comet.tonight) {
      const s = comet.tonight;
      rows.push({
        kind: 'Comet',
        when: s.time,
        soon: true,
        text: `${s.comet.name}, predicted mag ${s.mag.toFixed(1)}`,
        detail: `${Math.round(s.alt)}° up in the ${compass(s.az)} around ${fmtTime(s.time)}.`,
      });
    }
    if (comet.next && (!comet.tonight || comet.next.comet.name !== comet.tonight.comet.name)) {
      const s = comet.next;
      rows.push({
        kind: 'Comet',
        when: s.time,
        soon: isSoon(s.time),
        text: `${s.comet.name}, predicted mag ${s.mag.toFixed(1)}`,
        detail: `${Math.round(s.alt)}° up in the ${compass(s.az)}. Binoculars needed below mag 6; comet brightness predictions are often off by a magnitude or more.`,
      });
    }
    if (!comet.tonight && !comet.next) {
      rows.push({ kind: 'Comet', when: null, soon: false, text: 'No comet predicted brighter than mag 7 from here in the next two years' });
    }
  } else {
    rows.push({ kind: 'Comet', when: null, soon: false, text: comets === 'error' ? 'Comet data unavailable right now.' : 'Calculating…' });
  }

  const soon = rows.filter((r) => r.soon);
  const pending = rows.some((r) => r.text === 'Calculating…');
  rows.sort((a, b) => (a.when ? a.when.getTime() : Infinity) - (b.when ? b.when.getTime() : Infinity));

  return (
    <>
      <div className="sky-card sky-tile">
        <h2>Interesting event?</h2>
        <p className={`sky-yes ${soon.length ? 'yes' : 'no'}`}>{soon.length ? 'Yes' : pending ? '…' : 'No'}</p>
        {soon.length ? (
          <ul className="sky-list">
            {soon.map((r, i) => (
              <li key={i}>
                <strong>{r.kind}:</strong> {r.text}
                {r.when && <> · {fmtTime(r.when)}</>}
              </li>
            ))}
          </ul>
        ) : (
          <p className="sky-tile-why">{pending ? 'Checking the next 12 hours…' : 'Nothing special in the next 12 hours.'}</p>
        )}
        <p className="sky-note">Covers ISS lunar transits within 100 miles, meteor showers, eclipses and bright comets.</p>
      </div>
      <div className="sky-card sky-upcoming">
        <h2>Coming up near you</h2>
        <div className="sky-scroll">
          <table className="sky-table">
            <thead>
              <tr>
                <th>Event</th>
                <th>When</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} className={r.soon ? 'active' : ''}>
                  <td>
                    <strong>{r.kind}</strong>
                    {r.soon && <span className="badge secondary">next 12 h</span>}
                  </td>
                  <td className="sky-when">{r.when ? fmtWhen(r.when) : '—'}</td>
                  <td>
                    {r.text}
                    {r.detail && <div className="sky-sub">{r.detail}</div>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="sky-note">
          Eclipses and positions from Astronomy Engine; ISS orbit from CelesTrak; comet orbits and brightness models from
          JPL's Small-Body Database. Times are local to this spot.
        </p>
      </div>
    </>
  );
}
