import { Mountain, ExternalLink, TrendingDown, TrendingUp, Minus } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { AvalancheBulletin, AvalancheRegion } from '@/hooks/useLiveWeatherData';

// Scala europea del pericolo valanghe
const LEVELS: Record<string, { n: number; label: string; bg: string; fg: string }> = {
  low: { n: 1, label: 'Debole', bg: '#5BAD3C', fg: '#fff' },
  moderate: { n: 2, label: 'Moderato', bg: '#FFE600', fg: '#000' },
  considerable: { n: 3, label: 'Marcato', bg: '#FF9900', fg: '#000' },
  high: { n: 4, label: 'Forte', bg: '#E8261C', fg: '#fff' },
  very_high: { n: 5, label: 'Molto forte', bg: '#1a1a1a', fg: '#fff' },
};

const PROBLEMS: Record<string, string> = {
  new_snow: 'Neve fresca',
  wind_slab: 'Lastroni da vento',
  persistent_weak_layers: 'Strati deboli persistenti',
  wet_snow: 'Neve bagnata',
  gliding_snow: 'Slittamenti di neve',
  cornices: 'Cornici',
  no_distinct_avalanche_problem: 'Nessun problema specifico',
};

const TENDENCY: Record<string, { label: string; icon: typeof Minus }> = {
  increasing: { label: 'in aumento', icon: TrendingUp },
  steady: { label: 'stabile', icon: Minus },
  decreasing: { label: 'in diminuzione', icon: TrendingDown },
};

function elevText(lo: string | null, up: string | null): string {
  if (lo && up) return `${lo}-${up} m`;
  if (lo) return `sopra ${lo} m`;
  if (up) return `sotto ${up} m`;
  return '';
}

function Badge({ level }: { level: string }) {
  const l = LEVELS[level];
  if (!l) return <span className="rounded px-2 py-0.5 text-xs text-muted-foreground">Non valutato</span>;
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-bold" style={{ background: l.bg, color: l.fg }}>
      <span className="text-sm">{l.n}</span>{l.label}
    </span>
  );
}

function Region({ r }: { r: AvalancheRegion }) {
  const tend = r.tendency ? TENDENCY[r.tendency] : undefined;
  return (
    <div className="space-y-2 rounded-lg border p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-semibold">{r.name}</span>
        {tend && (
          <span className="ml-auto inline-flex items-center gap-1 text-[11px] text-muted-foreground">
            <tend.icon className="h-3 w-3" /> Tendenza {tend.label}
          </span>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        {r.ratings.map((x, i) => (
          <div key={i} className="flex items-center gap-1.5">
            <Badge level={x.level} />
            {elevText(x.lowerBound, x.upperBound) && <span className="text-[11px] text-muted-foreground">{elevText(x.lowerBound, x.upperBound)}</span>}
          </div>
        ))}
      </div>
      {r.problems.length > 0 && (
        <ul className="space-y-0.5 text-xs text-muted-foreground">
          {r.problems.map((p, i) => (
            <li key={i}>
              <span className="font-medium text-foreground">{PROBLEMS[p.type] ?? p.type.replace(/_/g, ' ')}</span>
              {[elevText(p.lowerBound, p.upperBound), p.aspects.length ? `esposizioni ${p.aspects.join(' ')}` : ''].filter(Boolean).length > 0 &&
                ` · ${[elevText(p.lowerBound, p.upperBound), p.aspects.length ? `esposizioni ${p.aspects.join(' ')}` : ''].filter(Boolean).join(' · ')}`}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function fmtDay(iso?: string): string {
  if (!iso) return '';
  const d = new Date(`${iso}T12:00:00Z`);
  return d.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
}

export function AvalancheCard({ bulletin, loading }: { bulletin?: AvalancheBulletin; loading?: boolean }) {
  if (loading && !bulletin) return null;
  if (!bulletin || bulletin.status === 'unavailable') return null;

  return (
    <Card className="border-l-4 border-l-primary">
      <CardHeader className="pb-2">
        <CardTitle className="flex flex-wrap items-center gap-2 text-base">
          <Mountain className="h-4 w-4 text-primary" />
          Bollettino valanghe
          {bulletin.status === 'ok' && bulletin.date && (
            <span className="text-xs font-normal capitalize text-muted-foreground">{fmtDay(bulletin.date)}</span>
          )}
          <a href={bulletin.sourceUrl} target="_blank" rel="noopener noreferrer" className="ml-auto text-muted-foreground hover:text-primary" aria-label="Apri il bollettino ufficiale">
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {bulletin.status === 'ok' ? (
          <div className="grid gap-3 md:grid-cols-2">
            {bulletin.regions.map((r) => <Region key={r.id} r={r} />)}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            Il bollettino Euregio per questa stagione non è ancora stato pubblicato (o non è disponibile). Appena esce compare qui.
          </p>
        )}
        <p className="text-[11px] text-muted-foreground">
          Fonte: Bollettino valanghe Euregio, AINEVA Trentino. Per testi, esposizioni e dettagli consulta sempre il{' '}
          <a href={bulletin.sourceUrl} target="_blank" rel="noopener noreferrer" className="font-medium text-primary hover:underline">bollettino ufficiale</a>.
        </p>
      </CardContent>
    </Card>
  );
}
