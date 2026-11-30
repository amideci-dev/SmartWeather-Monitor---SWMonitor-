import { useState } from 'react';
import { ArrowRight, Droplets, Mountain, Snowflake, ExternalLink } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DolineData, DolinaSite } from '@/hooks/useLiveWeatherData';
import { DOLINE_MAP_SITES, DolinaMapSite } from '@/data/dolineSites';
import { nowRomeNaive } from '@/lib/localForecast';
import { DolinaInfoCard } from './DolinaInfoCard';
import { WebcamCard } from './WebcamCard';
import { allWebcams } from '@/data/mockWebcams';

const fmtT = (v: number) => `${v.toFixed(1).replace('.', ',')}°`;

function ageMinutes(naive?: string): number | null {
  if (!naive) return null;
  const a = Date.parse(naive + 'Z');
  const b = Date.parse(nowRomeNaive() + 'Z');
  return Number.isFinite(a) && Number.isFinite(b) ? Math.round((b - a) / 60000) : null;
}

function timeLabel(live?: DolinaSite): string {
  if (!live?.time) return '';
  const age = ageMinutes(live.time);
  return `${live.time.slice(8, 10)}/${live.time.slice(5, 7)} ore ${live.time.slice(11, 16)}${age !== null && age > 60 ? ' · dato non recente' : ''}`;
}

function liveOf(site: DolinaMapSite, data?: DolineData): DolinaSite | undefined {
  return data?.sites.find((s) => s.id === site.liveId);
}

const hasValue = (s?: DolinaSite) => !!s && !s.unreachable && typeof s.temperature === 'number';

/** Sottosezione: una riga con il titolo, poi schede nello stesso stile delle centraline. Il dettaglio si apre da pulsante. */
export function DolineSection({ doline }: { doline?: DolineData }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const open = DOLINE_MAP_SITES.find((s) => s.id === openId) ?? null;
  const openLive = open ? liveOf(open, doline) : undefined;

  const bottom = hasValue(liveOf(DOLINE_MAP_SITES[0], doline)) ? (liveOf(DOLINE_MAP_SITES[0], doline)!.temperature as number) : null;
  const slope = hasValue(liveOf(DOLINE_MAP_SITES[1], doline)) ? (liveOf(DOLINE_MAP_SITES[1], doline)!.temperature as number) : null;
  const inversion = bottom !== null && slope !== null ? slope - bottom : null;

  return (
    <section id="doline" className="space-y-4">
      <div className="flex items-center gap-3" role="separator" aria-label="Dati Alta Montagna - Doline">
        <div className="h-px flex-1 bg-border" />
        <h2 className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Dati Alta Montagna - Doline</h2>
        <div className="h-px flex-1 bg-border" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {DOLINE_MAP_SITES.filter((s) => !s.mapOnly).map((site) => {
          const live = liveOf(site, doline);
          const ok = hasValue(live);
          return (
            <Card key={site.id} className="overflow-hidden">
              <CardContent className="space-y-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <Snowflake className="h-4 w-4 text-info" />
                      <h3 className="truncate text-sm font-bold">{site.name}</h3>
                    </div>
                    <div className="mt-0.5 flex items-center gap-1 text-[11px] text-muted-foreground">
                      <Mountain className="h-3 w-3" />
                      <span>{site.altitude} m</span>
                    </div>
                  </div>
                  <div className="flex-shrink-0 text-right">
                    <p className="font-mono text-2xl font-bold leading-none">{ok ? fmtT(live!.temperature as number) : '—'}</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">{ok ? timeLabel(live) : 'non disponibile'}</p>
                    {!ok && live?.error && <p className="mt-0.5 max-w-[9rem] truncate text-[10px] text-muted-foreground" title={live.error}>{live.error}</p>}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div className="flex items-center gap-1 rounded-md bg-muted px-2 py-1.5">
                    <Droplets className="h-3 w-3 text-info" />
                    <span className="font-mono font-medium">{ok && typeof live!.humidity === 'number' ? `${live!.humidity}%` : '—'}</span>
                  </div>
                  <div className="col-span-2 flex items-center gap-1 rounded-md bg-muted px-2 py-1.5 text-muted-foreground">
                    <span className="truncate text-[11px]">Sito freddo (dolina)</span>
                  </div>
                </div>

                {ok && typeof live!.tMin === 'number' && typeof live!.tMax === 'number' && (
                  <div className="flex items-center justify-between border-t pt-2 text-[11px] text-muted-foreground">
                    <span>Min <span className="font-mono font-medium text-info">{fmtT(live!.tMin)}</span></span>
                    <span>Max <span className="font-mono font-medium text-destructive">{fmtT(live!.tMax)}</span></span>
                  </div>
                )}

                <Button variant="outline" size="sm" className="w-full text-xs" onClick={() => setOpenId(site.id)}>
                  Vedi dettaglio dati
                  <ArrowRight className="ml-1 h-3 w-3" />
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Dialog open={!!open} onOpenChange={(v) => !v && setOpenId(null)}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          {open && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <Snowflake className="h-4 w-4 text-info" />
                  {open.name}
                </DialogTitle>
                <DialogDescription>{open.altitude} m · sito freddo delle Pale di San Martino</DialogDescription>
              </DialogHeader>

              {hasValue(openLive) ? (
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-lg bg-muted/50 p-3 text-center">
                    <p className="mb-1 text-xs font-medium text-muted-foreground">Temperatura</p>
                    <p className="font-mono text-3xl font-bold">{fmtT(openLive!.temperature as number)}</p>
                  </div>
                  <div className="rounded-lg bg-muted/50 p-3 text-center">
                    <p className="mb-1 text-xs font-medium text-muted-foreground">Umidità</p>
                    <p className="font-mono text-3xl font-bold">{typeof openLive!.humidity === 'number' ? `${openLive!.humidity}%` : '—'}</p>
                  </div>
                  {typeof openLive!.tMin === 'number' && typeof openLive!.tMax === 'number' && (
                    <>
                      <div className="rounded-lg bg-muted/50 p-3 text-center">
                        <p className="mb-1 text-xs font-medium text-muted-foreground">Minima del giorno</p>
                        <p className="font-mono text-xl font-bold text-info">{fmtT(openLive!.tMin)}</p>
                      </div>
                      <div className="rounded-lg bg-muted/50 p-3 text-center">
                        <p className="mb-1 text-xs font-medium text-muted-foreground">Massima del giorno</p>
                        <p className="font-mono text-xl font-bold text-destructive">{fmtT(openLive!.tMax)}</p>
                      </div>
                    </>
                  )}
                  <p className="col-span-2 text-xs text-muted-foreground">Ultimo dato: {timeLabel(openLive)}</p>
                </div>
              ) : (
                <p className="rounded-lg border border-warning/30 bg-warning/5 p-3 text-sm text-muted-foreground">
                  Il dato in diretta di questo sensore non è al momento disponibile{openLive?.error ? ` (${openLive.error})` : ''}.
                  Puoi consultarlo sulla pagina ufficiale.
                </p>
              )}

              {inversion !== null && inversion >= 2 && (
                <p className="rounded-lg bg-info/10 p-3 text-sm">
                  Il fondo è <strong>{inversion.toFixed(1).replace('.', ',')} °C</strong> più freddo del pendio: è l'inversione termica
                  che rende le doline così fredde.
                </p>
              )}

              <p className="text-[11px] text-muted-foreground">
                Dati di ODV MeteoTriveneto, non verificati.{' '}
                <a href={openLive?.sourceUrl ?? doline?.pageUrl ?? 'https://doline.meteotriveneto.it/monitoraggiofradusta/'} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-primary hover:underline">
                  Pagina del sensore<ExternalLink className="h-3 w-3" />
                </a>
              </p>

              {open.webcamId && (() => {
                const cam = allWebcams.find((c) => c.id === open.webcamId);
                return cam ? (
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold text-muted-foreground">Webcam del rifugio</p>
                    <WebcamCard webcam={cam} />
                    <p className="text-[10px] text-muted-foreground">Il rifugio è aperto soprattutto in estate: fuori stagione l'immagine può non aggiornarsi.</p>
                  </div>
                ) : null;
              })()}

              <DolinaInfoCard />
            </>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
