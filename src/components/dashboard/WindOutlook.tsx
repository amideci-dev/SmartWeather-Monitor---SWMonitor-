import { useMemo } from 'react';
import { Wind } from 'lucide-react';
import { WeatherStation } from '@/types/weather';
import { nowRomeNaive } from '@/lib/localForecast';
import { STRONG_GUST, WIND_HORIZON_HOURS, compass, findWindSpells, windNextHours } from '@/lib/windForecast';
import { useWindForecast } from '@/hooks/useWindForecast';

const dayShort = (iso: string) => new Date(iso + ':00Z').toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'numeric', timeZone: 'UTC' });
const hhmm = (iso: string) => iso.slice(11, 16);

function gustColor(g: number | null): string {
  if (g == null) return 'bg-muted';
  if (g >= 75) return 'bg-destructive';
  if (g >= STRONG_GUST) return 'bg-orange-500';
  if (g >= 30) return 'bg-warning';
  return 'bg-success/70';
}

/** Previsione del vento per una stazione: raffica e vento medio ora per ora sulle prossime 72 ore. */
export function WindOutlook({ station }: { station: WeatherStation }) {
  const point = useMemo(() => [{ id: station.id, lat: station.lat, lng: station.lng, elevation: station.altitude }], [station]);
  const { data, isLoading, isError } = useWindForecast(point);
  const hours = useMemo(() => (data?.[station.id] ? windNextHours(data[station.id], nowRomeNaive()) : []), [data, station.id]);
  const spells = useMemo(() => findWindSpells(hours), [hours]);
  const maxGust = hours.reduce((m, h) => Math.max(m, h.gust ?? 0), 0);
  const peak = hours.find((h) => (h.gust ?? 0) === maxGust);
  const scale = Math.max(60, Math.ceil(maxGust / 10) * 10);

  return (
    <div className="space-y-2 rounded-lg border p-3">
      <div className="flex items-center gap-2">
        <Wind className="h-4 w-4 text-teal-500" />
        <p className="text-sm font-semibold">Vento, prossime {WIND_HORIZON_HOURS} ore</p>
      </div>

      {isLoading && <p className="text-xs text-muted-foreground">Carico la previsione…</p>}
      {isError && <p className="text-xs text-muted-foreground">Previsione non disponibile in questo momento.</p>}

      {hours.length > 0 && (
        <>
          <p className="text-sm">
            Raffica massima prevista <strong className="font-mono">{Math.round(maxGust)} km/h</strong>
            {peak && <span className="text-muted-foreground"> · {dayShort(peak.time)} {hhmm(peak.time)}{peak.dir != null ? ` da ${compass(peak.dir)}` : ''}</span>}
          </p>

          <div>
            <div className="flex h-24 items-end gap-px" role="img" aria-label="Raffiche e vento medio ora per ora nelle prossime 72 ore">
              {hours.map((h) => (
                <div
                  key={h.time}
                  className="relative min-w-0 flex-1 self-stretch"
                  title={`${dayShort(h.time)} ${hhmm(h.time)} · media ${Math.round(h.speed ?? 0)} km/h, raffica ${Math.round(h.gust ?? 0)} km/h${h.dir != null ? ` da ${compass(h.dir)}` : ''}`}
                >
                  <div className={`absolute inset-x-0 bottom-0 rounded-t-sm ${gustColor(h.gust)}`} style={{ height: `${Math.min(100, ((h.gust ?? 0) / scale) * 100)}%` }} />
                  <div className="absolute inset-x-0 bottom-0 bg-foreground/45" style={{ height: `${Math.min(100, ((h.speed ?? 0) / scale) * 100)}%` }} />
                </div>
              ))}
            </div>
            <div className="relative mt-1 h-4 text-[10px] text-muted-foreground">
              {hours.map((h, i) =>
                hhmm(h.time) === '00:00' && i > 0 ? (
                  <span key={h.time} className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${(i / hours.length) * 100}%` }}>{dayShort(h.time)}</span>
                ) : null,
              )}
              <span className="absolute left-0">adesso</span>
              <span className="absolute right-0">{scale} km/h</span>
            </div>
          </div>

          <div className="flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-muted-foreground">
            <span className="inline-flex items-center gap-1"><span className="inline-block h-2 w-2 rounded-sm bg-foreground/45" />vento medio</span>
            <span className="inline-flex items-center gap-1"><span className="inline-block h-2 w-2 rounded-sm bg-success/70" />raffica &lt; 30</span>
            <span className="inline-flex items-center gap-1"><span className="inline-block h-2 w-2 rounded-sm bg-warning" />30–{STRONG_GUST - 1}</span>
            <span className="inline-flex items-center gap-1"><span className="inline-block h-2 w-2 rounded-sm bg-orange-500" />{STRONG_GUST}–74</span>
            <span className="inline-flex items-center gap-1"><span className="inline-block h-2 w-2 rounded-sm bg-destructive" />75+</span>
          </div>

          {spells.length === 0 ? (
            <p className="text-xs text-muted-foreground">Nessuna raffica forte (da {STRONG_GUST} km/h) prevista nelle prossime {WIND_HORIZON_HOURS} ore.</p>
          ) : (
            <ul className="space-y-1">
              {spells.map((w) => (
                <li key={w.start} className="flex flex-wrap items-baseline gap-x-2 rounded-md bg-muted/50 px-2.5 py-1.5 text-xs">
                  <span className="font-semibold">{dayShort(w.start)} {hhmm(w.start)} → {dayShort(w.end)} {hhmm(w.end)}</span>
                  <span className="text-muted-foreground">{w.hours} {w.hours === 1 ? 'ora' : 'ore'}</span>
                  <span className="ml-auto font-mono text-[11px] text-muted-foreground">fino a {w.peakGust} km/h{w.dir != null ? ` da ${compass(w.dir)}` : ''}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="text-[11px] text-muted-foreground">
            Previsione Open-Meteo del vento a 10 m sul punto della stazione. È indicativa: su creste e canaloni i valori reali possono essere più alti.
          </p>
        </>
      )}
    </div>
  );
}
