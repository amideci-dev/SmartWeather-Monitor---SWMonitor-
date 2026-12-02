import { useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Download, Maximize, RefreshCw, Share2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Hydrometer, SnowStation, WeatherStation } from '@/types/weather';
import { DolineData } from '@/hooks/useLiveWeatherData';
import { buildBriefing } from '@/lib/briefing';
import { GENERAL_SOURCE, LOCATION_SOURCES, allSources, buildBoard } from '@/lib/board';
import { renderStory, shareOrDownload } from '@/lib/briefingStory';
import { nowRomeNaive } from '@/lib/localForecast';
import { useBriefingForecast } from '@/hooks/useBriefingForecast';
import { BoardView } from './BoardView';
import { MonitorOverlay } from './MonitorOverlay';

interface Props {
  stations: WeatherStation[];
  hydrometers: Hydrometer[];
  snowStations: SnowStation[];
  doline?: DolineData;
  liveOk: boolean;
  loading: boolean;
  /** apre subito la Visualizzazione Monitor per la sorgente indicata (link ?monitor=...) */
  initialMonitor?: string | null;
}

const KEY = 'swm-briefing-source-v1';

export function BriefingView({ stations, hydrometers, snowStations, doline, liveOk, loading, initialMonitor }: Props) {
  const qc = useQueryClient();
  const sources = useMemo(() => allSources(stations), [stations]);
  const [sourceId, setSourceId] = useState<string>(() => {
    try { return initialMonitor || localStorage.getItem(KEY) || GENERAL_SOURCE.id; } catch { return GENERAL_SOURCE.id; }
  });
  const source = sources.find((s) => s.id === sourceId || s.id === `st-${sourceId}` || s.id === `loc-${sourceId}`) ?? GENERAL_SOURCE;
  const { data: hours, isLoading: fcLoading } = useBriefingForecast(source.spot);
  const [stamp, setStamp] = useState(() => Date.now());
  const [busy, setBusy] = useState<'refresh' | 'story' | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [monitor, setMonitor] = useState(!!initialMonitor);

  useEffect(() => { try { localStorage.setItem(KEY, source.id); } catch { /* ignora */ } }, [source.id]);

  const board = useMemo(() => {
    const nowLocal = nowRomeNaive();
    const general = buildBriefing({ stations, hydrometers, snowStations, forecastHours: source.id === GENERAL_SOURCE.id ? hours : undefined, nowLocal, liveOk });
    return buildBoard(source, { stations, hydrometers, snowStations, doline, hours, nowLocal, liveOk }, general);
    // stamp: rigenerazione a richiesta
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stations, hydrometers, snowStations, doline, hours, liveOk, source, stamp]);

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
      const blob = await renderStory(board);
      const r = await shareOrDownload(blob, `briefing-${source.id}-${new Date().toISOString().slice(0, 10)}.png`);
      setMsg(r === 'downloaded' ? 'Immagine scaricata (1080×1920).' : null);
    } catch (e) { setMsg(`Impossibile creare l'immagine: ${(e as Error).message}`); }
    setBusy(null);
  };

  const when = new Date(board.generatedAt).toLocaleString('it-IT', { dateStyle: 'full', timeStyle: 'short', timeZone: 'Europe/Rome' });
  const stationSources = sources.filter((s) => s.group === 'centralina');

  return (
    <main className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-3 pb-20 pt-3 md:overflow-hidden md:pb-3">
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-lg font-bold">Briefing · {board.title}</h2>
          <p className="truncate text-xs capitalize text-muted-foreground">{when}</p>
        </div>
        <Select value={source.id} onValueChange={setSourceId}>
          <SelectTrigger className="h-9 w-full text-xs sm:w-64" aria-label="Scegli i dati da mostrare"><SelectValue /></SelectTrigger>
          <SelectContent className="z-[500]">
            <SelectGroup>
              <SelectLabel>Riepilogo</SelectLabel>
              <SelectItem value={GENERAL_SOURCE.id}>{GENERAL_SOURCE.label}</SelectItem>
            </SelectGroup>
            <SelectGroup>
              <SelectLabel>Località</SelectLabel>
              {LOCATION_SOURCES.map((s) => <SelectItem key={s.id} value={s.id}>{s.label}</SelectItem>)}
            </SelectGroup>
            <SelectGroup>
              <SelectLabel>Centraline</SelectLabel>
              {stationSources.map((s) => <SelectItem key={s.id} value={s.id}>{s.label}</SelectItem>)}
            </SelectGroup>
          </SelectContent>
        </Select>
        <Button size="sm" variant="outline" onClick={regenerate} disabled={busy !== null}>
          <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${busy === 'refresh' ? 'animate-spin' : ''}`} />Genera ora
        </Button>
        <Button size="sm" variant="outline" onClick={() => setMonitor(true)} disabled={!board.main && !board.forecast} title="Schermo intero, senza menu">
          <Maximize className="mr-1.5 h-3.5 w-3.5" />Monitor
        </Button>
        <Button size="sm" onClick={story} disabled={busy !== null || (!board.main && !board.forecast)}>
          {typeof navigator !== 'undefined' && 'share' in navigator ? <Share2 className="mr-1.5 h-3.5 w-3.5" /> : <Download className="mr-1.5 h-3.5 w-3.5" />}
          Storia
        </Button>
      </div>
      {msg && <p className="shrink-0 text-xs text-muted-foreground">{msg}</p>}

      <div className="shrink-0 md:min-h-0 md:flex-1 md:shrink md:overflow-hidden">
        <BoardView board={board} loading={loading || fcLoading} />
      </div>

      <p className="shrink-0 text-[11px] text-muted-foreground">
        {board.id === 'generale'
          ? 'Le medie e gli estremi riguardano le stazioni raggiungibili ora, a quote diverse.'
          : 'Valori misurati dalle centraline indicate; nelle località sono la media dei loro dati.'}{' '}
        Previsione Open-Meteo per il punto indicato. Per un monitor fisso: <code>?monitor={board.id.replace(/^(st|loc)-/, '')}</code> nell'indirizzo del sito.
      </p>

      {monitor && <MonitorOverlay board={board} onClose={() => setMonitor(false)} />}
    </main>
  );
}
