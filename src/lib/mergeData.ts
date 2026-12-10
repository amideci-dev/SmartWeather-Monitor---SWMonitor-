import { WeatherStation, Hydrometer, SnowStation, WeatherData, WindData } from '@/types/weather';
import { mockStations, mockHydrometers } from '@/data/mockStations';
import { mockSnowStations } from '@/data/mockSnow';

interface LiveStationData {
  id: string;
  altitude?: number | null;
  unreachable: boolean;
  noData?: boolean;
  lastUpdate?: string;
  error?: string;
  weather?: any;
  wind?: any;
}

/** Misure vuote: se mancano i dati live non si mostrano mai valori di esempio come se fossero attuali. */
const BLANK_WEATHER: WeatherData = {
  condition: '—', conditionIcon: '—',
  temperature: 0, temperatureTrend: 'stable', temperatureTrendValue: 0,
  humidity: 0, humidityTrend: 'stable', humidityTrendValue: 0,
  dewPoint: null, perceivedTemp: null, wetBulb: null, rainIntensity: 0,
  pressure: null, pressureTrend: 'stable', pressureTrendValue: 0,
  dailyExtremes: { tempMin: 0, tempMinTime: '—', tempMax: 0, tempMaxTime: '—', maxGust: 0, maxGustTime: '—', dailyRain: 0, maxRainIntensity: 0 },
  solarRadiation: null, snowDepth: null, visibility: null, uvIndex: null,
};
const BLANK_WIND: WindData = {
  direction: '—', directionDegrees: 0, speed: 0, beaufort: 0, beaufortDescription: '—',
  windChill: null, feelsLike: null, updatedAt: null,
  averages: { min10: 0, min15: 0, min30: 0, min60: 0 },
  gusts: { lastHour: 0, today: 0, todayTime: '—' },
};

function blankStation(m: WeatherStation): WeatherStation {
  return { ...m, lastUpdate: '—', noData: true, weather: { ...BLANK_WEATHER }, wind: { ...BLANK_WIND } };
}

function blankHydrometer(m: Hydrometer): Hydrometer {
  return { ...m, lastUpdate: '—', currentLevel: 0, currentFlow: null, history: [] };
}

/**
 * Merge live data into mock station definitions.
 * Mock data provides structure (id, name, location, lat, lng, source, urls, flags).
 * Live data overrides weather readings, wind readings, and lastUpdate.
 */
export function mergeStationsWithLiveData(
  liveStations: LiveStationData[] | undefined
): WeatherStation[] {
  if (!liveStations || liveStations.length === 0) return mockStations.map((m) => ({ ...blankStation(m), unreachable: true }));

  return mockStations.map((m) => {
    const mock = blankStation(m);
    const live = liveStations.find((l) => l.id === mock.id);
    if (!live || live.unreachable || live.noData) {
      return {
        ...mock,
        unreachable: live?.unreachable ?? false,
        noData: live?.noData ?? false,
      };
    }

    const liveWeather = live.weather;
    const liveWind = live.wind;

    return {
      ...mock,
      unreachable: false,
      noData: false,
      altitude: typeof live.altitude === 'number' && live.altitude > 0 ? live.altitude : mock.altitude,
      lastUpdate: live.lastUpdate || mock.lastUpdate,
      weather: liveWeather
        ? {
            ...mock.weather,
            condition: liveWeather.condition ?? mock.weather.condition,
            conditionIcon: liveWeather.conditionIcon ?? mock.weather.conditionIcon,
            temperature: liveWeather.temperature ?? mock.weather.temperature,
            temperatureTrend: liveWeather.temperatureTrend ?? mock.weather.temperatureTrend,
            temperatureTrendValue: liveWeather.temperatureTrendValue ?? mock.weather.temperatureTrendValue,
            humidity: liveWeather.humidity ?? mock.weather.humidity,
            humidityTrend: liveWeather.humidityTrend ?? mock.weather.humidityTrend,
            humidityTrendValue: liveWeather.humidityTrendValue ?? mock.weather.humidityTrendValue,
            dewPoint: liveWeather.dewPoint !== undefined ? liveWeather.dewPoint : mock.weather.dewPoint,
            perceivedTemp: liveWeather.perceivedTemp !== undefined ? liveWeather.perceivedTemp : mock.weather.perceivedTemp,
            wetBulb: liveWeather.wetBulb !== undefined ? liveWeather.wetBulb : mock.weather.wetBulb,
            rainIntensity: liveWeather.rainIntensity ?? mock.weather.rainIntensity,
            pressure: liveWeather.pressure !== undefined ? liveWeather.pressure : mock.weather.pressure,
            pressureTrend: liveWeather.pressureTrend ?? mock.weather.pressureTrend,
            pressureTrendValue: liveWeather.pressureTrendValue ?? mock.weather.pressureTrendValue,
            dailyExtremes: liveWeather.dailyExtremes
              ? { ...mock.weather.dailyExtremes, ...liveWeather.dailyExtremes }
              : mock.weather.dailyExtremes,
            solarRadiation: liveWeather.solarRadiation !== undefined
              ? liveWeather.solarRadiation
              : mock.weather.solarRadiation,
            visibility: liveWeather.visibility !== undefined ? liveWeather.visibility : mock.weather.visibility,
            snowDepth: liveWeather.snowDepth !== undefined ? liveWeather.snowDepth : mock.weather.snowDepth,
            uvIndex: liveWeather.uvIndex !== undefined ? liveWeather.uvIndex : mock.weather.uvIndex,
          }
        : mock.weather,
      wind: liveWind
        ? {
            ...mock.wind,
            ...liveWind,
          }
        : mock.wind,
    };
  });
}

interface LiveHydrometerData {
  id: string;
  unreachable: boolean;
  lastUpdate?: string;
  currentLevel?: number;
  currentFlow?: number | null;
  history?: { time: string; level: number; flow: number | null }[];
  error?: string;
}

export function mergeHydrometersWithLiveData(
  liveHydrometers: LiveHydrometerData[] | undefined
): Hydrometer[] {
  if (!liveHydrometers || liveHydrometers.length === 0) return mockHydrometers.map(blankHydrometer);

  return mockHydrometers.map((m) => {
    const mock = blankHydrometer(m);
    const live = liveHydrometers.find((l) => l.id === mock.id);
    if (!live || live.unreachable || !live.history?.length) return mock;

    return {
      ...mock,
      lastUpdate: live.lastUpdate || mock.lastUpdate,
      currentLevel: live.currentLevel ?? mock.currentLevel,
      currentFlow: live.currentFlow ?? mock.currentFlow,
      history: live.history,
    };
  });
}

interface LiveSnowData {
  id: string;
  unreachable?: boolean;
  lastUpdate?: string;
  currentDepth?: number;
  history?: { date: string; hs: number; hn: number | null }[];
  series?: { time: string; hs: number }[];
  error?: string;
}

/** Scheda neve senza dati: mai mostrare i rilievi di esempio (marzo) come se fossero attuali. */
function emptySnow(mock: SnowStation, unavailable: boolean): SnowStation {
  return { ...mock, noData: true, unavailable, lastUpdate: '', currentDepth: null, history: [] };
}

export function mergeSnowWithLiveData(
  liveSnow: LiveSnowData[] | undefined
): SnowStation[] {
  return mockSnowStations.map((mock) => {
    const live = liveSnow?.find((l) => l.id === mock.id);
    // Fonte non raggiunta o dati non ancora caricati
    if (!live || live.unreachable) return emptySnow(mock, true);

    // Fonte raggiunta ma nessun rilievo nella stagione in corso (es. inizio inverno)
    if (!live.history?.length) return emptySnow(mock, false);

    return {
      ...mock,
      lastUpdate: live.lastUpdate || '',
      noData: false,
      unavailable: false,
      currentDepth: live.currentDepth ?? null,
      history: live.history,
      series: live.series,
    };
  });
}
