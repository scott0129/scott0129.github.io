// Artificial sky brightness from David Lorenz's Light Pollution Atlas
// (https://djlorenz.github.io/astronomy/lp/), read straight from the binary
// tiles his own map uses. Each tile covers 5° x 5° at 1/120° resolution
// (600 x 600 points), gzipped. Values are delta-encoded: the first two bytes
// are the corner value, then every byte is a change from the neighbouring
// point (down the first column, then along each row).
//
// The atlas covers 65°S to 75°N. Lorenz asks that his maps not be equated
// with the Bortle scale, so this module only deals in sky brightness
// (mag/arcsec²).

const YEAR = 2025;
const BASES = [
  `https://djlorenz.github.io/astronomy/binary_tiles/${YEAR}/`,
  `https://raw.githubusercontent.com/djlorenz/djlorenz.github.io/master/astronomy/binary_tiles/${YEAR}/`,
];
const N = 600;

type Grid = Float32Array | null; // null: tile outside the atlas
const cache = new Map<string, Promise<Grid>>();

async function gunzip(buf: ArrayBuffer): Promise<ArrayBuffer> {
  const stream = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).arrayBuffer();
}

function decode(bytes: Int8Array): Float32Array {
  const g = new Float32Array(N * N);
  let colStart = 128 * bytes[0] + bytes[1];
  for (let r = 0; r < N; r++) {
    if (r > 0) colStart += bytes[N * r + 1];
    let v = colStart;
    g[r * N] = v;
    for (let c = 1; c < N; c++) {
      v += bytes[N * r + 1 + c];
      g[r * N + c] = v;
    }
  }
  return g;
}

const tileKey = (tx: number, ty: number) => `${tx}_${ty}`;

function loadTile(tx: number, ty: number): Promise<Grid> {
  const key = tileKey(tx, ty);
  let p = cache.get(key);
  if (!p) {
    p = (async () => {
      if (ty < 1 || ty > 28) return null;
      let lastErr: unknown;
      for (const base of BASES) {
        try {
          const res = await fetch(`${base}binary_tile_${tx}_${ty}.dat.gz`);
          if (res.status === 404) return null;
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const buf = await res.arrayBuffer();
          // Some servers hand back the gzip as-is, others decompress it in transit.
          const bytes = new Uint8Array(buf);
          const raw = bytes[0] === 0x1f && bytes[1] === 0x8b ? await gunzip(buf) : buf;
          return decode(new Int8Array(raw));
        } catch (e) {
          lastErr = e;
        }
      }
      throw lastErr;
    })();
    p.catch(() => cache.delete(key));
    cache.set(key, p);
  }
  return p;
}

function tileOf(lat: number, lon: number) {
  const fromDateLine = (((lon + 180) % 360) + 360) % 360;
  const fromSouth = lat + 65;
  const tx = Math.floor(fromDateLine / 5) + 1;
  const ty = Math.floor(fromSouth / 5) + 1;
  const c = Math.min(N - 1, Math.floor((fromDateLine - 5 * (tx - 1)) * 120));
  const r = Math.min(N - 1, Math.floor((fromSouth - 5 * (ty - 1)) * 120));
  return { tx, ty, r, c };
}

/** Artificial brightness as a ratio to the natural sky. */
const ratioOf = (compressed: number) => (5 / 195) * (Math.exp(0.0195 * compressed) - 1);

/** Total zenith sky brightness in mag/arcsec² (22.0 is a pristine sky). */
export const sqmOfRatio = (ratio: number) => 22 - (5 * Math.log(1 + ratio)) / Math.log(100);

export interface LightMap {
  /** Sky brightness at a point, mag/arcsec², or null outside the atlas. */
  sqm(lat: number, lon: number): number | null;
}

/** Load every tile covering a box around a point, then answer lookups synchronously. */
export async function loadLightMap(lat: number, lon: number, radiusKm: number): Promise<LightMap> {
  const dLat = radiusKm / 111;
  const dLon = radiusKm / (111 * Math.max(0.2, Math.cos((lat * Math.PI) / 180)));
  const keys = new Map<string, [number, number]>();
  for (const la of [lat - dLat, lat, lat + dLat]) {
    for (const lo of [lon - dLon, lon, lon + dLon]) {
      const t = tileOf(Math.max(-65, Math.min(74.99, la)), lo);
      keys.set(tileKey(t.tx, t.ty), [t.tx, t.ty]);
    }
  }
  const tiles = new Map<string, Grid>();
  await Promise.all(
    [...keys].map(async ([k, [tx, ty]]) => {
      tiles.set(k, await loadTile(tx, ty));
    }),
  );
  return {
    sqm(la, lo) {
      if (la < -65 || la >= 75) return null;
      const t = tileOf(la, lo);
      const g = tiles.get(tileKey(t.tx, t.ty));
      if (!g) return null;
      return sqmOfRatio(ratioOf(g[t.r * N + t.c]));
    },
  };
}

/** Rough sky brightness for each Bortle class, used only when the atlas can't be read. */
export const BORTLE_SQM = [0, 21.9, 21.6, 21.3, 20.8, 20.2, 19.5, 18.9, 18.4, 17.8];

/**
 * How good the sky itself is, 0-1, from its brightness: 1 for a pristine
 * 22 mag/arcsec² sky, about 0.5 for a rural/suburban edge (~20), near 0 for a city.
 */
export function darknessOf(sqm: number): number {
  return Math.min(1, Math.pow(Math.max(0, (sqm - 17.5) / 4.3), 1.2));
}

/** Naked-eye limiting magnitude for a sky brightness (Schaefer's approximation). */
export function limitingMagOf(sqm: number): number {
  return 7.93 - 5 * Math.log10(Math.pow(10, 4.316 - sqm / 5) + 1);
}
