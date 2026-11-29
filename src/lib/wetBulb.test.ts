import { describe, expect, it } from 'vitest';
import { wetBulbTemperature } from './wetBulb';

describe('wetBulbTemperature', () => {
  it('rispetta gli esempi noti (livello del mare, tolleranza 0,3 °C)', () => {
    expect(wetBulbTemperature(0, 90)).toBeCloseTo(-0.6, 0);
    expect(Math.abs((wetBulbTemperature(0, 30) ?? 99) + 4.3)).toBeLessThanOrEqual(0.3);
    expect(Math.abs((wetBulbTemperature(2, 30) ?? 99) + 2.8)).toBeLessThanOrEqual(0.3);
  });
  it('con umidità 100% coincide con la temperatura', () => {
    expect(wetBulbTemperature(-5, 100)).toBe(-5);
  });
  it('rifiuta dati non validi', () => {
    expect(wetBulbTemperature(NaN, 50)).toBeNull();
    expect(wetBulbTemperature(0, 120)).toBeNull();
  });
});
