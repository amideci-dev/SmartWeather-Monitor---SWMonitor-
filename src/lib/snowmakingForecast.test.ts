import { describe, expect, it } from 'vitest';
import { DEFAULT_THRESHOLDS } from './snowmaking';
import { HORIZON_HOURS, buildHourLevels, findWindows } from './snowmakingForecast';

function series() {
  const d = new Date('2026-11-29T00:00:00Z');
  return Array.from({ length: 120 }, (_, i) => {
    const t = new Date(d.getTime() + i * 3600e3);
    const h = t.getUTCHours();
    const night = h >= 20 || h <= 8;
    return { time: t.toISOString().slice(0, 16), temp: night ? -6 : 2, humidity: night ? 60 : 70, pressure: 800 };
  });
}

describe('previsione innevamento', () => {
  it('copre 72 ore a partire dall\'ora corrente', () => {
    const lv = buildHourLevels(series(), '2026-11-29T20:30', 1985, DEFAULT_THRESHOLDS);
    expect(lv).toHaveLength(HORIZON_HOURS);
    expect(lv[0].time).toBe('2026-11-29T20:00');
  });
  it('trova una finestra per ogni notte fredda', () => {
    const w = findWindows(buildHourLevels(series(), '2026-11-29T20:30', 1985, DEFAULT_THRESHOLDS));
    expect(w).toHaveLength(3);
    expect(w[0]).toMatchObject({ start: '2026-11-29T20:00', end: '2026-11-30T09:00', hours: 13, bestLevel: 'optimal' });
  });
  it('senza dati futuri non produce nulla', () => {
    expect(buildHourLevels(series(), '2027-02-01T00:00', 1985, DEFAULT_THRESHOLDS)).toEqual([]);
  });
});
