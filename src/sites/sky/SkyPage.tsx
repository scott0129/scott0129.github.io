import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Observer } from 'astronomy-engine';
import SiteNav from '../home/SiteNav';
import {
  BORTLE_LABEL,
  BORTLE_LM,
  bestLookDirection,
  compass,
  dateOfSolarLongitude,
  moonIllumination,
  moonPhaseName,
  nightWindow,
  sampleNight,
  showersForNight,
  solarLongitude,
} from './astro';
import { CloudChart, NightChart, SkyDome } from './charts';
import Glance from './Glance';
import { showerColor, timeFormatter } from './format';
import { DARK_SITES, cdsChartUrl, cdsImageUrl, distanceKm, type DarkSite } from './darkSites';
import { fetchClouds, fetchDrives, searchPlaces, type CloudForecast, type Drive, type Place } from './remote';
import { SHOWERS, gmnPlotUrl, isActive, zhrAt, type Shower } from './showers';
import './sky.css';

const STORE_KEY = 'sky:last';
const NEARBY = 8;

const useMiles = typeof navigator !== 'undefined' && /^en-(US|GB|LR|MM)/.test(navigator.language);
const fmtDist = (km: number) => (useMiles ? `${Math.round(km * 0.621371)} mi` : `${Math.round(km)} km`);
const fmtDuration = (min: number) => {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return h ? `${h} h ${m.toString().padStart(2, '0')} min` : `${m} min`;
};

function readStored(): { lat: number; lon: number; bortle?: number } | null {
  try {
    const v = JSON.parse(localStorage.getItem(STORE_KEY) ?? 'null');
    return v && Number.isFinite(v.lat) && Number.isFinite(v.lon) ? v : null;
  } catch {
    return null;
  }
}

/** Tonight's date: before 6 AM, "tonight" still means the night that began yesterday. */
function tonightIso(): string {
  const d = new Date(Date.now() - 6 * 3600_000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const isoOf = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const parseNum = (s: string | null) => (s == null || s.trim() === '' ? NaN : Number(s));

/** Hourly cloud forecast for the location, shared by the glance cards and the planner. */
function useClouds(lat: number, lon: number, enabled: boolean) {
  const [clouds, setClouds] = useState<CloudForecast | null>(null);
  const [cloudError, setCloudError] = useState(false);
  useEffect(() => {
    setClouds(null);
    setCloudError(false);
    if (!enabled) return;
    const ac = new AbortController();
    fetchClouds(lat, lon, ac.signal)
      .then(setClouds)
      .catch((e) => {
        if (!ac.signal.aborted) {
          console.warn(e);
          setCloudError(true);
        }
      });
    return () => ac.abort();
  }, [lat, lon, enabled]);
  return { clouds, cloudError };
}

export default function SkyPage() {
  useEffect(() => {
    document.title = 'Meteor Shower Helper · Scott.Kim';
  }, []);

  const [params, setParams] = useSearchParams();
  const stored = useMemo(readStored, []);
  const pLat = parseNum(params.get('lat'));
  const pLon = parseNum(params.get('lon'));
  const lat = Number.isFinite(pLat) ? pLat : stored?.lat ?? NaN;
  const lon = Number.isFinite(pLon) ? pLon : stored?.lon ?? NaN;
  const hasLoc = Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
  const date = params.get('date') ?? tonightIso();
  const bortle = Math.min(9, Math.max(1, Number(params.get('bortle')) || stored?.bortle || 4));

  const { clouds, cloudError } = useClouds(lat, lon, hasLoc);

  const update = (next: Record<string, string | number | null>) => {
    const p = new URLSearchParams(params);
    for (const [k, v] of Object.entries(next)) {
      if (v === null) p.delete(k);
      else p.set(k, String(v));
    }
    setParams(p, { replace: true });
  };

  useEffect(() => {
    if (!hasLoc) return;
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({ lat, lon, bortle }));
    } catch {
      /* private mode etc. */
    }
  }, [hasLoc, lat, lon, bortle]);

  return (
    <>
      <SiteNav />
      <div className="row margin-top-large">
      <div className="paper container border-dashed border-thick sky-page">
        <header className="sky-head">
          <h1 className="margin-none">Meteor Shower Helper</h1>
          <p>
            How good the sky is right now, where the nearest dark sky is, and what's coming up: meteor showers,
            eclipses, comets and ISS transits of the Moon. Below that, a planner for any night.
          </p>
        </header>
        {hasLoc && (
          <>
            <p className="sky-here">
              For {lat.toFixed(3)}, {lon.toFixed(3)} right now ·{' '}
              <a href="#sky-location">change location</a>
            </p>
            <Glance
              key={`g${lat},${lon}`}
              lat={lat}
              lon={lon}
              bortle={bortle}
              clouds={clouds}
              onPlan={(a, b) => update({ lat: a.toFixed(4), lon: b.toFixed(4) })}
            />
            <h2 className="sky-section">Plan a night</h2>
          </>
        )}
        <LocationForm
          lat={hasLoc ? lat : undefined}
          lon={hasLoc ? lon : undefined}
          date={date}
          bortle={bortle}
          onChange={update}
        />
        {hasLoc ? (
          <Results
            key={`${lat},${lon}`}
            lat={lat}
            lon={lon}
            date={date}
            bortle={bortle}
            clouds={clouds}
            cloudError={cloudError}
            onChange={update}
          />
        ) : (
          <div className="sky-card sky-empty">
            Enter a latitude and longitude, search for a place, or use your current location to get started.
          </div>
        )}
        <Credits />
      </div>
      </div>
    </>
  );
}

// ------------------------------------------------------------------ the form

interface FormProps {
  lat?: number;
  lon?: number;
  date: string;
  bortle: number;
  onChange: (next: Record<string, string | number | null>) => void;
}

function LocationForm({ lat, lon, date, bortle, onChange }: FormProps) {
  const [latText, setLatText] = useState(lat?.toFixed(4) ?? '');
  const [lonText, setLonText] = useState(lon?.toFixed(4) ?? '');
  const [query, setQuery] = useState('');
  const [places, setPlaces] = useState<Place[] | null>(null);
  const [status, setStatus] = useState('');

  useEffect(() => {
    setLatText(lat?.toFixed(4) ?? '');
    setLonText(lon?.toFixed(4) ?? '');
  }, [lat, lon]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const a = parseNum(latText);
    const b = parseNum(lonText);
    if (!Number.isFinite(a) || !Number.isFinite(b) || Math.abs(a) > 90 || Math.abs(b) > 180) {
      setStatus('Latitude must be between -90 and 90, longitude between -180 and 180.');
      return;
    }
    setStatus('');
    onChange({ lat: a.toFixed(4), lon: b.toFixed(4) });
  };

  const locate = () => {
    if (!navigator.geolocation) {
      setStatus("This browser can't share its location.");
      return;
    }
    setStatus('Finding you…');
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setStatus('');
        onChange({ lat: p.coords.latitude.toFixed(4), lon: p.coords.longitude.toFixed(4) });
      },
      (err) => setStatus(`Couldn't get your location (${err.message}).`),
      { timeout: 15000 },
    );
  };

  const search = async (e: FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setStatus('Searching…');
    try {
      const found = await searchPlaces(query.trim(), new AbortController().signal);
      setPlaces(found);
      setStatus(found.length ? '' : 'No places found.');
    } catch {
      setStatus('Place search is unavailable right now; enter coordinates instead.');
    }
  };

  return (
    <section className="sky-card sky-form" id="sky-location">
      <form onSubmit={submit} className="sky-row">
        <label>
          Latitude
          <input inputMode="decimal" value={latText} onChange={(e) => setLatText(e.target.value)} placeholder="37.7749" />
        </label>
        <label>
          Longitude
          <input inputMode="decimal" value={lonText} onChange={(e) => setLonText(e.target.value)} placeholder="-122.4194" />
        </label>
        <button type="submit" className="paper-btn btn-small">
          Go
        </button>
        <button type="button" className="paper-btn btn-small" onClick={locate}>
          Use my location
        </button>
      </form>
      <form onSubmit={search} className="sky-row">
        <label className="grow">
          Or search for a place
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Town, park or landmark" />
        </label>
        <button type="submit" className="paper-btn btn-small">
          Search
        </button>
      </form>
      {places && places.length > 0 && (
        <ul className="sky-places">
          {places.map((p) => (
            <li key={`${p.lat},${p.lon}`}>
              <button
                type="button"
                onClick={() => {
                  setPlaces(null);
                  setQuery(`${p.name}${p.detail ? `, ${p.detail}` : ''}`);
                  onChange({ lat: p.lat.toFixed(4), lon: p.lon.toFixed(4) });
                }}
              >
                {p.name}
                {p.detail && <span> · {p.detail}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="sky-row">
        <label>
          Night of
          <input type="date" value={date} onChange={(e) => e.target.value && onChange({ date: e.target.value })} />
        </label>
        {date !== tonightIso() && (
          <button type="button" className="paper-btn btn-small" onClick={() => onChange({ date: null })}>
            Back to tonight
          </button>
        )}
        <label className="grow">
          How dark is the sky where you'll watch?
          <select value={bortle} onChange={(e) => onChange({ bortle: e.target.value })}>
            {BORTLE_LABEL.slice(1).map((l, i) => (
              <option key={l} value={i + 1}>
                Bortle {l}
              </option>
            ))}
          </select>
        </label>
      </div>
      {status && <p className="sky-status">{status}</p>}
    </section>
  );
}

// --------------------------------------------------------------- the results

interface ResultsProps {
  lat: number;
  lon: number;
  date: string;
  bortle: number;
  clouds: CloudForecast | null;
  cloudError: boolean;
  onChange: (next: Record<string, string | number | null>) => void;
}

function Results({ lat, lon, date, bortle, clouds, cloudError, onChange }: ResultsProps) {
  const obs = useMemo(() => new Observer(lat, lon, 0), [lat, lon]);
  const night = useMemo(() => nightWindow(obs, date), [obs, date]);
  const showers = useMemo(() => showersForNight(night), [night]);
  const samples = useMemo(() => sampleNight(obs, night, BORTLE_LM[bortle], showers), [obs, night, bortle, showers]);

  const tz = clouds?.timezone;
  const fmt = timeFormatter(tz);

  // Default the selected moment to the night's best time to watch.
  const bestIdx = useMemo(() => {
    let bi = -1;
    samples.forEach((s, i) => {
      if (s.totalRate > 0 && (bi < 0 || s.totalRate > samples[bi].totalRate)) bi = i;
    });
    if (bi >= 0) return bi;
    const darkIdx = samples.findIndex((s) => s.sunAlt < -18);
    return darkIdx >= 0 ? darkIdx : Math.floor(samples.length / 2);
  }, [samples]);
  const [selected, setSelected] = useState(bestIdx);
  useEffect(() => setSelected(bestIdx), [bestIdx]);
  const sample = samples[Math.min(selected, samples.length - 1)];
  const look = sample ? bestLookDirection(sample) : null;
  const best = samples[bestIdx];

  const midNight = new Date((night.start.getTime() + night.end.getTime()) / 2);
  const illum = moonIllumination(midNight);
  const nightLabel = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).format(
    new Date(`${date}T12:00:00`),
  );

  return (
    <>
      <section className="sky-card">
        <h2>Night of {nightLabel}</h2>
        <div className="sky-facts">
          <Fact label="Sunset" value={night.sunset ? fmt(night.sunset) : '—'} />
          <Fact label="Dark from" value={night.duskAstro ? fmt(night.duskAstro) : 'No full darkness'} />
          <Fact label="Dark until" value={night.dawnAstro ? fmt(night.dawnAstro) : '—'} />
          <Fact label="Moon" value={`${moonPhaseName(midNight)}, ${Math.round(illum * 100)}% lit`} />
          <Fact
            label="Best time"
            value={best && best.totalRate > 0 ? `${fmt(best.t)} · ~${best.totalRate.toFixed(0)}/hr` : 'No major shower'}
          />
        </div>
        <p className="sky-note">
          Times are {tz ? `local to that spot (${tz})` : 'in your browser’s time zone'}. Rates assume a{' '}
          {BORTLE_LABEL[bortle].split(' · ')[1].toLowerCase()} (Bortle {bortle}) with a clear view of the whole sky; a
          bright Moon and twilight are taken into account.
        </p>
        {showers.length === 0 && (
          <p>No significant meteor shower is active this night. You'll still catch around 5-10 random (sporadic) meteors an hour from a dark site after midnight. The next peaks are listed below.</p>
        )}
      </section>

      {sample && (
        <section className="sky-card">
          <h2>Where to look</h2>
          <div className="sky-dome-wrap">
            <SkyDome lat={lat} lon={lon} sample={sample} look={look} />
            <div className="sky-dome-side">
              <p className="sky-big">{fmt(sample.t)}</p>
              <input
                type="range"
                min={0}
                max={samples.length - 1}
                value={selected}
                onChange={(e) => setSelected(Number(e.target.value))}
                aria-label="Time of night"
              />
              {look ? (
                <p>
                  Face <strong>{compass(look.az)}</strong> and look about <strong>{look.alt}°</strong> up (a bit over
                  halfway from the horizon to straight overhead). Meteors are most often seen 30-50° away from their
                  radiant, so that's where the dashed circle sits{sample.moon.alt > 0 && illum > 0.3 ? ', steering clear of the Moon' : ''}.
                </p>
              ) : (
                <p>It's still too light at this time. Drag the slider into the shaded night hours.</p>
              )}
              <ul className="sky-list">
                {sample.showers.map((s) => (
                  <li key={s.shower.code}>
                    <i style={{ background: showerColor(s.shower.code) }} />
                    <strong>{s.shower.name}</strong>:{' '}
                    {s.radiant.alt > 0
                      ? `radiant ${Math.round(s.radiant.alt)}° up in the ${compass(s.radiant.az)}, ~${s.rate.toFixed(1)} meteors/hr`
                      : 'radiant below the horizon'}
                  </li>
                ))}
              </ul>
              <p className="sky-note">The map is the whole sky as you'd see it lying on your back with your head to the north, so east is on the left. Rings are 30° and 60° up.</p>
            </div>
          </div>
        </section>
      )}

      {showers.length > 0 && (
        <section className="sky-card">
          <h2>How high the radiants get</h2>
          <p className="sky-note">
            The higher a shower's radiant, the more of its meteors you'll see. The grey dashed line is the Moon. Shading
            marks twilight and full darkness. Tap or hover to move the sky map.
          </p>
          <NightChart samples={samples} night={night} tz={tz} mode="altitude" selected={selected} onSelect={setSelected} />
          <h2>Meteors you might see per hour</h2>
          <p className="sky-note">
            Modelled from each shower's activity profile, radiant height, moonlight and your sky darkness. Real counts
            vary a lot, so treat this as a guide to which hours are best.
          </p>
          <NightChart samples={samples} night={night} tz={tz} mode="rate" selected={selected} onSelect={setSelected} />
        </section>
      )}

      <section className="sky-card">
        <h2>Clouds</h2>
        {clouds ? (
          <>
            <p className="sky-note">
              Hourly cloud cover for the next three days at this spot (Open-Meteo). Shaded columns are night; dark bars
              are night-time hours. Hover a bar for low, mid and high cloud.
            </p>
            <CloudChart forecast={clouds} lat={lat} lon={lon} />
          </>
        ) : (
          <p className="sky-note">{cloudError ? 'The cloud forecast is unavailable right now.' : 'Loading the cloud forecast…'}</p>
        )}
        <ClearSkyChart lat={lat} lon={lon} />
      </section>

      <ShowerTable date={date} activeCodes={showers.map((s) => s.code)} onPickDate={(d) => onChange({ date: d })} />

      <GmnFlux date={date} night={midNight} />

      <DarkSites lat={lat} lon={lon} onPlan={(s) => onChange({ lat: s.lat.toFixed(4), lon: s.lon.toFixed(4), bortle: s.bortle })} />
    </>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="sky-fact">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

// ------------------------------------------------------- Clear Dark Sky chart

function ClearSkyChart({ lat, lon }: { lat: number; lon: number }) {
  const nearest = useMemo(() => {
    const withCharts = DARK_SITES.filter((s) => s.cds).map((s) => ({ s, km: distanceKm(lat, lon, s.lat, s.lon) }));
    withCharts.sort((a, b) => a.km - b.km);
    return withCharts[0] && withCharts[0].km < 400 ? withCharts[0] : null;
  }, [lat, lon]);
  const [broken, setBroken] = useState(false);

  return (
    <div className="sky-cds">
      <h3>Clear Sky Chart</h3>
      {nearest && !broken ? (
        <>
          <p className="sky-note">
            Astronomer's forecast (cloud, transparency and seeing) from{' '}
            <a href="https://www.cleardarksky.com/">Clear Dark Sky</a> for the nearest dark site with a chart,{' '}
            <strong>{nearest.s.name}</strong> ({fmtDist(nearest.km)} away). Click it for the legend. For a chart closer
            to you, search the <a href="https://www.cleardarksky.com/csk/">full list of 6,000+ charts</a>.
          </p>
          <div className="sky-scroll">
            <a href={cdsChartUrl(nearest.s.cds!)}>
              <img src={cdsImageUrl(nearest.s.cds!)} alt={`Clear Sky Chart for ${nearest.s.name}`} onError={() => setBroken(true)} />
            </a>
          </div>
        </>
      ) : (
        <p className="sky-note">
          {broken
            ? "Clear Dark Sky's chart didn't load. "
            : "Clear Dark Sky's detailed astronomy forecasts cover North America; none of the dark sites listed here is close by. "}
          You can look for a chart near you in their <a href="https://www.cleardarksky.com/csk/">chart directory</a>.
        </p>
      )}
    </div>
  );
}

// ------------------------------------------------------------ shower calendar

interface PeakRow {
  shower: Shower;
  peak: Date;
  moon: number;
}

function ShowerTable({ date, activeCodes, onPickDate }: { date: string; activeCodes: string[]; onPickDate: (d: string) => void }) {
  const rows = useMemo<PeakRow[]>(() => {
    const start = new Date(`${date}T12:00:00`);
    const from = new Date(start.getTime() - 20 * 86400_000);
    return SHOWERS.filter((s) => s.zhr >= 5)
      .map((shower) => {
        const peak = dateOfSolarLongitude(shower.solMax, from) ?? start;
        return { shower, peak, moon: moonIllumination(peak) };
      })
      .sort((a, b) => a.peak.getTime() - b.peak.getTime());
  }, [date]);
  const dayFmt = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

  return (
    <section className="sky-card">
      <h2>Shower calendar</h2>
      <p className="sky-note">
        The year's main showers from this night on. Pick a date to plan that night. ZHR is the rate under a perfect
        sky with the radiant overhead; you'll see fewer.
      </p>
      <div className="sky-scroll">
        <table className="sky-table">
          <thead>
            <tr>
              <th>Shower</th>
              <th>Peak</th>
              <th>ZHR</th>
              <th>Moon at peak</th>
              <th>Notes</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map(({ shower, peak, moon }) => (
              <tr key={shower.code} className={activeCodes.includes(shower.code) ? 'active' : ''}>
                <td>
                  <i style={{ background: showerColor(shower.code) }} />
                  {shower.name}
                  {activeCodes.includes(shower.code) && <span className="badge secondary">active</span>}
                </td>
                <td>{dayFmt.format(peak)}</td>
                <td>{shower.zhr}</td>
                <td>{moon < 0.25 ? `${Math.round(moon * 100)}% (good)` : moon > 0.75 ? `${Math.round(moon * 100)}% (bright)` : `${Math.round(moon * 100)}%`}</td>
                <td className="sky-notes">{shower.note}</td>
                <td>
                  <button type="button" className="paper-btn btn-small" onClick={() => onPickDate(isoOf(new Date(peak.getTime() - 12 * 3600_000)))}>
                    Plan
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

// -------------------------------------------------------------------- GMN flux

function GmnFlux({ date, night }: { date: string; night: Date }) {
  const year = Number(date.slice(0, 4));
  const sol = solarLongitude(night);
  const active = SHOWERS.filter((s) => isActive(s, sol) && zhrAt(s, sol) > 0).slice(0, 4);
  const thisYear = new Date().getFullYear();

  return (
    <section className="sky-card">
      <h2>Measured activity (Global Meteor Network)</h2>
      <p className="sky-note">
        The <a href="https://globalmeteornetwork.org/flux/">GMN</a> counts meteors with hundreds of cameras worldwide and
        updates these plots daily. Flux is on the left axis and the equivalent ZHR on the right, against solar longitude
        (about one degree per day).
      </p>
      <figure className="sky-fig">
        <a href="https://globalmeteornetwork.org/flux/">
          <img src="https://globalmeteornetwork.org/flux/plots/yearly_zhr_overview.png" alt="GMN yearly ZHR overview" loading="lazy" />
        </a>
        <figcaption>The whole year at a glance</figcaption>
      </figure>
      {active.length > 0 ? (
        <div className="sky-figs">
          {active.flatMap((s) => [
            year <= thisYear && <GmnPlot key={`${s.code}-y`} shower={s} year={year} />,
            <GmnPlot key={`${s.code}-a`} shower={s} year="all" />,
          ])}
        </div>
      ) : (
        <p className="sky-note">No shower GMN tracks is active this night.</p>
      )}
    </section>
  );
}

function GmnPlot({ shower, year }: { shower: Shower; year: number | 'all' }) {
  const [hidden, setHidden] = useState(false);
  if (hidden) return null;
  const url = gmnPlotUrl(shower, year);
  return (
    <figure className="sky-fig">
      <a href={url.replace('.png', '_full.png')}>
        <img src={url} alt={`GMN flux for the ${shower.name}, ${year === 'all' ? 'all years' : year}`} loading="lazy" onError={() => setHidden(true)} />
      </a>
      <figcaption>
        {shower.name}, {year === 'all' ? 'all years combined' : year}
      </figcaption>
    </figure>
  );
}

// ------------------------------------------------------------------ dark sites

function DarkSites({ lat, lon, onPlan }: { lat: number; lon: number; onPlan: (s: DarkSite) => void }) {
  const nearby = useMemo(
    () =>
      DARK_SITES.map((s) => ({ s, km: distanceKm(lat, lon, s.lat, s.lon) }))
        .sort((a, b) => a.km - b.km)
        .slice(0, NEARBY),
    [lat, lon],
  );
  const [drives, setDrives] = useState<(Drive | null)[] | null>(null);
  const [driveError, setDriveError] = useState(false);

  useEffect(() => {
    const ac = new AbortController();
    setDrives(null);
    setDriveError(false);
    const reachable = nearby.filter((n) => n.km < 3000);
    if (!reachable.length) return;
    fetchDrives({ lat, lon }, reachable.map((n) => n.s), ac.signal)
      .then((d) => setDrives(nearby.map((n) => (n.km < 3000 ? d[reachable.indexOf(n)] : null))))
      .catch((e) => {
        if (!ac.signal.aborted) {
          console.warn(e);
          setDriveError(true);
        }
      });
    return () => ac.abort();
  }, [lat, lon, nearby]);

  return (
    <section className="sky-card">
      <h2>Dark sites nearby</h2>
      <p className="sky-note">
        The closest well-known dark-sky parks and observing sites from a hand-picked list. Drive times are from{' '}
        <a href="https://project-osrm.org/">OSRM</a>
        {driveError ? ' (unavailable right now, so these are rough estimates from straight-line distance)' : ''}. For
        spots closer to home, check a <a href={`https://www.lightpollutionmap.info/#zoom=8&lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}`}>light pollution map</a>.
      </p>
      <div className="sky-scroll">
        <table className="sky-table">
          <thead>
            <tr>
              <th>Site</th>
              <th>Bortle</th>
              <th>Distance</th>
              <th>Drive</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {nearby.map(({ s, km }, i) => {
              const d = drives?.[i];
              const est = !drives && driveError && km < 1500 ? { km: km * 1.3, minutes: ((km * 1.3) / 80) * 60 } : null;
              return (
                <tr key={s.name}>
                  <td>
                    <strong>{s.name}</strong>
                    <div className="sky-sub">{s.region}</div>
                  </td>
                  <td>~{s.bortle}</td>
                  <td>{fmtDist(km)}</td>
                  <td>
                    {d ? `${fmtDuration(d.minutes)} · ${fmtDist(d.km)}` : est ? `≈ ${fmtDuration(est.minutes)}` : drives || driveError ? '—' : '…'}
                  </td>
                  <td className="sky-actions">
                    <a href={`https://www.google.com/maps/dir/?api=1&origin=${lat},${lon}&destination=${s.lat},${s.lon}`}>Directions</a>
                    {s.cds && <a href={cdsChartUrl(s.cds)}>Clear Sky Chart</a>}
                    <button type="button" className="paper-btn btn-small" onClick={() => onPlan(s)}>
                      Plan here
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

// --------------------------------------------------------------------- credits

function Credits() {
  return (
    <footer className="sky-credits">
      <p>
        Meteor flux plots: <a href="https://globalmeteornetwork.org/">Global Meteor Network</a>, CC BY 4.0 (Vida et al.
        2021, MNRAS 506; Vida et al. 2022, MNRAS 515). Clear Sky Charts: <a href="https://www.cleardarksky.com/">cleardarksky.com</a>,
        shown with links to each chart's page as their terms ask. Cloud forecast and place search:{' '}
        <a href="https://open-meteo.com/">Open-Meteo</a>. Driving times: <a href="https://project-osrm.org/">OSRM</a> /
        OpenStreetMap contributors. Shower parameters: GMN and the{' '}
        <a href="https://www.imo.net/resources/calendar/">IMO Meteor Shower Calendar</a>. Sun, Moon and planet positions:{' '}
        <a href="https://github.com/cosinekitty/astronomy">Astronomy Engine</a>.
      </p>
    </footer>
  );
}
