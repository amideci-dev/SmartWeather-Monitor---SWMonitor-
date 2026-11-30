import { Hydrometer, SnowStation, WeatherStation } from '@/types/weather';
import { DolineData } from '@/hooks/useLiveWeatherData';
import { stationWebcams } from '@/data/mockWebcams';
import { Briefing, BriefingHour, BRIEFING_POINT, ForecastSpot, summarizeForecast, wmoInfo } from '@/lib/briefing';
import { pressureFromAltitude, wetBulbTemperature } from '@/lib/wetBulb';

export interface BoardTile { title: string; value: string; sub?: string }
export interface Board {
  id: string;
  title: string;
  subtitle: string;
  generatedAt: string;
  main: { icon: string; condition: string; temperature: number; humidity: number | null; wetBulb: number | null; updated: string } | null;
  tiles: BoardTile[];
  forecast: Briefing['forecast'];
  webcam: { name: string; url: string; refreshMinutes: number } | null;
}

export interface BoardSource {
  id: string;
  label: string;
  group: 'riepilogo' | 'localita' | 'centralina';
  stationIds: string[];
  snowId?: string;
  hydro?: boolean;
  dolina?: boolean;
  spot: ForecastSpot;
}

export const MAX_TILES = 6;
const n = (v: number | null | undefined, d = 1) => (v == null || !Number.isFinite(v) ? '—' : v.toFixed(d).replace('.', ',').replace('-', '−'));
const deg = (v: number | null | undefined, d = 1) => (v == null || !Number.isFinite(v) ? '—' : `${n(v, d)}°`);

export const GENERAL_SOURCE: BoardSource = {
  id: 'generale', label: 'San Martino · riepilogo generale', group: 'riepilogo', stationIds: [], spot: BRIEFING_POINT,
};

/** Località: raggruppano le centraline vicine e mostrano il mix dei loro dati. */
export const LOCATION_SOURCES: BoardSource[] = [
  { id: 'loc-pale', label: 'Altopiano delle Pale', group: 'localita', stationIds: ['rosetta', 'arpavpale'], snowId: 'snow-arpavpale', dolina: true,
    spot: { id: 'loc-pale', name: 'Altopiano delle Pale', lat: 46.272, lng: 11.86, elevation: 2600 } },
  { id: 'loc-sanmartino', label: 'San Martino di Castrozza (paese)', group: 'localita', stationIds: ['croderosse', 'pradellnasse', 'colverde'], snowId: 'snow-sanmartino', hydro: true,
    spot: { id: 'loc-sanmartino', name: 'San Martino di Castrozza', lat: 46.262074, lng: 11.801482, elevation: 1450 } },
  { id: 'loc-ces', label: 'Impianti Ces', group: 'localita', stationIds: ['puntaces', 'colbricon'],
    spot: { id: 'loc-ces', name: 'Impianti Ces', lat: 46.2708, lng: 11.7638, elevation: 2080 } },
  { id: 'loc-rolle', label: 'Passo Rolle', group: 'localita', stationIds: ['passorolle', 'passorollemt'], snowId: 'snow-passorolle',
    spot: { id: 'loc-rolle', name: 'Passo Rolle', lat: 46.2966, lng: 11.7851, elevation: 1990 } },
];

export function allSources(stations: WeatherStation[]): BoardSource[] {
  const per: BoardSource[] = stations.map((s) => ({
    id: `st-${s.id}`, label: `${s.name} · ${s.altitude} m`, group: 'centralina' as const, stationIds: [s.id],
    spot: { id: `st-${s.id}`, name: s.name, lat: s.lat, lng: s.lng, elevation: s.altitude },
  }));
  return [GENERAL_SOURCE, ...LOCATION_SOURCES, ...per];
}

const usable = (s: WeatherStation) => !s.unreachable && !s.noData && Number.isFinite(s.weather.temperature);
const hasRain = (s: WeatherStation) => !!s.urls.rain || s.source === 'wunderground' || !!s.hasRainSensor;
const hasWind = (s: WeatherStation) => !!s.urls.wind || s.source === 'wunderground' || !!s.hasWindSensor;
const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);

function wetBulbOf(s: WeatherStation): number | null {
  const w = s.weather;
  if (w.wetBulb != null && Number.isFinite(w.wetBulb)) return w.wetBulb;
  if (!(w.humidity > 0)) return null;
  const v = wetBulbTemperature(w.temperature, w.humidity, w.pressure ?? pressureFromAltitude(s.altitude));
  return v != null && Number.isFinite(v) ? v : null;
}

function webcamFor(ids: string[]): Board['webcam'] {
  for (const id of ids) {
    const c = stationWebcams.find((w) => w.stationId === id);
    if (c) return { name: c.name, url: c.url, refreshMinutes: c.refreshMinutes ?? 5 };
  }
  return null;
}

function conditionAt(hours: BriefingHour[] | undefined, nowLocal: string, fallback?: { label: string; icon: string }) {
  const h = hours?.find((x) => x.time.slice(0, 13) === nowLocal.slice(0, 13));
  return h ? wmoInfo(h.code) : fallback ?? { label: 'Variabile', icon: '⛅' };
}

interface Ctx {
  stations: WeatherStation[];
  hydrometers: Hydrometer[];
  snowStations: SnowStation[];
  doline?: DolineData;
  hours: BriefingHour[] | undefined;
  nowLocal: string;
  liveOk: boolean;
}

/** Tessere per una o più centraline: minima, massima, vento, pioggia, neve e un extra, nell'ordine di importanza. */
function tilesFor(members: WeatherStation[], src: BoardSource, c: Ctx): BoardTile[] {
  const single = members.length === 1;
  const where = (s: WeatherStation) => (single ? '' : ` · ${s.name}`);
  const tiles: (BoardTile | null)[] = [];

  const lows = members.map((s) => ({ s, v: s.weather.dailyExtremes?.tempMin, t: s.weather.dailyExtremes?.tempMinTime }));
  const highs = members.map((s) => ({ s, v: s.weather.dailyExtremes?.tempMax, t: s.weather.dailyExtremes?.tempMaxTime }));
  const low = lows.filter((x) => Number.isFinite(x.v as number)).sort((a, b) => (a.v as number) - (b.v as number))[0];
  const high = highs.filter((x) => Number.isFinite(x.v as number)).sort((a, b) => (b.v as number) - (a.v as number))[0];
  const clock = (t?: string) => (t && t !== '—' ? ` alle ${t}` : '');
  tiles.push(low ? { title: 'Minima oggi', value: deg(low.v), sub: `${single ? '' : low.s.name}${clock(low.t)}`.trim() || undefined } : null);
  tiles.push(high ? { title: 'Massima oggi', value: deg(high.v), sub: `${single ? '' : high.s.name}${clock(high.t)}`.trim() || undefined } : null);

  const winds = members.filter(hasWind).filter((s) => s.wind && Number.isFinite(s.wind.speed));
  if (winds.length) {
    const spd = avg(winds.map((s) => s.wind.speed)) as number;
    const g = winds.reduce((b, s) => (s.wind.gusts.today > (b?.wind.gusts.today ?? 0) ? s : b), null as WeatherStation | null);
    const gust = g && g.wind.gusts.today > 0 ? ` · raffica max ${n(g.wind.gusts.today, 0)}${where(g)}` : '';
    tiles.push({ title: 'Vento', value: `${n(spd, 0)} km/h`, sub: `${single ? winds[0].wind.direction : 'media'}${gust}` });
  } else tiles.push(null);

  const rainers = members.filter(hasRain);
  if (rainers.length) {
    const top = rainers.reduce((b, s) => ((s.weather.dailyExtremes?.dailyRain ?? 0) > (b.weather.dailyExtremes?.dailyRain ?? 0) ? s : b), rainers[0]);
    const rate = Math.max(...rainers.map((s) => s.weather.rainIntensity ?? 0));
    tiles.push({ title: 'Pioggia oggi', value: `${n(top.weather.dailyExtremes?.dailyRain ?? 0)} mm`, sub: rate > 0 ? `in corso ${n(rate)} mm/h` : 'nessuna precipitazione ora' });
  } else tiles.push(null);

  // neve: nivometro collegato, altrimenti sensore della centralina
  const sn = src.snowId ? c.snowStations.find((x) => x.id === src.snowId) : undefined;
  const own = members.map((s) => s.weather.snowDepth).find((v) => v != null && Number.isFinite(v));
  if (sn && !sn.noData && sn.currentDepth != null) {
    const last = sn.history[sn.history.length - 1];
    const fresh = last?.hn != null && last.hn > 0 ? `${n(last.hn, 0)} cm fresca` : sn.kind === 'nivometro' ? 'nivometro automatico' : 'nessuna neve fresca';
    tiles.push({ title: 'Neve al suolo', value: `${n(sn.currentDepth, 0)} cm`, sub: fresh });
  } else if (own != null) tiles.push({ title: 'Neve al suolo', value: `${n(own, 0)} cm`, sub: 'sensore della centralina' });
  else tiles.push(null);

  // extra: doline, idrometri, pressione, punto di rugiada, radiazione
  const extras: (BoardTile | null)[] = [];
  if (src.dolina && c.doline) {
    const cold = c.doline.sites.filter((s) => !s.unreachable && typeof s.temperature === 'number').sort((a, b) => (a.temperature as number) - (b.temperature as number))[0];
    extras.push(cold ? { title: 'Dolina più fredda', value: deg(cold.temperature as number), sub: cold.name } : null);
  }
  if (src.hydro && c.liveOk) {
    const hy = c.hydrometers.filter((h) => Number.isFinite(h.currentLevel));
    const lvl = avg(hy.map((h) => h.currentLevel));
    extras.push(lvl != null ? { title: 'Idrometri (media)', value: `${n(lvl, 2)} ${hy[0].levelUnit}`, sub: `${hy.length} idrometri` } : null);
  }
  const press = avg(members.map((s) => s.weather.pressure).filter((v): v is number => v != null && Number.isFinite(v)));
  extras.push(press != null ? { title: 'Pressione', value: `${n(press, 0)} hPa`, sub: members[0].weather.pressureTrend === 'rising' ? 'in aumento' : members[0].weather.pressureTrend === 'falling' ? 'in calo' : 'stabile' } : null);
  const dew = avg(members.map((s) => s.weather.dewPoint).filter((v): v is number => v != null && Number.isFinite(v)));
  extras.push(dew != null ? { title: 'Punto di rugiada', value: deg(dew) } : null);
  const rad = avg(members.map((s) => s.weather.solarRadiation).filter((v): v is number => v != null && Number.isFinite(v)));
  extras.push(rad != null ? { title: 'Radiazione solare', value: `${n(rad, 0)} W/m²` } : null);
  const feels = avg(members.map((s) => s.weather.perceivedTemp ?? s.wind?.feelsLike ?? null).filter((v): v is number => v != null && Number.isFinite(v)));
  extras.push(feels != null ? { title: 'Temperatura percepita', value: deg(feels) } : null);
  const room = MAX_TILES - tiles.filter(Boolean).length;
  const chosen = extras.filter((x): x is BoardTile => !!x);
  const out = tiles.filter((x): x is BoardTile => !!x);
  // le tessere principali mancanti lasciano posto agli extra
  return [...out, ...chosen.slice(0, Math.max(0, room + 0))].slice(0, MAX_TILES);
}

export function buildBoard(src: BoardSource, c: Ctx, general: Briefing): Board {
  const forecast = c.hours ? summarizeForecast(c.hours, c.nowLocal) : null;
  const base = { id: src.id, generatedAt: new Date().toISOString(), forecast };

  if (src.id === GENERAL_SOURCE.id) {
    const r = general.reference;
    const tiles: BoardTile[] = [
      { title: 'Più calda', value: deg(general.warmest?.value), sub: general.warmest ? `${general.warmest.station} · ${general.warmest.altitude} m` : undefined },
      { title: 'Più fredda', value: deg(general.coldest?.value), sub: general.coldest ? `${general.coldest.station} · ${general.coldest.altitude} m` : undefined },
      { title: 'Media stazioni', value: deg(general.avgTemp), sub: `Umidità ${n(general.avgHumidity, 0)}% · vento ${n(general.avgWind, 0)} km/h · ${general.stationCount} stazioni` },
      { title: 'Raffica max oggi', value: general.strongestGust ? `${n(general.strongestGust.value, 0)} km/h` : '—', sub: general.strongestGust?.station },
      { title: 'Neve al suolo', value: general.snow?.depth != null ? `${n(general.snow.depth, 0)} cm` : '—',
        sub: general.snow ? (general.snow.fresh && general.snow.fresh > 0 ? `di cui ${n(general.snow.fresh, 0)} cm di neve fresca` : 'nessuna neve fresca recente') : undefined },
      { title: 'Idrometri (media)', value: general.hydro.avgLevel != null ? `${n(general.hydro.avgLevel, 2)} ${general.hydro.levelUnit}` : '—',
        sub: general.hydro.avgFlow != null ? `portata media ${n(general.hydro.avgFlow, 2)} ${general.hydro.flowUnit}` : `${general.hydro.count} idrometri` },
    ];
    return {
      ...base, title: 'San Martino', subtitle: 'Riepilogo di tutte le stazioni',
      main: r ? { icon: r.icon, condition: r.condition, temperature: r.temperature, humidity: r.humidity, wetBulb: r.wetBulb, updated: `${r.station} · ${r.updated}` } : null,
      tiles, webcam: null,
    };
  }

  const members = c.liveOk ? c.stations.filter((s) => src.stationIds.includes(s.id) && usable(s)) : [];
  const cond = conditionAt(c.hours, c.nowLocal);
  const webcam = webcamFor(src.stationIds);
  const isStation = src.group === 'centralina';
  const st0 = c.stations.find((s) => s.id === src.stationIds[0]);
  const title = isStation ? (st0?.name ?? src.label) : src.spot.name;
  const subtitle = isStation
    ? `${st0?.altitude ?? ''} m · ${st0?.location ?? ''}`
    : `${members.length} ${members.length === 1 ? 'centralina' : 'centraline'} · ${members.map((s) => s.name).join(', ')}`;
  if (!members.length) return { ...base, title, subtitle, main: null, tiles: [], webcam };

  const temp = avg(members.map((s) => s.weather.temperature)) as number;
  const hum = avg(members.filter((s) => s.weather.humidity > 0).map((s) => s.weather.humidity));
  const wb = avg(members.map(wetBulbOf).filter((v): v is number => v != null));
  const upd = isStation ? members[0].lastUpdate : `media di ${members.length} ${members.length === 1 ? 'centralina' : 'centraline'}`;
  return {
    ...base, title, subtitle,
    main: { icon: cond.icon, condition: cond.label, temperature: temp, humidity: hum, wetBulb: wb, updated: upd },
    tiles: tilesFor(members, src, c), webcam,
  };
}
