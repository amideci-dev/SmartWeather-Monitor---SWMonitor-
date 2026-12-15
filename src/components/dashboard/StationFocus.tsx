import { useMemo, useState } from 'react';
import { ArrowLeft, ChevronDown, Droplets, Thermometer, Wind } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { WeatherStation } from '@/types/weather';
import { usePreferences } from '@/lib/preferences';
import { LEVEL_LABEL, classifyWetBulb, stationWetBulb } from '@/lib/snowmaking';
import { SnowmakingOutlook } from './SnowmakingOutlook';
import { WindOutlook } from './WindOutlook';
import { WeatherCard } from './WeatherCard';
import { WindCard } from './WindCard';
import { FavoriteStar } from './FavoriteStar';
import { SnowNotifyToggle } from './SnowNotifyToggle';

const hasWind = (s: WeatherStation) => !!s.urls.wind || s.source === 'wunderground' || !!s.hasWindSensor;
const t1 = (v: number) => v.toFixed(1).replace('.', ',').replace('-', '−');

function Now({ icon, label, value, sub }: { icon: React.ReactNode; label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-lg border bg-card p-2.5">
      <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{icon}{label}</p>
      <p className="font-mono text-lg font-bold leading-tight">{value}</p>
      {sub && <p className="truncate text-[11px] text-muted-foreground">{sub}</p>}
    </div>
  );
}

/** Vista di una sola stazione: valori di adesso, finestre di innevamento e previsione del vento. */
export function StationFocus({ station, onBack, backLabel }: { station: WeatherStation; onBack?: () => void; backLabel?: string }) {
  const { prefs } = usePreferences();
  const [full, setFull] = useState(false);
  const wb = useMemo(() => stationWetBulb(station), [station]);
  const level = wb ? classifyWetBulb(wb.wetBulb, prefs.thresholds) : null;
  const bad = station.unreachable || station.noData;
  const w = station.wind;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {onBack && (
          <Button variant="outline" size="sm" onClick={onBack} className="gap-1.5">
            <ArrowLeft className="h-4 w-4" />{backLabel}
          </Button>
        )}
        <FavoriteStar stationId={station.id} className="ml-auto" />
      </div>

      <div>
        <h2 className="text-lg font-bold leading-tight">{station.name}</h2>
        <p className="text-xs text-muted-foreground">{station.altitude} m{station.lastUpdate ? ` · agg. ${station.lastUpdate}` : ''}</p>
      </div>

      {bad ? (
        <p className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm text-warning">
          {station.unreachable ? 'Stazione non raggiungibile in questo momento.' : 'Nessun dato disponibile in questo momento.'} Le previsioni qui sotto restano valide.
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Now icon={<Thermometer className="h-3 w-3" />} label="Temperatura" value={`${t1(station.weather.temperature)}°`} />
          <Now icon={<Droplets className="h-3 w-3" />} label="Umidità" value={`${station.weather.humidity}%`} />
          <Now
            icon={<Thermometer className="h-3 w-3" />}
            label="Bulbo umido"
            value={wb ? `${t1(wb.wetBulb)}°` : '—'}
            sub={level ? LEVEL_LABEL[level] : undefined}
          />
          <Now
            icon={<Wind className="h-3 w-3" />}
            label="Vento"
            value={hasWind(station) ? `${Math.round(w.speed)} km/h` : '—'}
            sub={hasWind(station) ? `${w.direction} · raffica ${Math.round(w.gusts.today)}` : undefined}
          />
        </div>
      )}

      <SnowNotifyToggle stationIds={[station.id]} label="Abilita notifica soglia per questa stazione" />
      <SnowmakingOutlook stations={[station]} hideChips />
      <WindOutlook station={station} />

      {!bad && (
        <Collapsible open={full} onOpenChange={setFull}>
          <CollapsibleTrigger asChild>
            <Button variant="outline" size="sm" className="w-full gap-2 text-xs">
              Tutti i dati della stazione
              <ChevronDown className={`h-3.5 w-3.5 transition-transform ${full ? 'rotate-180' : ''}`} />
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent className="pt-3">
            <div className={`grid gap-4 ${hasWind(station) ? 'lg:grid-cols-2' : ''}`}>
              <WeatherCard data={station.weather} />
              {hasWind(station) && <WindCard data={station.wind} />}
            </div>
          </CollapsibleContent>
        </Collapsible>
      )}
    </div>
  );
}
