import { ForecastPoint } from './snowmakingForecast';

export const WIND_HORIZON_HOURS = 72;
/** Raffica da cui il vento è "forte" (stessa soglia degli avvisi del campanello). */
export const STRONG_GUST = 50;

export interface WindHour {
  /** ora locale "YYYY-MM-DDTHH:mm" (Europe/Rome) */
  time: string;
  speed: number | null;
  gust: number | null;
  dir: number | null;
}

export interface WindSpell {
  start: string;
  end: string; // ora successiva all'ultima ora con raffiche forti
  hours: number;
  peakGust: number;
  peakTime: string;
  dir: number | null;
}

type Num = Array<number | null> | undefined;

/** Una sola richiesta per tutti i punti (vento a 10 m del modello Open-Meteo, in km/h). */
export async function fetchWindForecast(points: ForecastPoint[], signal?: AbortSignal): Promise<Record<string, WindHour[]>> {
  if (!points.length) return {};
  const params = new URLSearchParams({
    latitude: points.map((p) => p.lat).join(','),
    longitude: points.map((p) => p.lng).join(','),
    elevation: points.map((p) => p.elevation).join(','),
    hourly: 'wind_speed_10m,wind_gusts_10m,wind_direction_10m',
    wind_speed_unit: 'kmh',
    forecast_days: '5',
    timezone: 'Europe/Rome',
  });
  const res = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`, { signal });
  if (!res.ok) throw new Error(`Open-Meteo HTTP ${res.status}`);
  const json = await res.json();
  const list = Array.isArray(json) ? json : [json];
  const out: Record<string, WindHour[]> = {};
  points.forEach((p, i) => {
    const h = list[i]?.hourly;
    if (!h?.time) return;
    const sp = h.wind_speed_10m as Num, g = h.wind_gusts_10m as Num, d = h.wind_direction_10m as Num;
    out[p.id] = (h.time as string[]).map((time, k) => ({ time, speed: sp?.[k] ?? null, gust: g?.[k] ?? null, dir: d?.[k] ?? null }));
  });
  return out;
}

/** Le prossime 72 ore dall'ora corrente (inclusa). */
export function windNextHours(hours: WindHour[], nowLocal: string): WindHour[] {
  const from = nowLocal.slice(0, 13);
  const i = hours.findIndex((h) => h.time.slice(0, 13) >= from);
  return i < 0 ? [] : hours.slice(i, i + WIND_HORIZON_HOURS);
}

/** Periodi consecutivi con raffiche forti previste. */
export function findWindSpells(hours: WindHour[], min = STRONG_GUST): WindSpell[] {
  const out: WindSpell[] = [];
  let cur: WindHour[] = [];
  const flush = (endTime: string) => {
    if (!cur.length) return;
    const peak = cur.reduce((a, b) => ((b.gust ?? 0) > (a.gust ?? 0) ? b : a));
    out.push({ start: cur[0].time, end: endTime, hours: cur.length, peakGust: Math.round(peak.gust ?? 0), peakTime: peak.time, dir: peak.dir });
    cur = [];
  };
  hours.forEach((h, i) => {
    if ((h.gust ?? 0) >= min) cur.push(h);
    else flush(h.time);
    if (i === hours.length - 1) flush(h.time);
  });
  return out;
}

const DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
/** Direzione da cui soffia il vento, a sigla italiana. */
export function compass(deg: number | null | undefined): string {
  return deg == null ? '' : DIRS[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
}
