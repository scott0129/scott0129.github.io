import { useMemo, useRef } from 'react';
import { Body, Observer } from 'astronomy-engine';
import {
  BRIGHT_STARS,
  PLANETS,
  bodyAltAz,
  compass,
  raDecToAltAz,
  type AltAz,
  type NightWindow,
  type Sample,
} from './astro';
import type { CloudForecast } from './remote';
import { hourFormatter, showerColor, timeFormatter } from './format';

const INK = '#073642';
const INK_SOFT = '#586e75';
const GRID = '#e4dcc4';
const NIGHT = '#e9e2cc';
const TWILIGHT = '#f3ecd8';
const MOON = '#93a1a1';

/** Whole hours between two dates, for axis ticks. */
function hourTicks(start: Date, end: Date, every: number): Date[] {
  const ticks: Date[] = [];
  const first = Math.ceil(start.getTime() / 3600_000) * 3600_000;
  for (let t = first; t <= end.getTime(); t += 3600_000) {
    if (Math.round(t / 3600_000) % every === 0) ticks.push(new Date(t));
  }
  return ticks;
}

// ---------------------------------------------------------------- night chart

interface NightChartProps {
  samples: Sample[];
  night: NightWindow;
  tz?: string;
  mode: 'altitude' | 'rate';
  selected: number;
  onSelect: (i: number) => void;
}

const W = 720;
const H = 260;
const M = { top: 14, right: 16, bottom: 30, left: 44 };

/** Radiant altitudes or expected meteor rates across one night. */
export function NightChart({ samples, night, tz, mode, selected, onSelect }: NightChartProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const t0 = night.start.getTime();
  const t1 = night.end.getTime();
  const x = (d: Date) => M.left + ((d.getTime() - t0) / (t1 - t0)) * (W - M.left - M.right);
  const fmt = timeFormatter(tz);
  const hourFmt = hourFormatter(tz);

  const showers = samples[0]?.showers.map((s) => s.shower) ?? [];
  const yMax =
    mode === 'altitude'
      ? 90
      : Math.max(5, Math.ceil(Math.max(...samples.map((s) => s.totalRate)) / 5) * 5);
  const y = (v: number) => M.top + (1 - Math.max(0, Math.min(v, yMax)) / yMax) * (H - M.top - M.bottom);
  const yTicks = mode === 'altitude' ? [0, 30, 60, 90] : niceTicks(yMax);

  const path = (get: (s: Sample) => number) =>
    samples.map((s, i) => `${i ? 'L' : 'M'}${x(s.t).toFixed(1)},${y(get(s)).toFixed(1)}`).join('');

  // Shade twilight and full night from the Sun's altitude.
  const bands = useMemo(() => {
    const out: { a: Date; b: Date; fill: string }[] = [];
    for (let i = 0; i < samples.length - 1; i++) {
      const alt = samples[i].sunAlt;
      const fill = alt < -18 ? NIGHT : alt < -0.833 ? TWILIGHT : null;
      if (fill) out.push({ a: samples[i].t, b: samples[i + 1].t, fill });
    }
    return out;
  }, [samples]);

  const pick = (clientX: number) => {
    const svg = svgRef.current;
    if (!svg || !samples.length) return;
    const rect = svg.getBoundingClientRect();
    const px = ((clientX - rect.left) / rect.width) * W;
    const frac = (px - M.left) / (W - M.left - M.right);
    onSelect(Math.max(0, Math.min(samples.length - 1, Math.round(frac * (samples.length - 1)))));
  };

  const sel = samples[selected];
  const label = mode === 'altitude' ? 'Altitude above horizon' : 'Meteors you might see per hour';

  // Direct labels at each line's highest point, nudged apart vertically.
  const labels = useMemo(() => {
    const items = showers.map((sh, k) => {
      let bi = 0;
      samples.forEach((s, i) => {
        const v = mode === 'altitude' ? s.showers[k].radiant.alt : s.showers[k].rate;
        const bv = mode === 'altitude' ? samples[bi].showers[k].radiant.alt : samples[bi].showers[k].rate;
        if (v > bv) bi = i;
      });
      const v = mode === 'altitude' ? samples[bi].showers[k].radiant.alt : samples[bi].showers[k].rate;
      return { code: sh.code, x: x(samples[bi].t), y: y(v) - 6, show: v > 0 };
    });
    items.sort((a, b) => a.y - b.y);
    for (let i = 1; i < items.length; i++) {
      if (Math.abs(items[i].x - items[i - 1].x) < 50 && items[i].y - items[i - 1].y < 13) items[i].y = items[i - 1].y + 13;
    }
    return items;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [samples, mode]);

  return (
    <div className="sky-chart">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={label}
        onPointerMove={(e) => pick(e.clientX)}
        onPointerDown={(e) => pick(e.clientX)}
        style={{ touchAction: 'pan-y' }}
      >
        {bands.map((b, i) => (
          <rect key={i} x={x(b.a)} y={M.top} width={x(b.b) - x(b.a) + 0.5} height={H - M.top - M.bottom} fill={b.fill} />
        ))}
        {yTicks.map((v) => (
          <g key={v}>
            <line x1={M.left} x2={W - M.right} y1={y(v)} y2={y(v)} stroke={GRID} />
            <text x={M.left - 6} y={y(v) + 4} textAnchor="end" className="sky-axis">
              {mode === 'altitude' ? `${v}°` : v}
            </text>
          </g>
        ))}
        {hourTicks(night.start, night.end, 2).map((t) => (
          <text key={t.getTime()} x={x(t)} y={H - 10} textAnchor="middle" className="sky-axis">
            {hourFmt(t)}
          </text>
        ))}
        {mode === 'altitude' && (
          <path d={path((s) => s.moon.alt)} fill="none" stroke={MOON} strokeWidth={2} strokeDasharray="5 4" />
        )}
        {showers.map((sh, k) => (
          <path
            key={sh.code}
            d={path((s) => (mode === 'altitude' ? s.showers[k].radiant.alt : s.showers[k].rate))}
            fill="none"
            stroke={showerColor(sh.code)}
            strokeWidth={2}
            strokeLinejoin="round"
          />
        ))}
        {mode === 'rate' && showers.length > 1 && (
          <path d={path((s) => s.totalRate)} fill="none" stroke={INK} strokeWidth={2} strokeDasharray="2 3" />
        )}
        {labels.map(
          (l) =>
            l.show && (
              <text key={l.code} x={l.x} y={Math.max(M.top + 10, l.y)} textAnchor="middle" className="sky-label">
                {l.code}
              </text>
            ),
        )}
        {sel && (
          <g pointerEvents="none">
            <line x1={x(sel.t)} x2={x(sel.t)} y1={M.top} y2={H - M.bottom} stroke={INK_SOFT} strokeWidth={1} />
            {showers.map((sh, k) => {
              const v = mode === 'altitude' ? sel.showers[k].radiant.alt : sel.showers[k].rate;
              return v > 0 ? (
                <circle key={sh.code} cx={x(sel.t)} cy={y(v)} r={4.5} fill={showerColor(sh.code)} stroke="#fdf6e3" strokeWidth={2} />
              ) : null;
            })}
          </g>
        )}
        <line x1={M.left} x2={W - M.right} y1={y(0)} y2={y(0)} stroke={INK_SOFT} />
      </svg>
      {sel && (
        <div className="sky-readout">
          <strong>{fmt(sel.t)}</strong>
          {showers.map((sh, k) => (
            <span key={sh.code}>
              <i style={{ background: showerColor(sh.code) }} />
              {sh.name}:{' '}
              {mode === 'altitude'
                ? `${Math.round(sel.showers[k].radiant.alt)}° up, ${compass(sel.showers[k].radiant.az)}`
                : `${sel.showers[k].rate.toFixed(1)}/hr`}
            </span>
          ))}
          {mode === 'altitude' ? (
            <span>
              <i className="dash" style={{ borderColor: MOON }} />
              Moon: {sel.moon.alt > 0 ? `${Math.round(sel.moon.alt)}° up` : 'below horizon'}
            </span>
          ) : (
            showers.length > 1 && (
              <span>
                <i className="dash" style={{ borderColor: INK }} />
                All showers: {sel.totalRate.toFixed(1)}/hr
              </span>
            )
          )}
        </div>
      )}
    </div>
  );
}

function niceTicks(max: number): number[] {
  const step = max <= 10 ? 2 : max <= 25 ? 5 : max <= 60 ? 10 : max <= 150 ? 25 : 50;
  const out: number[] = [];
  for (let v = 0; v <= max; v += step) out.push(v);
  return out;
}

// ------------------------------------------------------------------- sky dome

interface SkyDomeProps {
  lat: number;
  lon: number;
  sample: Sample;
  look: AltAz | null;
}

const R = 150;
const C = 170;

/**
 * The whole sky as seen lying on your back with your head to the north:
 * zenith in the middle, horizon round the edge, east on the left.
 */
export function SkyDome({ lat, lon, sample, look }: SkyDomeProps) {
  const obs = useMemo(() => new Observer(lat, lon, 0), [lat, lon]);
  const pos = (p: AltAz) => {
    const r = ((90 - p.alt) / 90) * R;
    const a = (p.az * Math.PI) / 180;
    return { x: C - r * Math.sin(a), y: C - r * Math.cos(a) };
  };

  const stars = BRIGHT_STARS.map((s) => ({ ...s, p: raDecToAltAz(obs, sample.t, s.ra, s.dec) })).filter((s) => s.p.alt > 0);
  const planets = PLANETS.map((b) => ({ name: b as string, p: bodyAltAz(obs, sample.t, b) })).filter((s) => s.p.alt > 0);
  const night = sample.sunAlt < -12;

  return (
    <svg viewBox="0 0 340 340" className="sky-dome" role="img" aria-label="Map of the sky overhead">
      <circle cx={C} cy={C} r={R} fill={night ? '#073642' : '#586e75'} />
      {[30, 60].map((alt) => (
        <circle key={alt} cx={C} cy={C} r={((90 - alt) / 90) * R} fill="none" stroke="#2c4f5a" strokeDasharray="3 4" />
      ))}
      <line x1={C - R} x2={C + R} y1={C} y2={C} stroke="#2c4f5a" />
      <line x1={C} x2={C} y1={C - R} y2={C + R} stroke="#2c4f5a" />
      {look && (
        <g>
          <circle {...dot(pos(look))} r={(40 / 90) * R} fill="rgba(253,246,227,0.13)" stroke="#fdf6e3" strokeDasharray="6 4" strokeWidth={1.5} />
          <text {...at(pos(look), 0, 4)} textAnchor="middle" className="sky-dome-look">
            look here
          </text>
        </g>
      )}
      {stars.map((s) => {
        const q = pos(s.p);
        return (
          <g key={s.name}>
            <circle cx={q.x} cy={q.y} r={Math.max(1.2, 3 - s.mag)} fill="#eee8d5" />
            {s.mag < 0.9 && (
              <text {...side(q, 5, -4)} className="sky-dome-star">
                {s.name}
              </text>
            )}
          </g>
        );
      })}
      {planets.map((s) => {
        const q = pos(s.p);
        return (
          <g key={s.name}>
            <circle cx={q.x} cy={q.y} r={3.2} fill="#b58900" />
            <text {...side(q, 5, 11)} className="sky-dome-star" fill="#e0c87a">
              {s.name}
            </text>
          </g>
        );
      })}
      {sample.moon.alt > 0 && (
        <g>
          <circle {...dot(pos(sample.moon))} r={8} fill="#fdf6e3" opacity={0.25 + 0.75 * sample.moonIllum} />
          <text {...side(pos(sample.moon), 11, 4)} className="sky-dome-label">
            Moon {Math.round(sample.moonIllum * 100)}%
          </text>
        </g>
      )}
      {sample.showers.map(
        (s) =>
          s.radiant.alt > 0 && (
            <g key={s.shower.code}>
              <circle {...dot(pos(s.radiant))} r={6} fill={showerColor(s.shower.code)} stroke="#fdf6e3" strokeWidth={2} />
              <text {...side(pos(s.radiant), 9, -7)} className="sky-dome-label">
                {s.shower.code} radiant
              </text>
            </g>
          ),
      )}
      <circle cx={C} cy={C} r={R} fill="none" stroke={INK} strokeWidth={2} />
      {[
        ['N', 0],
        ['E', 90],
        ['S', 180],
        ['W', 270],
      ].map(([l, az]) => {
        const a = ((az as number) * Math.PI) / 180;
        return (
          <text key={l} x={C - (R + 12) * Math.sin(a)} y={C - (R + 12) * Math.cos(a) + 5} textAnchor="middle" className="sky-dome-compass">
            {l}
          </text>
        );
      })}
    </svg>
  );
}

const dot = (p: { x: number; y: number }) => ({ cx: p.x, cy: p.y });
const at = (p: { x: number; y: number }, dx = 0, dy = 0) => ({ x: p.x + dx, y: p.y + dy });
/** Label beside a point, flipped to the left near the dome's west edge so it isn't clipped. */
const side = (p: { x: number; y: number }, dx: number, dy: number) =>
  p.x > C + 60 ? { x: p.x - dx, y: p.y + dy, textAnchor: 'end' as const } : { x: p.x + dx, y: p.y + dy };

// --------------------------------------------------------------- cloud chart

interface CloudChartProps {
  forecast: CloudForecast;
  lat: number;
  lon: number;
}

/** Hourly total cloud cover for the next three days, night hours shaded. */
export function CloudChart({ forecast, lat, lon }: CloudChartProps) {
  const obs = useMemo(() => new Observer(lat, lon, 0), [lat, lon]);
  const n = forecast.times.length;
  const ch = 200;
  const m = { top: 10, right: 10, bottom: 30, left: 44 };
  const bw = (W - m.left - m.right) / n;
  const y = (v: number) => m.top + (1 - v / 100) * (ch - m.top - m.bottom);
  const dark = useMemo(() => forecast.times.map((t) => bodyAltAz(obs, t, Body.Sun).alt < -12), [forecast, obs]);
  const dayFmt = new Intl.DateTimeFormat(undefined, { weekday: 'short', timeZone: forecast.timezone });
  const hourFmt = hourFormatter(forecast.timezone);
  const fmt = timeFormatter(forecast.timezone, true);
  const hourOf = (t: Date) => Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: forecast.timezone }).format(t));

  return (
    <div className="sky-chart">
      <svg viewBox={`0 0 ${W} ${ch}`} role="img" aria-label="Cloud cover forecast">
        {forecast.times.map((_t, i) => (dark[i] ? <rect key={i} x={m.left + i * bw} y={m.top} width={bw + 0.5} height={ch - m.top - m.bottom} fill={NIGHT} /> : null))}
        {[0, 50, 100].map((v) => (
          <g key={v}>
            <line x1={m.left} x2={W - m.right} y1={y(v)} y2={y(v)} stroke={GRID} />
            <text x={m.left - 6} y={y(v) + 4} textAnchor="end" className="sky-axis">
              {v}%
            </text>
          </g>
        ))}
        {forecast.times.map((t, i) => {
          const v = forecast.total[i] ?? 0;
          const h = Math.max(0, y(0) - y(v));
          return (
            <g key={i} className="sky-bar">
              <rect x={m.left + i * bw + 1} y={y(0) - h} width={Math.max(1, bw - 2)} height={h} rx={Math.min(2, bw / 4)} fill={dark[i] ? '#268bd2' : '#9ec5e0'} />
              <rect x={m.left + i * bw} y={m.top} width={bw} height={ch - m.top - m.bottom} fill="transparent">
                <title>
                  {`${fmt(t)}: ${v}% cloud (low ${forecast.low[i]}%, mid ${forecast.mid[i]}%, high ${forecast.high[i]}%)`}
                </title>
              </rect>
            </g>
          );
        })}
        {forecast.times.map((t, i) => {
          const h = hourOf(t);
          if (h === 0) {
            return (
              <g key={i}>
                <line x1={m.left + i * bw} x2={m.left + i * bw} y1={m.top} y2={ch - m.bottom + 4} stroke={INK_SOFT} strokeWidth={0.75} />
                <text x={m.left + i * bw + 3} y={ch - 8} className="sky-axis">
                  {dayFmt.format(t)}
                </text>
              </g>
            );
          }
          if (h % 6 === 0) {
            return (
              <text key={i} x={m.left + (i + 0.5) * bw} y={ch - 18} textAnchor="middle" className="sky-axis small">
                {hourFmt(t)}
              </text>
            );
          }
          return null;
        })}
        <line x1={m.left} x2={W - m.right} y1={y(0)} y2={y(0)} stroke={INK_SOFT} />
      </svg>
    </div>
  );
}
