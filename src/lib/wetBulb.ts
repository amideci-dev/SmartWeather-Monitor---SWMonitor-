/** Pressione stimata dalla quota (hPa), quando la stazione non la misura. */
export function pressureFromAltitude(altitudeM: number): number {
  return 1013.25 * Math.pow(1 - 2.25577e-5 * altitudeM, 5.25588);
}

const esat = (t: number) => 6.112 * Math.exp((17.62 * t) / (243.12 + t)); // hPa, formula di Magnus

/**
 * Temperatura a bulbo umido (°C) da temperatura (°C), umidità relativa (%) e pressione (hPa).
 * Risolve l'equazione dello psicrometro per bisezione. Ritorna null se i dati non sono validi.
 */
export function wetBulbTemperature(tempC: number, humidity: number, pressureHpa = 1013.25): number | null {
  if (![tempC, humidity, pressureHpa].every(Number.isFinite) || humidity < 0 || humidity > 100) return null;
  const e = (humidity / 100) * esat(tempC);
  const f = (tw: number) => esat(tw) - 0.00066 * (1 + 0.00115 * tw) * pressureHpa * (tempC - tw) - e;
  let lo = tempC - 40;
  let hi = tempC;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (f(mid) > 0) hi = mid; else lo = mid;
  }
  return Math.round(((lo + hi) / 2) * 10) / 10;
}
