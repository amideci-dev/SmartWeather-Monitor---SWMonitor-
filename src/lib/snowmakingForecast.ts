import { SnowmakingLevel, SnowmakingThresholds, classifyWetBulb } from './snowmaking';
import { pressureFromAltitude, wetBulbTemperature } from './wetBulb';

export const HORIZON_HOURS = 72;

export interface ForecastPoint {
  id: string;
  lat: number;
  lng: number;
  elevation: number;
}

export interface ForecastHour {
  /** ora locale "YYYY-MM-DDTHH:mm" (Europe/Rome) */
  time: string;
  temp: number | null;
  humidity: number | null;
  pressure: number | null;
}

export interface HourLevel {
  time: string;
  wetBulb: number | null;
  level: SnowmakingLevel | null;
}

export interface SnowWindow {
  start: string;
  end: string; // ora successiva all'ultima ora utile
  hours: number;
  bestWetBulb: number;
  bestLevel: SnowmakingLevel;
}

type Num = Array<number | null> | undefined;

/** Una sola richiesta per tutti i punti: l'API risponde con un array nello stesso ordine. */
export async function fetchSnowmakingForecast(points: ForecastPoint[], signal?: AbortSignal): Promise<Record<string, ForecastHour[]>> {
  if (!points.length) return {};
  const params = new URLSearchParams({
    latitude: points.map((p) => p.lat).join(','),
    longitude: points.map((p) => p.lng).join(','),
    elevation: points.map((p) => p.elevation).join(','),
    hourly: 'temperature_2m,relative_humidity_2m,surface_pressure',
    forecast_days: '5',
    timezone: 'Europe/Rome',
  });
  const res = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`, { signal });
  if (!res.ok) throw new Error(`Open-Meteo HTTP ${res.status}`);
  const json = await res.json();
  const list = Array.isArray(json) ? json : [json];
  const out: Record<string, ForecastHour[]> = {};
  points.forEach((p, i) => {
    const h = list[i]?.hourly;
    if (!h?.time) return;
    const t = h.temperature_2m as Num;
    const rh = h.relative_humidity_2m as Num;
    const ps = h.surface_pressure as Num;
    out[p.id] = (h.time as string[]).map((time, k) => ({
      time,
      temp: t?.[k] ?? null,
      humidity: rh?.[k] ?? null,
      pressure: ps?.[k] ?? null,
    }));
  });
  return out;
}

/** Bulbo umido e livello per ognuna delle prossime 72 ore (dall'ora corrente inclusa). */
export function buildHourLevels(hours: ForecastHour[], nowLocal: string, elevation: number, t: SnowmakingThresholds): HourLevel[] {
  const nowHour = nowLocal.slice(0, 13); // "YYYY-MM-DDTHH"
  const start = hours.findIndex((h) => h.time.slice(0, 13) >= nowHour);
  if (start < 0) return [];
  return hours.slice(start, start + HORIZON_HOURS).map((h) => {
    if (h.temp === null || h.humidity === null || h.humidity <= 0) return { time: h.time, wetBulb: null, level: null };
    const p = h.pressure && h.pressure > 0 ? h.pressure : pressureFromAltitude(elevation);
    const wb = wetBulbTemperature(h.temp, h.humidity, p);
    return wb === null ? { time: h.time, wetBulb: null, level: null } : { time: h.time, wetBulb: wb, level: classifyWetBulb(wb, t) };
  });
}

const addHour = (time: string) => {
  const d = new Date(time + ':00Z');
  d.setUTCHours(d.getUTCHours() + 1);
  return d.toISOString().slice(0, 16);
};

const RANK: Record<SnowmakingLevel, number> = { optimal: 0, good: 1, limit: 2, no: 3 };

/** Intervalli continui in cui si può produrre (livello diverso da "no"). */
export function findWindows(levels: HourLevel[]): SnowWindow[] {
  const out: SnowWindow[] = [];
  let cur: SnowWindow | null = null;
  for (const h of levels) {
    const ok = h.level !== null && h.level !== 'no' && h.wetBulb !== null;
    if (ok) {
      if (!cur) cur = { start: h.time, end: addHour(h.time), hours: 1, bestWetBulb: h.wetBulb!, bestLevel: h.level! };
      else {
        cur.end = addHour(h.time);
        cur.hours += 1;
        if (h.wetBulb! < cur.bestWetBulb) cur.bestWetBulb = h.wetBulb!;
        if (RANK[h.level!] < RANK[cur.bestLevel]) cur.bestLevel = h.level!;
      }
    } else if (cur) {
      out.push(cur);
      cur = null;
    }
  }
  if (cur) out.push(cur);
  return out;
}
