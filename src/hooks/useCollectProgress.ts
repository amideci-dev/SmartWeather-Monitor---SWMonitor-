import { useEffect, useState } from 'react';

export interface CollectProgress { running: boolean; keys: string[]; done: string[]; expected: number }

/** Legge l'avanzamento della raccolta dal server (una volta al secondo) finché `active` è vero. */
export function useCollectProgress(active: boolean): CollectProgress | null {
  const [p, setP] = useState<CollectProgress | null>(null);
  useEffect(() => {
    const url = import.meta.env.VITE_API_URL;
    if (!active || !url) { setP(null); return; }
    let stop = false;
    const sep = url.includes('?') ? '&' : '?';
    const tick = async () => {
      try {
        const res = await fetch(`${url}${sep}progress=1&t=${Date.now()}`, { signal: AbortSignal.timeout(5000) });
        const j = await res.json();
        if (!stop && j && Array.isArray(j.keys)) setP({ running: !!j.running, keys: j.keys, done: j.done ?? [], expected: Number(j.expected) || 25 });
      } catch { /* senza avanzamento resta il timer stimato */ }
    };
    void tick();
    const id = setInterval(tick, 1000);
    return () => { stop = true; clearInterval(id); };
  }, [active]);
  return p;
}
