import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Siren } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { SnowStation, WeatherStation } from '@/types/weather';
import { LiveAlert } from '@/data/mockAlert';
import { AlertSeverity, StationAlert } from '@/lib/windAlerts';
import { freshSnow, rainRows, windRows } from '@/lib/extremeEvents';
import { useExtremeOutlook } from '@/hooks/useExtremeOutlook';

const DOT: Record<AlertSeverity, string> = { warning: 'bg-yellow-500', high: 'bg-orange-500', critical: 'bg-red-500' };
const LABEL: Record<AlertSeverity, string> = { warning: 'Attenzione', high: 'Alta', critical: 'Critica' };
const n = (v: number | null | undefined, d = 1) => (v == null || !Number.isFinite(v) ? '—' : v.toFixed(d).replace('.', ','));

function Sev({ s }: { s: AlertSeverity | null }) {
  if (!s) return <span className="text-muted-foreground">·</span>;
  return <span className="inline-flex items-center gap-1 text-[11px] font-medium"><span className={`h-2 w-2 rounded-full ${DOT[s]}`} />{LABEL[s]}</span>;
}
const hhmm = (t: string | null) => (t ? `${t.slice(8, 10)}/${t.slice(5, 7)} ${t.slice(11, 16)}` : '—');

interface Props {
  stations: WeatherStation[];
  snowStations: SnowStation[];
  alert?: LiveAlert;
  alerts: StationAlert[];
  liveOk: boolean;
  onSelectStation: (id: string) => void;
}

/** Scheda del profilo Protezione civile: precipitazioni intense (pioggia e neve) e vento. */
export function ExtremeEventsCard({ stations, snowStations, alert, alerts, liveOk, onSelectStation }: Props) {
  const { data: outlook, isLoading, isError } = useExtremeOutlook();
  const rain = useMemo(() => (liveOk ? rainRows(stations).slice(0, 5) : []), [stations, liveOk]);
  const wind = useMemo(() => (liveOk ? windRows(stations).slice(0, 5) : []), [stations, liveOk]);
  const snow = useMemo(() => (liveOk ? freshSnow(snowStations) : []), [snowStations, liveOk]);
  const active = alerts.filter((a) => (a.kind === 'wind' ? a.isRecent : true));

  const official = alert?.status === 'ok' && alert.active && alert.level
    ? `Allerta ${alert.level}${alert.title ? `: ${alert.title}` : ''}`
    : alert?.status === 'ok' ? 'Nessuna allerta ufficiale in corso' : 'Allerta ufficiale non disponibile';

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base"><Siren className="h-4 w-4 text-destructive" />Eventi estremi</CardTitle>
        <p className="text-xs text-muted-foreground">Precipitazioni intense (pioggia e neve) e vento. Soglie indicative, non ufficiali: <Link to="/info" className="text-primary hover:underline">come funzionano</Link>.</p>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg bg-muted/50 px-3 py-2 text-xs">
          <span className="font-semibold">{official}</span>
          <span className="text-muted-foreground">{active.length > 0 ? `${active.length} avvisi del sito in corso (campanella)` : 'Nessun avviso del sito in corso'}</span>
        </div>

        {/* previsione 24 ore */}
        <div>
          <p className="mb-1.5 text-xs font-semibold text-muted-foreground">Prossime 24 ore (previsione)</p>
          {isLoading && <p className="text-xs text-muted-foreground">Carico la previsione…</p>}
          {isError && <p className="text-xs text-muted-foreground">Previsione non disponibile in questo momento.</p>}
          {outlook && (
            <div className="grid gap-2 sm:grid-cols-2">
              {outlook.map((o) => (
                <div key={o.id} className="rounded-lg border p-3 text-xs">
                  <p className="mb-1.5 font-semibold">{o.name}</p>
                  <dl className="space-y-1">
                    <div className="flex items-center justify-between gap-2"><dt className="text-muted-foreground">Precipitazione</dt><dd className="text-right">{n(o.total)} mm · max {n(o.maxHourly)} mm/h {o.maxHourly > 0 && <span className="text-muted-foreground">({hhmm(o.maxHourlyAt)})</span>} <Sev s={o.sevRain} /></dd></div>
                    <div className="flex items-center justify-between gap-2"><dt className="text-muted-foreground">Neve</dt><dd className="text-right">{n(o.snow, 0)} cm <Sev s={o.sevSnow} /></dd></div>
                    <div className="flex items-center justify-between gap-2"><dt className="text-muted-foreground">Raffica max</dt><dd className="text-right">{n(o.maxGust, 0)} km/h {o.maxGust > 0 && <span className="text-muted-foreground">({hhmm(o.maxGustAt)})</span>} <Sev s={o.sevWind} /></dd></div>
                  </dl>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* pioggia misurata */}
        <div>
          <p className="mb-1.5 text-xs font-semibold text-muted-foreground">Pioggia misurata</p>
          {rain.length === 0 ? <p className="text-xs text-muted-foreground">Nessuna precipitazione rilevata dalle stazioni.</p> : (
            <ul className="divide-y rounded-lg border text-xs">
              {rain.map((r) => (
                <li key={r.id}>
                  <button className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-muted/50" onClick={() => onSelectStation(r.id)}>
                    <span className="min-w-0 flex-1 truncate font-medium">{r.name} <span className="font-normal text-muted-foreground">{r.altitude} m</span></span>
                    <span className="tabular-nums text-muted-foreground">{n(r.intensity)} mm/h · 3 h {n(r.h3)} · oggi {n(r.day)} mm</span>
                    <Sev s={r.sev} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* neve fresca */}
        <div>
          <p className="mb-1.5 text-xs font-semibold text-muted-foreground">Neve fresca rilevata</p>
          {snow.length === 0 ? <p className="text-xs text-muted-foreground">Nessuna neve fresca nei rilievi degli ultimi giorni.</p> : (
            <ul className="divide-y rounded-lg border text-xs">
              {snow.map((s) => (
                <li key={s.station} className="flex items-center gap-2 px-3 py-2">
                  <span className="min-w-0 flex-1 truncate font-medium">{s.station}</span>
                  <span className="tabular-nums text-muted-foreground">{n(s.cm, 0)} cm · rilievo del {s.date.slice(8, 10)}/{s.date.slice(5, 7)}</span>
                  <Sev s={s.sev} />
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* vento */}
        <div>
          <p className="mb-1.5 text-xs font-semibold text-muted-foreground">Vento (stazioni con le raffiche più forti oggi)</p>
          {wind.length === 0 ? <p className="text-xs text-muted-foreground">Dati sul vento non disponibili.</p> : (
            <ul className="divide-y rounded-lg border text-xs">
              {wind.map((w) => (
                <li key={w.id}>
                  <button className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-muted/50" onClick={() => onSelectStation(w.id)}>
                    <span className="min-w-0 flex-1 truncate font-medium">{w.name} <span className="font-normal text-muted-foreground">{w.altitude} m</span></span>
                    <span className="tabular-nums text-muted-foreground">ora {n(w.speed, 0)} · raffica {n(w.gust, 0)} km/h</span>
                    <Sev s={w.sev} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <p className="text-[11px] text-muted-foreground">Fulmini e radar delle precipitazioni sono nel pannello della mappa. Per decisioni di sicurezza fanno fede i bollettini ufficiali.</p>
      </CardContent>
    </Card>
  );
}
