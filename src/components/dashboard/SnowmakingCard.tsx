import { useMemo, useState } from 'react';
import { Droplets, Settings2, Snowflake, Star, Thermometer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { WeatherStation } from '@/types/weather';
import { SnowmakingOutlook } from './SnowmakingOutlook';
import { SnowmakingFaq } from './SnowmakingFaq';
import { SnowNotifyToggle } from './SnowNotifyToggle';
import { usePreferences } from '@/lib/preferences';
import {
  classifyWetBulb, DEFAULT_THRESHOLDS, LEVEL_LABEL, SnowmakingLevel, stationWetBulb,
} from '@/lib/snowmaking';

const LEVEL_STYLE: Record<SnowmakingLevel, string> = {
  optimal: 'bg-primary/15 text-primary border-primary/40',
  good: 'bg-success/15 text-success border-success/40',
  limit: 'bg-warning/15 text-warning border-warning/40',
  no: 'bg-muted text-muted-foreground border-border',
};

function ThresholdsDialog() {
  const { prefs, setThresholds, resetThresholds } = usePreferences();
  const fields: { key: 'optimal' | 'good' | 'limit'; label: string; hint: string }[] = [
    { key: 'optimal', label: 'Ottimo fino a', hint: 'neve secca e densa, resa massima' },
    { key: 'good', label: 'Buono fino a', hint: 'neve di qualità accettabile' },
    { key: 'limit', label: 'Al limite fino a', hint: 'i generatori TechnoAlpin partono da −2,5' },
  ];
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" className="ml-auto h-8 gap-1.5 text-xs">
          <Settings2 className="h-3.5 w-3.5" />Soglie
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-sm">
        <DialogHeader><DialogTitle>Soglie del bulbo umido</DialogTitle></DialogHeader>
        <p className="text-xs text-muted-foreground">
          Valori indicativi in °C di bulbo umido, tratti da indicazioni tecniche (TechnoAlpin, MeteoSki, AINEVA): ogni impianto e ogni cannone hanno i propri limiti. Le soglie restano salvate su questo dispositivo.
        </p>
        <div className="space-y-3">
          {fields.map(({ key, label, hint }) => (
            <div key={key} className="grid grid-cols-[1fr_88px] items-center gap-3">
              <Label htmlFor={`th-${key}`} className="text-sm">
                {label}<span className="block text-[11px] font-normal text-muted-foreground">{hint}</span>
              </Label>
              <Input
                id={`th-${key}`}
                type="number"
                step="0.5"
                inputMode="decimal"
                value={prefs.thresholds[key]}
                onChange={(e) => { const v = parseFloat(e.target.value); if (Number.isFinite(v)) setThresholds({ [key]: v }); }}
                className="font-mono"
              />
            </div>
          ))}
        </div>
        <Button variant="outline" size="sm" onClick={resetThresholds}>
          Ripristina ({DEFAULT_THRESHOLDS.optimal} / {DEFAULT_THRESHOLDS.good} / {DEFAULT_THRESHOLDS.limit})
        </Button>
      </DialogContent>
    </Dialog>
  );
}

export function SnowmakingCard({ stations, onSelectStation }: { stations: WeatherStation[]; onSelectStation: (id: string) => void }) {
  const { prefs } = usePreferences();
  const rows = useMemo(
    () => stations
      .map((s) => {
        const wb = stationWetBulb(s);
        return wb ? { s, ...wb, level: classifyWetBulb(wb.wetBulb, prefs.thresholds) } : null;
      })
      .filter((r): r is NonNullable<typeof r> => r !== null)
      .sort((a, b) => Number(b.s.id === prefs.favorite) - Number(a.s.id === prefs.favorite) || a.wetBulb - b.wetBulb),
    [stations, prefs.thresholds, prefs.favorite],
  );

  const working = rows.filter((r) => r.level !== 'no').length;

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center gap-2">
          <Snowflake className="h-5 w-5 text-primary" />
          <CardTitle className="text-base">Innevamento programmato</CardTitle>
          <ThresholdsDialog />
        </div>
        <p className="text-xs text-muted-foreground">
          {rows.length === 0
            ? 'Nessuna stazione di pista fornisce temperatura e umidità in questo momento.'
            : working === 0
              ? 'Adesso non ci sono le condizioni su nessuna stazione di pista.'
              : `Condizioni utili su ${working} di ${rows.length} stazioni di pista.`}
        </p>
      </CardHeader>
      <CardContent className="space-y-2">
        {rows.map(({ s, wetBulb, source, level }) => {
          const trend = s.weather.temperatureTrendValue;
          return (
            <button
              key={s.id}
              onClick={() => onSelectStation(s.id)}
              className="flex w-full items-center gap-3 rounded-lg border bg-card p-3 text-left transition-colors hover:bg-muted/50"
            >
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1 truncate text-sm font-semibold">{s.id === prefs.favorite && <Star className="h-3.5 w-3.5 shrink-0 fill-warning text-warning" aria-label="Preferita" />}<span className="truncate">{s.name}</span></p>
                <p className="flex flex-wrap items-center gap-x-3 text-[11px] text-muted-foreground">
                  <span>{s.altitude} m</span>
                  <span className="inline-flex items-center gap-1"><Thermometer className="h-3 w-3" />{s.weather.temperature.toFixed(1)}°</span>
                  <span className="inline-flex items-center gap-1"><Droplets className="h-3 w-3" />{s.weather.humidity}%</span>
                  {Number.isFinite(trend) && trend !== 0 && <span>{trend < 0 ? '↓' : '↑'} {Math.abs(trend)}°/h</span>}
                </p>
              </div>
              <div className="text-right">
                <p className="font-mono text-xl font-bold leading-none">{wetBulb.toFixed(1)}°</p>
                <p className="mt-0.5 text-[10px] text-muted-foreground">bulbo umido · {source}</p>
              </div>
              <span className={`w-[72px] shrink-0 rounded-full border px-2 py-1 text-center text-xs font-bold ${LEVEL_STYLE[level]}`}>
                {LEVEL_LABEL[level]}
              </span>
            </button>
          );
        })}
        <SnowNotifyToggle stationIds={stations.map((s) => s.id)} label="Abilita notifica soglia (tutte le stazioni di pista)" />
        <SnowmakingOutlook stations={stations} />
        <p className="pt-1 text-[11px] text-muted-foreground">
          Bulbo umido: misurato dalla stazione se disponibile, altrimenti calcolato da temperatura, umidità e pressione (stimata dalla quota).
          I valori delle stazioni sono quelli di adesso; la previsione è nel riquadro delle prossime 72 ore.
        </p>
        <SnowmakingFaq />
      </CardContent>
    </Card>
  );
}
