import { SnowStation, WeatherStation } from '@/types/weather';
import { AlertSeverity, WIND_THRESHOLDS } from '@/lib/windAlerts';

/** Soglie indicative per il profilo Protezione civile (non sono soglie ufficiali di allerta). */
export interface Band { warning: number; high: number; critical: number }

export const RAIN_INTENSITY: Band = { warning: 10, high: 30, critical: 50 };   // mm/h
export const RAIN_3H: Band = { warning: 30, high: 50, critical: 80 };          // mm in 3 ore
export const RAIN_DAY: Band = { warning: 60, high: 100, critical: 150 };       // mm in 24 ore
export const SNOW_FRESH: Band = { warning: 30, high: 50, critical: 80 };        // cm in 24 ore

export const sevOf = (v: number | null | undefined, b: Band): AlertSeverity | null => {
  if (v == null || !Number.isFinite(v)) return null;
  return v >= b.critical ? 'critical' : v >= b.high ? 'high' : v >= b.warning ? 'warning' : null;
};
const RANK: Record<AlertSeverity, number> = { warning: 1, high: 2, critical: 3 };
export const maxSev = (...s: (AlertSeverity | null)[]): AlertSeverity | null =>
  s.reduce<AlertSeverity | null>((m, x) => (x && (!m || RANK[x] > RANK[m]) ? x : m), null);

export const windSeverity = (speed: number | null | undefined): AlertSeverity | null =>
  speed == null ? null : WIND_THRESHOLDS.find((t) => speed >= t.minSpeed && speed <= t.maxSpeed)?.severity ?? null;

export interface RainRow {
  id: string; name: string; altitude: number;
  intensity: number; h3: number | null; day: number; sev: AlertSeverity | null;
}
export interface WindRow {
  id: string; name: string; altitude: number; speed: number; gust: number; sev: AlertSeverity | null;
}

/** Stazioni con pioggia, ordinate per gravità poi per precipitazione giornaliera; solo quelle con qualcosa da dire. */
export function rainRows(stations: WeatherStation[]): RainRow[] {
  return stations
    .filter((s) => !s.unreachable && !s.noData)
    .map((s) => {
      const w = s.weather;
      const intensity = w.rainIntensity ?? 0;
      const h3 = w.rainAccum?.h3 ?? null;
      const day = w.dailyExtremes?.dailyRain ?? 0;
      return {
        id: s.id, name: s.name, altitude: s.altitude, intensity, h3, day,
        sev: maxSev(sevOf(intensity, RAIN_INTENSITY), sevOf(h3, RAIN_3H), sevOf(day, RAIN_DAY)),
      };
    })
    .filter((r) => r.intensity > 0 || r.day > 0 || (r.h3 ?? 0) > 0)
    .sort((a, b) => (b.sev ? RANK[b.sev] : 0) - (a.sev ? RANK[a.sev] : 0) || b.day - a.day);
}

export function windRows(stations: WeatherStation[]): WindRow[] {
  return stations
    .filter((s) => !s.unreachable && !s.noData && s.wind)
    .map((s) => {
      const speed = s.wind.speed ?? 0, gust = s.wind.gusts?.today ?? 0;
      return { id: s.id, name: s.name, altitude: s.altitude, speed, gust, sev: maxSev(windSeverity(speed), windSeverity(gust)) };
    })
    .sort((a, b) => b.gust - a.gust);
}

export interface FreshSnow { station: string; cm: number; date: string; sev: AlertSeverity | null }
/** Neve fresca rilevata dai campi neve negli ultimi 2 giorni di rilievi. */
export function freshSnow(snow: SnowStation[]): FreshSnow[] {
  return snow
    .filter((s) => !s.unavailable)
    .map((s) => {
      const r = s.history.slice(-2).filter((x) => x.hn != null && x.hn > 0).pop();
      return r ? { station: s.name, cm: r.hn as number, date: r.date, sev: sevOf(r.hn, SNOW_FRESH) } : null;
    })
    .filter((x): x is FreshSnow => !!x);
}

// ─── Previsione 24 ore ───

export interface OutlookPoint { id: string; name: string; lat: number; lng: number; elevation: number }
export const OUTLOOK_POINTS: OutlookPoint[] = [
  { id: 'sanmartino', name: 'San Martino (1450 m)', lat: 46.262074, lng: 11.801482, elevation: 1450 },
  { id: 'passorolle', name: 'Passo Rolle (1984 m)', lat: 46.295908, lng: 11.782634, elevation: 1984 },
];

export interface Outlook {
  id: string; name: string;
  maxHourly: number; maxHourlyAt: string | null; total: number; snow: number; maxGust: number; maxGustAt: string | null;
  sevRain: AlertSeverity | null; sevSnow: AlertSeverity | null; sevWind: AlertSeverity | null;
}

export async function fetchOutlook24(nowLocal: string, signal?: AbortSignal): Promise<Outlook[]> {
  const out: Outlook[] = [];
  for (const p of OUTLOOK_POINTS) {
    const url = 'https://api.open-meteo.com/v1/forecast'
      + `?latitude=${p.lat}&longitude=${p.lng}&elevation=${p.elevation}`
      + '&hourly=precipitation,snowfall,wind_gusts_10m&forecast_days=3&timezone=Europe%2FRome';
    const res = await fetch(url, { signal });
    if (!res.ok) throw new Error(`Open-Meteo HTTP ${res.status}`);
    const h = (await res.json()).hourly;
    const times: string[] = h.time;
    const start = times.findIndex((t) => t.slice(0, 13) >= nowLocal.slice(0, 13));
    if (start < 0) continue;
    const idx = Array.from({ length: Math.min(24, times.length - start) }, (_, k) => start + k);
    let maxH = 0, maxHAt: string | null = null, total = 0, snow = 0, gust = 0, gustAt: string | null = null;
    for (const i of idx) {
      const pr = h.precipitation[i] ?? 0, sn = h.snowfall[i] ?? 0, g = h.wind_gusts_10m[i] ?? 0;
      total += pr; snow += sn;
      if (pr > maxH) { maxH = pr; maxHAt = times[i]; }
      if (g > gust) { gust = g; gustAt = times[i]; }
    }
    out.push({
      id: p.id, name: p.name, maxHourly: maxH, maxHourlyAt: maxHAt, total, snow, maxGust: gust, maxGustAt: gustAt,
      sevRain: maxSev(sevOf(maxH, RAIN_INTENSITY), sevOf(total, RAIN_DAY)),
      sevSnow: sevOf(snow, SNOW_FRESH),
      sevWind: windSeverity(gust),
    });
  }
  return out;
}
