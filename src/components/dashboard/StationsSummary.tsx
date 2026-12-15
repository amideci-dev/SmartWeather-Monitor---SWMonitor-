import { useState } from 'react';
import { Thermometer, Wind, Droplets, Gauge, Mountain, ArrowRight, Sun, X, AlertTriangle, ChevronDown, Star } from 'lucide-react';
import { usePreferences } from '@/lib/preferences';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { WeatherStation } from '@/types/weather';

// Show wind if station has a wind URL, is WunderGround, or has hasWindSensor flag
const hasWind = (station: { urls: { wind?: string }; source: string; hasWindSensor?: boolean }): boolean =>
  !!station.urls.wind || station.source === 'wunderground' || !!station.hasWindSensor;

interface StationsSummaryProps {
  stations: WeatherStation[];
  onSelectStation: (id: string) => void;
  /** Stazioni in evidenza (profilo): le altre vanno sotto "Altre stazioni". Vuoto = tutte. */
  highlightIds?: string[];
}

/** Riga compatta per il telefono: nome, quota, temperatura, umidità, vento. */
function CompactRow({ s, onSelect }: { s: WeatherStation; onSelect: (id: string) => void }) {
  const bad = s.unreachable || s.noData;
  return (
    <button
      onClick={() => onSelect(s.id)}
      className="flex w-full items-center gap-3 rounded-xl border bg-card px-3 py-2.5 text-left active:scale-[0.99]"
    >
      <span className="text-lg">{s.weather.conditionIcon}</span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-bold">{s.name}</p>
        <p className="text-[11px] text-muted-foreground">
          {bad ? (
            <span className="text-warning">{s.noData ? 'Nessun dato' : 'Non raggiungibile'}</span>
          ) : (
            <>
              {s.altitude} m · {s.weather.humidity > 0 ? `${s.weather.humidity}%` : '—'}
              {hasWind(s) && <> · {s.wind.speed} km/h ({s.weather.dailyExtremes.maxGust})</>}
            </>
          )}
        </p>
      </div>
      <p className={`font-mono text-2xl font-bold leading-none ${bad ? 'text-muted-foreground' : ''}`}>
        {bad ? '—' : `${s.weather.temperature.toFixed(1)}°`}
      </p>
    </button>
  );
}

function StationsGrid({ stations, onSelectStation }: { stations: WeatherStation[]; onSelectStation: (id: string) => void }) {
  const [dismissedWarnings, setDismissedWarnings] = useState<Set<string>>(new Set());

  return (
    <>
      <div className="space-y-2 sm:hidden">
        {stations.map((s) => <CompactRow key={s.id} s={s} onSelect={onSelectStation} />)}
      </div>
      <div className="hidden gap-3 sm:grid sm:grid-cols-2 lg:grid-cols-3">
      {stations.map((s) => {
        const trendArrow =
          s.weather.temperatureTrend === 'rising'
            ? '↑'
            : s.weather.temperatureTrend === 'falling'
              ? '↓'
              : '→';

        const stationHasWind = hasWind(s);

        return (
          <Card
            key={s.id}
            className="cursor-pointer transition-all hover:shadow-md hover:border-primary/50 active:scale-[0.98] relative overflow-hidden"
            onClick={() => onSelectStation(s.id)}
          >
            {/* Unreachable overlay */}
            {(s.unreachable || s.noData) && !dismissedWarnings.has(s.id) && (
              <div className="absolute inset-0 z-10 bg-background/80 backdrop-blur-[2px] flex flex-col items-center justify-center gap-1 p-4">
                <button
                  className="absolute top-2 right-2 p-1 rounded-md hover:bg-muted transition-colors"
                  onClick={(e) => {
                    e.stopPropagation();
                    setDismissedWarnings((prev) => new Set(prev).add(s.id));
                  }}
                >
                  <X className="h-3.5 w-3.5 text-muted-foreground" />
                </button>
                <AlertTriangle className="h-5 w-5 text-warning" />
                <p className="text-sm font-semibold text-foreground text-center">
                  {s.noData ? 'Nessun dato disponibile' : 'Problemi nel raggiungere la stazione'}
                </p>
                <p className="text-[11px] text-muted-foreground text-center">
                  {s.noData
                    ? 'La stazione non sta fornendo misure al momento'
                    : 'I dati potrebbero non essere aggiornati'}
                </p>
              </div>
            )}

            <CardContent className="p-4 space-y-3">
              {/* Station name + altitude */}
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-lg">{s.weather.conditionIcon}</span>
                    <h3 className="font-bold text-sm truncate">{s.name}</h3>
                  </div>
                  <div className="flex items-center gap-1 text-[11px] text-muted-foreground mt-0.5">
                    <Mountain className="h-3 w-3" />
                    <span>{s.altitude} m</span>
                    {s.source === 'xml' && (
                      <span className="ml-1 rounded bg-warning/20 px-1 text-[10px] text-warning">XML</span>
                    )}
                    {s.source === 'wunderground' && (
                      <span className="ml-1 rounded bg-info/20 px-1 text-[10px] text-info">WU</span>
                    )}
                  </div>
                </div>
                <div className="text-right flex-shrink-0">
                  <p className="text-2xl font-bold font-mono leading-none">
                    {s.weather.temperature.toFixed(1)}°
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    {trendArrow} {s.weather.temperatureTrendValue}°/h
                  </p>
                </div>
              </div>

              {/* Key metrics row */}
              <div className="grid grid-cols-3 gap-2 text-xs">
                <div className="flex items-center gap-1 rounded-md bg-muted px-2 py-1.5">
                  <Droplets className="h-3 w-3 text-info" />
                  <span className="font-mono font-medium">{s.weather.humidity}%</span>
                </div>

                {stationHasWind ? (
                  <>
                    <div className="flex items-center gap-1 rounded-md bg-muted px-2 py-1.5">
                      <Wind className="h-3 w-3 text-primary" />
                      <span className="font-mono font-medium">{s.wind.speed}</span>
                      <span className="text-muted-foreground">km/h</span>
                    </div>
                    <div className="flex items-center gap-1 rounded-md bg-muted px-2 py-1.5">
                      <span className="text-muted-foreground text-[10px]">{s.wind.direction}</span>
                      <span className="font-mono font-medium text-[11px]">
                        {s.weather.dailyExtremes.maxGust}
                      </span>
                      <span className="text-muted-foreground text-[10px]">raff</span>
                    </div>
                  </>
                ) : (
                  <>
                    {s.weather.solarRadiation != null ? (
                      <div className="flex items-center gap-1 rounded-md bg-muted px-2 py-1.5 col-span-2">
                        <Sun className="h-3 w-3 text-warning" />
                        <span className="font-mono font-medium">{s.weather.solarRadiation}</span>
                        <span className="text-muted-foreground">W/m²</span>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1 rounded-md bg-muted px-2 py-1.5 col-span-2">
                        <Gauge className="h-3 w-3 text-muted-foreground" />
                        <span className="font-mono font-medium">
                          {s.weather.dailyExtremes.dailyRain.toFixed(1)}
                        </span>
                        <span className="text-muted-foreground">mm pioggia</span>
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* Daily extremes compact */}
              <div className="flex items-center justify-between text-[11px] text-muted-foreground border-t pt-2">
                <span>
                  Min <span className="font-mono font-medium text-info">{s.weather.dailyExtremes.tempMin}°</span>
                </span>
                <span>
                  Max <span className="font-mono font-medium text-destructive">{s.weather.dailyExtremes.tempMax}°</span>
                </span>
                <span>
                  Pioggia <span className="font-mono font-medium">{s.weather.dailyExtremes.dailyRain} mm</span>
                </span>
              </div>

              {/* Detail button */}
              <Button
                variant="outline"
                size="sm"
                className="w-full text-xs"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectStation(s.id);
                }}
              >
                Vedi dettaglio dati
                <ArrowRight className="ml-1 h-3 w-3" />
              </Button>
            </CardContent>
          </Card>
        );
      })}
      </div>
    </>
  );
}

/** Stazioni del fondovalle: sempre in fondo all'elenco, sotto un separatore. */
export const FONDOVALLE_IDS = ['calaita', 'nogarili', 'bersaglieri', 'siror', 'valcanali'];

export function StationsSummary({ stations: allStations, onSelectStation, highlightIds = [] }: StationsSummaryProps) {
  const { prefs } = usePreferences();
  const fav = allStations.find((s) => s.id === prefs.favorite) ?? null;
  const stations = fav ? allStations.filter((s) => s.id !== fav.id) : allStations;
  const [othersOpen, setOthersOpen] = useState(false);
  const valley = FONDOVALLE_IDS.map((id) => stations.find((s) => s.id === id)).filter((s): s is WeatherStation => !!s);
  const notValley = stations.filter((s) => !FONDOVALLE_IDS.includes(s.id));
  const hl = highlightIds.filter((id) => !FONDOVALLE_IDS.includes(id));
  const primary = hl.length
    ? hl.map((id) => notValley.find((s) => s.id === id)).filter((s): s is WeatherStation => !!s)
    : notValley;
  const others = hl.length ? notValley.filter((s) => !hl.includes(s.id)) : [];

  return (
    <div className="space-y-4">
      {fav && (
        <div className="space-y-2">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-warning"><Star className="h-3.5 w-3.5 fill-current" />Stazione preferita</p>
          <StationsGrid stations={[fav]} onSelectStation={onSelectStation} />
        </div>
      )}
      <StationsGrid stations={primary} onSelectStation={onSelectStation} />
      {others.length > 0 && (
        <Collapsible open={othersOpen} onOpenChange={setOthersOpen}>
          <CollapsibleTrigger asChild>
            <Button variant="outline" size="sm" className="w-full gap-2 text-xs">
              Altre stazioni ({others.length})
              <ChevronDown className={`h-3.5 w-3.5 transition-transform ${othersOpen ? 'rotate-180' : ''}`} />
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent className="pt-3">
            <StationsGrid stations={others} onSelectStation={onSelectStation} />
          </CollapsibleContent>
        </Collapsible>
      )}
      {valley.length > 0 && (
        <>
          <div className="flex items-center gap-3 pt-2" role="separator" aria-label="Fondovalle Primiero">
            <div className="h-px flex-1 bg-border" />
            <h2 className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Fondovalle Primiero</h2>
            <div className="h-px flex-1 bg-border" />
          </div>
          <StationsGrid stations={valley} onSelectStation={onSelectStation} />
        </>
      )}
    </div>
  );
}
