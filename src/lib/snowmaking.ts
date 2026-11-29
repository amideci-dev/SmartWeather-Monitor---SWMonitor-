import { WeatherStation } from '@/types/weather';
import { pressureFromAltitude, wetBulbTemperature } from './wetBulb';

/** Soglie del bulbo umido (°C), dal più freddo al più caldo. Indicative: ogni impianto ha le sue. */
export interface SnowmakingThresholds {
  optimal: number; // sotto: ottimo
  good: number; // sotto: buono
  limit: number; // sotto: al limite; sopra: non si produce
}

/** Soglie di partenza: ottimo ≤ −5, buono fino a −3, al limite fino a −2,5 (avvio dei generatori TechnoAlpin), sopra non si produce. */
export const DEFAULT_THRESHOLDS: SnowmakingThresholds = { optimal: -5, good: -3, limit: -2.5 };

/** Valori predefiniti usati in precedenza: se un dispositivo li ha salvati senza modificarli, passa ai nuovi. */
export const OLD_DEFAULT_THRESHOLDS: SnowmakingThresholds[] = [
  { optimal: -7, good: -4, limit: -2 },
  { optimal: -5, good: -3, limit: -2 },
];

export type SnowmakingLevel = 'optimal' | 'good' | 'limit' | 'no';

export const LEVEL_LABEL: Record<SnowmakingLevel, string> = {
  optimal: 'Ottimo',
  good: 'Buono',
  limit: 'Al limite',
  no: 'No',
};

export function classifyWetBulb(wb: number, t: SnowmakingThresholds): SnowmakingLevel {
  if (wb <= t.optimal) return 'optimal';
  if (wb <= t.good) return 'good';
  if (wb <= t.limit) return 'limit';
  return 'no';
}

/** Mantiene le soglie coerenti (ottimo < buono < limite) anche se l'utente digita valori strani. */
export function sanitizeThresholds(t: Partial<SnowmakingThresholds> | undefined): SnowmakingThresholds {
  const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
  const limit = Math.min(Math.max(num(t?.limit, DEFAULT_THRESHOLDS.limit), -15), 5);
  const good = Math.min(num(t?.good, DEFAULT_THRESHOLDS.good), limit - 0.5);
  const optimal = Math.min(num(t?.optimal, DEFAULT_THRESHOLDS.optimal), good - 0.5);
  return { optimal, good, limit };
}

export interface StationWetBulb {
  wetBulb: number;
  source: 'misurato' | 'calcolato';
}

/** Bulbo umido della stazione: quello misurato se c'è, altrimenti calcolato da temperatura e umidità. */
export function stationWetBulb(s: WeatherStation): StationWetBulb | null {
  if (s.unreachable || s.noData) return null;
  const w = s.weather;
  if (w.wetBulb !== null && w.wetBulb !== undefined && Number.isFinite(w.wetBulb)) {
    return { wetBulb: w.wetBulb, source: 'misurato' };
  }
  const hum = w.humidity;
  if (!Number.isFinite(w.temperature) || !Number.isFinite(hum) || hum <= 0) return null; // umidità 0 = sensore assente
  const calc = wetBulbTemperature(w.temperature, hum, w.pressure && w.pressure > 0 ? w.pressure : pressureFromAltitude(s.altitude));
  return calc === null ? null : { wetBulb: calc, source: 'calcolato' };
}
