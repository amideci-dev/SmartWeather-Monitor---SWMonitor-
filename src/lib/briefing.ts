import { Hydrometer, SnowStation, WeatherStation } from '@/types/weather';
import { wetBulbTemperature, pressureFromAltitude } from '@/lib/wetBulb';

/** Stazione di riferimento per "San Martino" (in ordine di preferenza). */
export const REFERENCE_STATION_IDS = ['croderosse', 'pradellnasse', 'colverde'];
/** Punto della previsione: San Martino di Castrozza. */
export interface ForecastSpot { id: string; name: string; lat: number; lng: number; elevation: number }
export const BRIEFING_POINT: ForecastSpot = { id: 'sanmartino', lat: 46.262074, lng: 11.801482, elevation: 1450, name: 'San Martino di Castrozza' };
export const FORECAST_HOURS = 12;

export interface BriefingHour { time: string; temp: number; precip: number; snowfall: number; code: number }

/** Previsione Open-Meteo per San Martino: dall'ora corrente per le prossime 12 ore. */
export async function fetchBriefingForecast(p: ForecastSpot = BRIEFING_POINT, signal?: AbortSignal): Promise<BriefingHour[]> {
  const url = 'https://api.open-meteo.com/v1/forecast'
    + `?latitude=${p.lat}&longitude=${p.lng}&elevation=${p.elevation}`
    + '&hourly=temperature_2m,precipitation,snowfall,weather_code&forecast_days=2&timezone=Europe%2FRome';
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`Open-Meteo HTTP ${res.status}`);
  const j = await res.json();
  const h = j.hourly;
  const out: BriefingHour[] = (h.time as string[]).map((time, i) => ({
    time,
    temp: h.temperature_2m[i],
    precip: h.precipitation[i] ?? 0,
    snowfall: h.snowfall[i] ?? 0,
    code: h.weather_code[i] ?? 0,
  }));
  return out;
}

/** Codice WMO → descrizione e icona. */
export function wmoInfo(code: number): { label: string; icon: string; wet: boolean } {
  if (code === 0) return { label: 'Sereno', icon: '☀️', wet: false };
  if (code === 1) return { label: 'Prevalentemente sereno', icon: '🌤️', wet: false };
  if (code === 2) return { label: 'Parzialmente nuvoloso', icon: '⛅', wet: false };
  if (code === 3) return { label: 'Coperto', icon: '☁️', wet: false };
  if (code === 45 || code === 48) return { label: 'Nebbia', icon: '🌫️', wet: false };
  if (code >= 51 && code <= 57) return { label: 'Pioviggine', icon: '🌦️', wet: true };
  if (code >= 61 && code <= 67) return { label: 'Pioggia', icon: '🌧️', wet: true };
  if (code >= 71 && code <= 77) return { label: 'Neve', icon: '🌨️', wet: true };
  if (code >= 80 && code <= 82) return { label: 'Rovesci', icon: '🌦️', wet: true };
  if (code === 85 || code === 86) return { label: 'Rovesci di neve', icon: '🌨️', wet: true };
  if (code >= 95) return { label: 'Temporali', icon: '⛈️', wet: true };
  return { label: 'Variabile', icon: '⛅', wet: false };
}

export interface Extreme { value: number; station: string }

export interface Briefing {
  generatedAt: string; // ISO
  reference: null | {
    station: string; altitude: number;
    temperature: number; humidity: number; wetBulb: number | null;
    condition: string; icon: string; updated: string;
  };
  stationCount: number;
  avgTemp: number | null;
  avgHumidity: number | null;
  avgWind: number | null;
  warmest: (Extreme & { altitude: number }) | null;
  coldest: (Extreme & { altitude: number }) | null;
  strongestGust: Extreme | null;
  hydro: { count: number; avgLevel: number | null; levelUnit: string; avgFlow: number | null; flowUnit: string; items: { name: string; level: number; flow: number | null }[] };
  snow: null | { station: string; depth: number | null; fresh: number | null; freshDate: string | null; date: string | null };
  forecast: null | {
    hours: number;
    tempMin: number; tempMax: number; tempStart: number; tempEnd: number;
    precipTotal: number; snowTotal: number;
    wetHours: number; firstWet: string | null; lastWet: string | null;
    condition: string; icon: string;
    kind: 'asciutto' | 'pioggia' | 'neve' | 'misto';
    text: string;
  };
}

const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
const f1 = (v: number) => v.toFixed(1).replace('.', ',').replace('-', '−');

export function summarizeForecast(hours: BriefingHour[], nowLocal: string): Briefing['forecast'] {
  const hourNow = nowLocal.slice(0, 13);
  const start = hours.findIndex((h) => h.time.slice(0, 13) >= hourNow);
  if (start < 0) return null;
  const win = hours.slice(start, start + FORECAST_HOURS);
  if (win.length < 3) return null;
  const temps = win.map((h) => h.temp);
  const precipTotal = win.reduce((s, h) => s + h.precip, 0);
  const snowTotal = win.reduce((s, h) => s + h.snowfall, 0);
  const wet = win.filter((h) => h.precip >= 0.1);
  const snowy = wet.filter((h) => h.snowfall > 0 && h.temp <= 1).length;
  const kind: 'asciutto' | 'pioggia' | 'neve' | 'misto' = wet.length === 0 ? 'asciutto'
    : snowy >= wet.length * 0.8 ? 'neve' : snowy <= wet.length * 0.2 ? 'pioggia' : 'misto';
  // codice prevalente: il più grave tra le ore, altrimenti il più frequente
  const wetCodes = win.filter((h) => wmoInfo(h.code).wet).map((h) => h.code);
  const pool = wetCodes.length ? wetCodes : win.map((h) => h.code);
  const counts = new Map<number, number>();
  pool.forEach((c) => counts.set(c, (counts.get(c) ?? 0) + 1));
  const code = [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
  const info = wmoInfo(code);
  const hhmm = (t: string) => t.slice(11, 16);
  const firstWet = wet.length ? hhmm(wet[0].time) : null;
  const lastWet = wet.length ? hhmm(wet[wet.length - 1].time) : null;
  const tMin = Math.min(...temps), tMax = Math.max(...temps);
  let text = `${info.label}, temperatura tra ${f1(tMin)} e ${f1(tMax)} °C. `;
  if (kind === 'asciutto') text += 'Nessuna precipitazione prevista.';
  else {
    const what = kind === 'neve' ? 'neve' : kind === 'pioggia' ? 'pioggia' : 'pioggia e neve';
    text += `Possibile ${what} dalle ${firstWet} alle ${lastWet}`
      + (kind === 'neve' || kind === 'misto'
        ? `: circa ${f1(precipTotal)} mm${snowTotal >= 0.5 ? `, fino a ${Math.round(snowTotal)} cm di neve` : ''}.`
        : `: circa ${f1(precipTotal)} mm.`);
  }
  return {
    hours: win.length, tempMin: tMin, tempMax: tMax, tempStart: temps[0], tempEnd: temps[temps.length - 1],
    precipTotal, snowTotal, wetHours: wet.length, firstWet, lastWet, condition: info.label, icon: info.icon, kind, text,
  };
}

interface Input {
  stations: WeatherStation[];
  hydrometers: Hydrometer[];
  snowStations: SnowStation[];
  forecastHours: BriefingHour[] | undefined;
  nowLocal: string;
  liveOk: boolean;
}

export function buildBriefing(i: Input): Briefing {
  // senza dati live le stazioni sono quelle d'esempio: non vanno usate
  const ok = i.liveOk ? i.stations.filter((s) => !s.unreachable && !s.noData && Number.isFinite(s.weather.temperature)) : [];

  const refSt = REFERENCE_STATION_IDS.map((id) => ok.find((s) => s.id === id)).find(Boolean);
  const fc = i.forecastHours ? summarizeForecast(i.forecastHours, i.nowLocal) : null;

  let reference: Briefing['reference'] = null;
  if (refSt) {
    const w = refSt.weather;
    const wb = w.wetBulb ?? wetBulbTemperature(w.temperature, w.humidity, w.pressure ?? pressureFromAltitude(refSt.altitude));
    // condizione: dalla previsione dell'ora corrente (più affidabile del campo delle stazioni)
    const hNow = i.forecastHours?.find((h) => h.time.slice(0, 13) === i.nowLocal.slice(0, 13));
    const info = hNow ? wmoInfo(hNow.code) : { label: w.condition, icon: w.conditionIcon };
    reference = {
      station: refSt.name, altitude: refSt.altitude,
      temperature: w.temperature, humidity: w.humidity,
      wetBulb: Number.isFinite(wb) ? wb : null,
      condition: info.label, icon: info.icon, updated: refSt.lastUpdate,
    };
  }

  const temps = ok.map((s) => s.weather.temperature);
  const hums = ok.filter((s) => s.weather.humidity > 0).map((s) => s.weather.humidity);
  const winds = ok.filter((s) => s.wind && Number.isFinite(s.wind.speed)).map((s) => s.wind.speed);
  const by = (cmp: (a: number, b: number) => boolean) =>
    ok.reduce<WeatherStation | null>((b, s) => (!b || cmp(s.weather.temperature, b.weather.temperature) ? s : b), null);
  const w = by((a, b) => a > b), c = by((a, b) => a < b);
  const gust = ok.reduce<WeatherStation | null>((b, s) => (s.wind?.gusts?.today > (b?.wind?.gusts?.today ?? -1) ? s : b), null);

  const hy = i.liveOk ? i.hydrometers.filter((h) => Number.isFinite(h.currentLevel)) : [];
  const hydro = {
    count: hy.length,
    avgLevel: avg(hy.map((h) => h.currentLevel)),
    levelUnit: hy[0]?.levelUnit ?? 'm',
    avgFlow: avg(hy.filter((h) => h.currentFlow != null).map((h) => h.currentFlow as number)),
    flowUnit: hy[0]?.flowUnit ?? 'm³/s',
    items: hy.map((h) => ({ name: h.name.replace('Idrometro ', ''), level: h.currentLevel, flow: h.currentFlow })),
  };

  let snow: Briefing['snow'] = null;
  const sn = i.snowStations.find((s) => s.id === 'snow-sanmartino') ?? i.snowStations[0];
  if (i.liveOk && sn && !sn.unavailable) {
    const withHs = sn.history.filter((r) => r.hs != null);
    const last = withHs[withHs.length - 1];
    // neve fresca: ultimo rilievo con hn > 0 negli ultimi 3 giorni di rilievi
    const recent = sn.history.slice(-3).filter((r) => r.hn != null && r.hn > 0);
    const fresh = recent[recent.length - 1];
    snow = {
      station: sn.name, depth: last ? last.hs : sn.currentDepth, date: last?.date ?? null,
      fresh: fresh ? fresh.hn : 0, freshDate: fresh?.date ?? null,
    };
  }

  return {
    generatedAt: new Date().toISOString(),
    reference, stationCount: ok.length,
    avgTemp: avg(temps), avgHumidity: avg(hums), avgWind: avg(winds),
    warmest: w ? { value: w.weather.temperature, station: w.name, altitude: w.altitude } : null,
    coldest: c ? { value: c.weather.temperature, station: c.name, altitude: c.altitude } : null,
    strongestGust: gust && gust.wind.gusts.today > 0 ? { value: gust.wind.gusts.today, station: gust.name } : null,
    hydro, snow, forecast: fc,
  };
}
