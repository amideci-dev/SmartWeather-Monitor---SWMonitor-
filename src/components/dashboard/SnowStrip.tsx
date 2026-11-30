import { useState } from 'react';
import { Mountain } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { SnowStation } from '@/types/weather';
import { SnowCard } from './SnowCard';

const ORDER = ['snow-sanmartino', 'snow-passorolle', 'snow-arpavpale'];
const SHORT: Record<string, string> = { 'snow-sanmartino': 'San Martino', 'snow-passorolle': 'Passo Rolle', 'snow-arpavpale': 'Altopiano delle Pale - ARPAV' };

function summary(s: SnowStation): { depth: string; line: string; extra: string | null } {
  if (s.noData || s.currentDepth == null) {
    return { depth: '—', line: s.unavailable ? 'dato non disponibile' : 'nessun rilievo', extra: null };
  }
  if (s.kind === 'nivometro') {
    const series = s.series ?? [];
    const last = series[series.length - 1];
    const ref = last ? series.find((r) => Date.parse(`${r.time}Z`) >= Date.parse(`${last.time}Z`) - 24 * 3600_000) : undefined;
    const d = last && ref ? Math.round(last.hs - ref.hs) : null;
    return {
      depth: String(Math.round(s.currentDepth)),
      line: `nivometro · ${s.lastUpdate.replace(' ore ', ' ').slice(0, 16)}`,
      extra: d === null ? null : d === 0 ? 'stabile in 24 h' : `${d > 0 ? '+' : '−'}${Math.abs(d)} cm in 24 h`,
    };
  }
  const last = s.history[s.history.length - 1];
  const fresh = last?.hn != null && last.hn > 0 ? `+${last.hn} cm fresca` : null;
  return { depth: String(Math.round(s.currentDepth)), line: `campo neve · ${s.lastUpdate}`, extra: fresh };
}

/** I nivometri in un'unica riga: una tessera per stazione, il dettaglio (con grafico) si apre al tocco. */
export function SnowStrip({ stations }: { stations: SnowStation[] }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const list = ORDER.map((id) => stations.find((s) => s.id === id)).filter((s): s is SnowStation => !!s);
  const open = list.find((s) => s.id === openId) ?? null;

  return (
    <>
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        {list.map((s) => {
          const x = summary(s);
          const ok = x.depth !== '—';
          return (
            <button
              key={s.id}
              onClick={() => setOpenId(s.id)}
              className="min-w-0 rounded-xl border bg-card p-2.5 text-left transition-colors hover:bg-muted/50 sm:p-3"
            >
              <p className="min-h-[2rem] text-[11px] font-semibold leading-tight sm:text-xs">{SHORT[s.id] ?? s.name}</p>
              <p className="flex items-center gap-1 text-[10px] text-muted-foreground"><Mountain className="h-3 w-3 shrink-0" />{s.altitude} m</p>
              <p className={`mt-1 font-mono text-2xl font-black leading-none sm:text-3xl ${ok ? 'text-info' : 'text-muted-foreground'}`}>
                {x.depth}{ok && <span className="ml-0.5 text-xs font-medium text-muted-foreground">cm</span>}
              </p>
              <p className="mt-1 truncate text-[10px] text-muted-foreground">{x.line}</p>
              {x.extra && <p className="truncate text-[10px] font-medium text-info">{x.extra}</p>}
            </button>
          );
        })}
      </div>

      <Dialog open={!!open} onOpenChange={(v) => !v && setOpenId(null)}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="sr-only">{open?.name}</DialogTitle>
            <DialogDescription className="sr-only">Dettaglio neve al suolo</DialogDescription>
          </DialogHeader>
          {open && <SnowCard data={open} />}
        </DialogContent>
      </Dialog>
    </>
  );
}
