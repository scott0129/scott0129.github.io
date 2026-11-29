// Shared colours and time formatting for the /sky charts.

// Solarized accents, ordered and checked for colour-blind separation on the
// page's #fdf6e3 background. Each shower keeps its own colour (showers that
// are active at the same time never share one).
export const SERIES = ['#268bd2', '#cb4b16', '#6c71c4', '#7a8c00', '#d33682'];
const SHOWER_COLOR: Record<string, number> = {
  QUA: 0, LYR: 0, ETA: 1, SDA: 2, CAP: 3, PER: 0, KCG: 4, AUR: 1, DRA: 2,
  STA: 3, ORI: 0, NTA: 4, LEO: 1, HYD: 2, MON: 3, GEM: 0, URS: 1,
};
export const showerColor = (code: string) => SERIES[SHOWER_COLOR[code] ?? 0];

export function timeFormatter(tz: string | undefined, withDay = false) {
  const f = new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
    ...(withDay ? { weekday: 'short' } : {}),
    ...(tz ? { timeZone: tz } : {}),
  });
  return (d: Date) => f.format(d);
}

export function hourFormatter(tz: string | undefined) {
  const f = new Intl.DateTimeFormat(undefined, { hour: 'numeric', ...(tz ? { timeZone: tz } : {}) });
  return (d: Date) => f.format(d);
}

