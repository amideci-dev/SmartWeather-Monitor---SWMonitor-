import { useState } from 'react';
import { ChevronDown, ExternalLink, Snowflake } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DolineData } from '@/hooks/useLiveWeatherData';
import { nowRomeNaive } from '@/lib/localForecast';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';

const LINKS = [
  { href: 'https://doline.meteotriveneto.it/pale/', label: 'Pale di San Martino: tutti i siti freddi' },
  { href: 'https://doline.meteotriveneto.it/monitoraggiofradusta/', label: 'Monitoraggio di Busa Fradusta' },
];

const ROLE_LABEL: Record<string, string> = { fondo: 'Fondo', pendio: 'Pendio', sella: 'Sella' };

const fmtT = (v: number) => `${v.toFixed(1).replace('.', ',')} °C`;

function ageMinutes(naive?: string): number | null {
  if (!naive) return null;
  const a = Date.parse(naive + 'Z');
  const b = Date.parse(nowRomeNaive() + 'Z');
  return Number.isFinite(a) && Number.isFinite(b) ? Math.round((b - a) / 60000) : null;
}

function LiveSites({ data }: { data: DolineData }) {
  const sites = data.sites.filter((s) => !s.unreachable && typeof s.temperature === 'number');
  if (!sites.length) return null;
  const bottom = sites.find((s) => s.role === 'fondo');
  const slope = sites.find((s) => s.role === 'pendio');
  const diff = bottom && slope ? (slope.temperature as number) - (bottom.temperature as number) : null;
  return (
    <div className="space-y-2 rounded-lg bg-background/70 p-3">
      <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Busa Fradusta, adesso</div>
      <div className="grid grid-cols-3 gap-2">
        {sites.map((s) => {
          const age = ageMinutes(s.time);
          const stale = age !== null && age > 60;
          return (
            <div key={s.id} className="rounded-md border p-2 text-center">
              <div className="text-[11px] text-muted-foreground">{ROLE_LABEL[s.role] ?? s.name}</div>
              <div className="text-lg font-bold tabular-nums">{fmtT(s.temperature as number)}</div>
              {typeof s.humidity === 'number' && <div className="text-[11px] text-muted-foreground">{s.humidity}% umidità</div>}
              <div className={`text-[10px] ${stale ? 'text-warning' : 'text-muted-foreground'}`}>
                {s.time ? `${s.time.slice(11, 16)}${stale ? ' (dato non recente)' : ''}` : ''}
              </div>
            </div>
          );
        })}
      </div>
      {diff !== null && diff >= 2 && (
        <p className="text-xs text-muted-foreground">
          Il fondo è <strong>{diff.toFixed(1).replace('.', ',')} °C</strong> più freddo del pendio: è l'inversione termica
          di cui si parla qui sotto.
        </p>
      )}
      <p className="text-[11px] text-muted-foreground">
        Dati di ODV MeteoTriveneto, non verificati.{' '}
        <a href={data.pageUrl} target="_blank" rel="noopener noreferrer" className="font-medium text-primary hover:underline">
          Pagina ufficiale
        </a>
      </p>
    </div>
  );
}

/** Riquadro divulgativo sulle doline delle Pale di San Martino (stazioni Fradusta e Rosetta). */
export function DolinaInfoCard({ doline }: { doline?: DolineData } = {}) {
  const [open, setOpen] = useState(false);

  return (
    <Card className="border-l-4 border-l-info bg-info/5">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <Snowflake className="h-4 w-4 text-info" />
          Le doline più fredde d'Italia
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm leading-relaxed">
        <p>
          Sull'altopiano delle Pale di San Martino ci sono conche carsiche chiuse, le <strong>doline</strong> (da queste
          parti <em>buse</em>), a circa 2500-2650 m. Nelle notti serene e senza vento qui si misurano temperature molto
          più basse che nelle zone vicine alla stessa quota.
        </p>
        {doline && <LiveSites data={doline} />}
        <p className="rounded-lg bg-background/70 p-3">
          <span className="font-semibold">Record italiano:</span> −50,6 °C il 7 gennaio 2022 a Busa Riviera (2634 m).
          Il primato precedente era −49,6 °C, a Busa Fradusta Nord il 10 febbraio 2013.
        </p>

        <Collapsible open={open} onOpenChange={setOpen}>
          <CollapsibleTrigger asChild>
            <button className="flex items-center gap-1 text-xs font-semibold text-primary hover:underline">
              Perché fa così freddo
              <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
            </button>
          </CollapsibleTrigger>
          <CollapsibleContent className="space-y-2 pt-2 text-[13px] text-muted-foreground">
            <p>
              Di notte, con il cielo sereno, il suolo si raffredda perché perde calore verso lo spazio. L'aria a contatto
              con la neve diventa fredda e più pesante: scivola lungo i versanti e si accumula sul fondo della conca, come
              acqua in una ciotola. Si forma un «lago d'aria fredda» con un'inversione termica: il fondo è molto più freddo
              del pendio e della sella sopra di lui.
            </p>
            <p>
              Se c'è vento, l'aria si rimescola e l'effetto sparisce. Quando il lago si riempie, l'aria fredda può uscire
              dalla conca attraverso la sella più bassa del bordo, detta «di outflow». Per questo alla Busa Fradusta ci sono
              sensori sul fondo, sul pendio e sulla sella: confrontandoli si vede l'inversione.
            </p>
            <p>
              Le misure fanno parte di un progetto di monitoraggio di ODV MeteoTriveneto con ARPAV Centro Valanghe,
              CNR-ISAC e Parco Paneveggio Pale di San Martino. In caso di perdita di collegamento i sensori ripetono
              l'ultimo dato, quindi i minimi possono essere anche più bassi di quelli registrati.
            </p>
          </CollapsibleContent>
        </Collapsible>

        <div className="flex flex-wrap gap-x-4 gap-y-1 border-t pt-3 text-xs">
          {LINKS.map((l) => (
            <a key={l.href} href={l.href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-primary hover:underline">
              {l.label}<ExternalLink className="h-3 w-3" />
            </a>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
