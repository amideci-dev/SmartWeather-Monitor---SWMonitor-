import { useEffect, useMemo, useState } from 'react';
import { Check, Loader2, X } from 'lucide-react';
import { mockStations } from '@/data/mockStations';
import { useCollectState } from '@/lib/collectState';
import { useCollectProgress } from '@/hooks/useCollectProgress';

const NAMES = new Map(mockStations.map((s) => [s.id, s.name]));

function groupOf(key: string): { id: string; label: string } {
  const m = key.match(/^(html|xml|av|wd|rw):(.+)$/);
  if (m) return { id: m[2], label: NAMES.get(m[2]) ?? m[2] };
  if (key === 'wx' || key === 'wx4') return { id: 'rosetta', label: NAMES.get('rosetta') ?? 'Funivia Rosetta' };
  const w = key.match(/^wu:(.+)$/);
  if (w) return { id: w[1], label: NAMES.get(w[1]) ?? w[1] };
  if (key === 'wu') return { id: 'croderosse', label: NAMES.get('croderosse') ?? 'Crode Rosse' };
  if (key.startsWith('hy:')) return { id: '_hy', label: 'Idrometri' };
  if (key.startsWith('sn:')) return { id: '_sn', label: 'Neve' };
  if (key.startsWith('dl:')) return { id: '_dl', label: 'Doline' };
  if (key.startsWith('fc:')) return { id: '_fc', label: 'Previsioni locali' };
  if (key === 'alert') return { id: '_al', label: 'Allerta meteo' };
  return { id: key, label: key };
}

/** Overlay di caricamento durante la raccolta dei dati, con avanzamento per centralina e conto alla rovescia. */
export function CollectOverlay() {
  const st = useCollectState();
  const p = useCollectProgress(st.collecting);
  const [now, setNow] = useState(Date.now());
  const [hiddenFor, setHiddenFor] = useState(0);

  useEffect(() => {
    if (!st.collecting) return;
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [st.collecting]);

  const groups = useMemo(() => {
    if (!p || !p.running) return []; // a inizio raccolta il file può riferirsi alla raccolta precedente
    const map = new Map<string, { label: string; total: number; done: number }>();
    const doneSet = new Set(p.done);
    for (const k of p.keys) {
      const g = groupOf(k);
      const e = map.get(g.id) ?? { label: g.label, total: 0, done: 0 };
      e.total++; if (doneSet.has(k)) e.done++;
      map.set(g.id, e);
    }
    return [...map.values()];
  }, [p]);

  if (!st.collecting || hiddenFor === st.startedAt) return null;

  const elapsed = Math.max(0, (now - st.startedAt) / 1000);
  const total = p?.keys.length ?? 0;
  const done = p?.done.length ?? 0;
  const live = !!p && p.running && total > 0;
  const est = live && done >= 3 ? (elapsed * total) / done : (p?.expected ?? 25);
  const remaining = Math.round(est - elapsed);
  const pct = live ? Math.min(99, Math.round((done / total) * 100)) : null;

  const body = (
    <div className="w-full max-w-sm rounded-2xl border bg-card p-4 shadow-xl">
      <div className="flex items-center gap-3">
        <Loader2 className="h-6 w-6 shrink-0 animate-spin text-primary" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold leading-tight">Raccolta dati in corso</p>
          <p className="text-xs text-muted-foreground">
            {remaining > 0 ? `Mancano circa ${remaining} s` : 'Ancora qualche secondo…'}
            {live ? ` · ${done} fonti su ${total}` : ''}
          </p>
        </div>
        <button onClick={() => setHiddenFor(st.startedAt)} className="rounded-lg p-1 text-muted-foreground hover:bg-muted" aria-label="Nascondi">
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted">
        <div
          className={`h-full rounded-full bg-primary transition-all duration-500 ${pct == null ? 'w-1/3 animate-pulse' : ''}`}
          style={pct != null ? { width: `${pct}%` } : undefined}
        />
      </div>
      {groups.length > 0 && (
        <ul className="mt-3 grid max-h-52 grid-cols-2 gap-x-3 gap-y-1 overflow-y-auto text-xs">
          {groups.map((g) => (
            <li key={g.label} className="flex items-center gap-1.5 truncate">
              {g.done >= g.total
                ? <Check className="h-3.5 w-3.5 shrink-0 text-green-500" />
                : <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-muted-foreground" />}
              <span className={`truncate ${g.done >= g.total ? '' : 'text-muted-foreground'}`}>{g.label}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );

  return st.blocking ? (
    <div role="status" aria-live="polite" className="fixed inset-0 z-[800] flex items-center justify-center bg-background/75 p-4 backdrop-blur-sm">
      {body}
    </div>
  ) : (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-20 z-[800] flex justify-center px-3 md:bottom-4 md:justify-end">
      <div className="pointer-events-auto w-full max-w-sm">{body}</div>
    </div>
  );
}
