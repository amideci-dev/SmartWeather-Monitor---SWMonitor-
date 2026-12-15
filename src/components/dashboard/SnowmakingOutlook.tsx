import { useEffect, useMemo, useState } from 'react';
import { CalendarClock } from 'lucide-react';
import { WeatherStation } from '@/types/weather';
import { usePreferences } from '@/lib/preferences';
import { LEVEL_LABEL, SnowmakingLevel } from '@/lib/snowmaking';
import { HORIZON_HOURS, buildHourLevels, findWindows } from '@/lib/snowmakingForecast';
import { nowRomeNaive } from '@/lib/localForecast';
import { useSnowmakingForecast } from '@/hooks/useSnowmakingForecast';

const BAR: Record<SnowmakingLevel, string> = {
  optimal: 'bg-primary',
  good: 'bg-success',
  limit: 'bg-warning',
  no: 'bg-muted',
};

const fmtT = (v: number) => `${v.toFixed(1).replace('.', ',').replace('-', '−')}°`;

function dayShort(iso: string): string {
  return new Date(iso + ':00Z').toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'numeric', timeZone: 'UTC' });
}
const hhmm = (iso: string) => iso.slice(11, 16);

/** Finestra utile per l'innevamento: bulbo umido previsto ora per ora sulle prossime 72 ore. */
export function SnowmakingOutlook({ stations, hideChips = false }: { stations: WeatherStation[]; hideChips?: boolean }) {
  const { prefs } = usePreferences();
  const points = useMemo(
    () => stations
      .filter((s) => Number.isFinite(s.lat) && Number.isFinite(s.lng))
      .map((s) => ({ id: s.id, lat: s.lat, lng: s.lng, elevation: s.altitude })),
    [stations],
  );
  const { data, isLoading, isError } = useSnowmakingForecast(points);
  const [sel, setSel] = useState<string | null>(null);

  const perStation = useMemo(() => {
    if (!data) return [];
    const now = nowRomeNaive();
    return stations
      .filter((s) => data[s.id])
      .map((s) => {
        const levels = buildHourLevels(data[s.id], now, s.altitude, prefs.thresholds);
        return { s, levels, windows: findWindows(levels) };
      })
      .filter((x) => x.levels.length > 0);
  }, [data, stations, prefs.thresholds]);

  useEffect(() => {
    if (!perStation.length) return;
    if (!sel || !perStation.some((x) => x.s.id === sel)) {
      setSel((perStation.find((x) => x.windows.length > 0) ?? perStation[0]).s.id);
    }
  }, [perStation, sel]);

  const cur = perStation.find((x) => x.s.id === sel);

  return (
    <div className="space-y-2 rounded-lg border p-3">
      <div className="flex items-center gap-2">
        <CalendarClock className="h-4 w-4 text-primary" />
        <p className="text-sm font-semibold">Prossime {HORIZON_HOURS} ore</p>
      </div>

      {isLoading && <p className="text-xs text-muted-foreground">Carico la previsione…</p>}
      {isError && <p className="text-xs text-muted-foreground">Previsione non disponibile in questo momento.</p>}

      {cur && (
        <>
          <div className={hideChips ? 'hidden' : 'flex flex-wrap gap-1.5'}>
            {perStation.map(({ s, windows }) => (
              <button
                key={s.id}
                onClick={() => setSel(s.id)}
                className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  s.id === sel ? 'border-primary bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-muted'
                }`}
              >
                {s.name}{windows.length === 0 && <span className="ml-1 opacity-60">·</span>}
              </button>
            ))}
          </div>

          <div>
            <div className="flex h-7 gap-px overflow-hidden rounded" role="img" aria-label="Livello di innevamento ora per ora nelle prossime 72 ore">
              {cur.levels.map((h) => (
                <div
                  key={h.time}
                  className={`min-w-0 flex-1 ${h.level ? BAR[h.level] : 'bg-muted/40'}`}
                  title={`${dayShort(h.time)} ${hhmm(h.time)} · ${h.wetBulb === null ? 'dato mancante' : `${fmtT(h.wetBulb)} bulbo umido · ${LEVEL_LABEL[h.level!]}`}`}
                />
              ))}
            </div>
            <div className="relative mt-1 h-4 text-[10px] text-muted-foreground">
              {cur.levels.map((h, i) =>
                hhmm(h.time) === '00:00' && i > 0 ? (
                  <span key={h.time} className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${(i / cur.levels.length) * 100}%` }}>
                    {dayShort(h.time)}
                  </span>
                ) : null,
              )}
              <span className="absolute left-0">adesso</span>
            </div>
          </div>

          <div className="flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-muted-foreground">
            {(['optimal', 'good', 'limit', 'no'] as SnowmakingLevel[]).map((l) => (
              <span key={l} className="inline-flex items-center gap-1"><span className={`inline-block h-2 w-2 rounded-sm ${BAR[l]}`} />{LEVEL_LABEL[l]}</span>
            ))}
          </div>

          {cur.windows.length === 0 ? (
            <p className="text-xs text-muted-foreground">Nelle prossime 72 ore non sono previste condizioni utili a {cur.s.name}.</p>
          ) : (
            <ul className="space-y-1">
              {cur.windows.map((w) => (
                <li key={w.start} className="flex flex-wrap items-baseline gap-x-2 rounded-md bg-muted/50 px-2.5 py-1.5 text-xs">
                  <span className="font-semibold">{dayShort(w.start)} {hhmm(w.start)} → {dayShort(w.end)} {hhmm(w.end)}</span>
                  <span className="text-muted-foreground">{w.hours} {w.hours === 1 ? 'ora' : 'ore'}</span>
                  <span className="ml-auto font-mono text-[11px] text-muted-foreground">fino a {fmtT(w.bestWetBulb)} · {LEVEL_LABEL[w.bestLevel]}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="text-[11px] text-muted-foreground">
            Previsione Open-Meteo (temperatura, umidità, pressione) alla quota della stazione. Indicativa: conta quello che misurano le stazioni adesso.
          </p>
        </>
      )}
    </div>
  );
}
