import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Download, RefreshCw, Share2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Hydrometer, SnowStation, WeatherStation } from '@/types/weather';
import { Briefing, buildBriefing } from '@/lib/briefing';
import { renderStory, shareOrDownload } from '@/lib/briefingStory';
import { nowRomeNaive } from '@/lib/localForecast';
import { useBriefingForecast } from '@/hooks/useBriefingForecast';

interface Props {
  stations: WeatherStation[];
  hydrometers: Hydrometer[];
  snowStations: SnowStation[];
  liveOk: boolean;
  loading: boolean;
}

const n = (v: number | null | undefined, d = 1) => (v == null || !Number.isFinite(v) ? '—' : v.toFixed(d).replace('.', ',').replace('-', '−'));

function Tile({ title, value, sub }: { title: string; value: string; sub?: string }) {
  return (
    <Card>
      <CardContent className="p-4">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{title}</p>
        <p className="mt-1 text-2xl font-extrabold tabular-nums">{value}</p>
        {sub && <p className="mt-0.5 truncate text-xs text-muted-foreground">{sub}</p>}
      </CardContent>
    </Card>
  );
}

export function BriefingView({ stations, hydrometers, snowStations, liveOk, loading }: Props) {
  const qc = useQueryClient();
  const { data: fc, isLoading: fcLoading } = useBriefingForecast();
  const [stamp, setStamp] = useState(() => Date.now());
  const [busy, setBusy] = useState<'refresh' | 'story' | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const b: Briefing = useMemo(
    () => buildBriefing({ stations, hydrometers, snowStations, forecastHours: fc, nowLocal: nowRomeNaive(), liveOk }),
    // stamp: rigenerazione a richiesta
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [stations, hydrometers, snowStations, fc, liveOk, stamp],
  );

  const regenerate = async () => {
    setBusy('refresh'); setMsg(null);
    await Promise.all([
      qc.refetchQueries({ queryKey: ['live-weather-data'] }),
      qc.refetchQueries({ queryKey: ['briefing-forecast'] }),
    ]).catch(() => undefined);
    setStamp(Date.now()); setBusy(null);
  };

  const story = async () => {
    setBusy('story'); setMsg(null);
    try {
      const blob = await renderStory(b);
      const r = await shareOrDownload(blob, `briefing-san-martino-${new Date().toISOString().slice(0, 10)}.png`);
      setMsg(r === 'downloaded' ? 'Immagine scaricata (1080×1920).' : null);
    } catch (e) { setMsg(`Impossibile creare l'immagine: ${(e as Error).message}`); }
    setBusy(null);
  };

  const when = new Date(b.generatedAt).toLocaleString('it-IT', { dateStyle: 'full', timeStyle: 'short', timeZone: 'Europe/Rome' });
  const r = b.reference;
  const f = b.forecast;

  return (
    <main className="flex-1 overflow-y-auto pb-24 md:pb-6">
      <div className="mx-auto flex max-w-3xl flex-col gap-5 px-4 pt-6">
        <div className="flex flex-wrap items-center gap-2">
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-bold">Briefing · San Martino</h2>
            <p className="text-xs capitalize text-muted-foreground">{when}</p>
          </div>
          <span data-tour="briefing-actions" className="inline-flex gap-2">
          <Button size="sm" variant="outline" onClick={regenerate} disabled={busy !== null}>
            <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${busy === 'refresh' ? 'animate-spin' : ''}`} />Genera ora
          </Button>
          <Button size="sm" onClick={story} disabled={busy !== null || (!r && !f)}>
            {typeof navigator !== 'undefined' && 'share' in navigator ? <Share2 className="mr-1.5 h-3.5 w-3.5" /> : <Download className="mr-1.5 h-3.5 w-3.5" />}
            Storia
          </Button>
          </span>
        </div>
        {msg && <p className="text-xs text-muted-foreground">{msg}</p>}

        {/* San Martino adesso */}
        <Card className="overflow-hidden">
          <CardContent className="p-5">
            {r ? (
              <>
                <div className="flex items-center gap-4">
                  <span className="text-5xl" aria-hidden>{r.icon}</span>
                  <div>
                    <p className="text-5xl font-extrabold tabular-nums">{n(r.temperature)}°</p>
                    <p className="text-sm font-medium">{r.condition}</p>
                  </div>
                  <div className="ml-auto space-y-1 text-right text-sm">
                    <p><span className="text-muted-foreground">Umidità </span><strong>{n(r.humidity, 0)}%</strong></p>
                    <p><span className="text-muted-foreground">Bulbo umido </span><strong>{n(r.wetBulb)}°</strong></p>
                  </div>
                </div>
                <p className="mt-3 text-[11px] text-muted-foreground">Stazione: {r.station} ({r.altitude} m) · aggiornata {r.updated}</p>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">{loading ? 'Carico i dati delle stazioni…' : 'Dati delle stazioni di San Martino non disponibili in questo momento.'}</p>
            )}
          </CardContent>
        </Card>

        <div className="grid grid-cols-2 gap-3">
          <Tile title="Più calda" value={b.warmest ? `${n(b.warmest.value)}°` : '—'} sub={b.warmest ? `${b.warmest.station} · ${b.warmest.altitude} m` : undefined} />
          <Tile title="Più fredda" value={b.coldest ? `${n(b.coldest.value)}°` : '—'} sub={b.coldest ? `${b.coldest.station} · ${b.coldest.altitude} m` : undefined} />
          <Tile title="Media stazioni" value={b.avgTemp != null ? `${n(b.avgTemp)}°` : '—'} sub={`Umidità ${n(b.avgHumidity, 0)}% · vento ${n(b.avgWind, 0)} km/h · ${b.stationCount} stazioni`} />
          <Tile title="Raffica max oggi" value={b.strongestGust ? `${n(b.strongestGust.value, 0)} km/h` : '—'} sub={b.strongestGust?.station} />
          <Tile
            title="Neve al suolo"
            value={b.snow?.depth != null ? `${n(b.snow.depth, 0)} cm` : '—'}
            sub={b.snow ? (b.snow.fresh && b.snow.fresh > 0 ? `di cui ${n(b.snow.fresh, 0)} cm di neve fresca` : 'nessuna neve fresca recente') : undefined}
          />
          <Tile
            title="Idrometri (media)"
            value={b.hydro.avgLevel != null ? `${n(b.hydro.avgLevel, 2)} ${b.hydro.levelUnit}` : '—'}
            sub={b.hydro.avgFlow != null ? `portata media ${n(b.hydro.avgFlow, 2)} ${b.hydro.flowUnit}` : `${b.hydro.count} idrometri`}
          />
        </div>

        <Card>
          <CardContent className="p-5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Prossime {f?.hours ?? 12} ore</p>
            {f ? (
              <div className="mt-2 flex items-start gap-3">
                <span className="text-3xl" aria-hidden>{f.icon}</span>
                <div className="min-w-0">
                  <p className="text-lg font-bold tabular-nums">{n(f.tempMin, 0)}° / {n(f.tempMax, 0)}°</p>
                  <p className="text-sm text-muted-foreground">{f.text}</p>
                </div>
              </div>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">{fcLoading ? 'Carico la previsione…' : 'Previsione non disponibile in questo momento.'}</p>
            )}
          </CardContent>
        </Card>

        <p className="text-[11px] text-muted-foreground">
          Le medie e gli estremi riguardano le stazioni raggiungibili ora, a quote diverse. Previsione Open-Meteo per San Martino (1450 m).
        </p>
      </div>
    </main>
  );
}
