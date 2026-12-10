import { useCallback, useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { LiveAlert } from '@/data/mockAlert';
import { beginCollect, endCollect } from '@/lib/collectState';
import { LocalForecast } from '@/types/localForecast';

export interface DolinaSite {
  id: string;
  name: string;
  role: 'fondo' | 'pendio' | 'sella' | 'altro';
  unreachable?: boolean;
  error?: string;
  time?: string; // ora locale naive "YYYY-MM-DDTHH:mm:ss"
  temperature?: number | null;
  humidity?: number | null;
  tMin?: number | null;
  tMax?: number | null;
  sourceUrl?: string;
}

export interface DolineData {
  pageUrl: string;
  sites: DolinaSite[];
}

export interface AvalancheRegion {
  id: string;
  name: string;
  ratings: { level: string; lowerBound: string | null; upperBound: string | null }[];
  problems: { type: string; aspects: string[]; lowerBound: string | null; upperBound: string | null }[];
  tendency: string | null;
}

export interface AvalancheBulletin {
  status: 'ok' | 'notPublished' | 'unavailable';
  date?: string;
  publishedAt?: string | null;
  validUntil?: string | null;
  regions: AvalancheRegion[];
  sourceUrl: string;
}

interface LiveStationData {
  id: string;
  unreachable: boolean;
  noData?: boolean;
  lastUpdate?: string;
  error?: string;
  weather?: any;
  wind?: any;
}

interface LiveWeatherResponse {
  success: boolean;
  timestamp: string;
  stations: LiveStationData[];
  hydrometers: LiveStationData[];
  snowStations?: any[];
  alert?: LiveAlert;
  localForecasts?: LocalForecast[];
  doline?: DolineData;
  avalanche?: AvalancheBulletin;
  /** il server ha risposto con una copia vecchia: serve chiedere un aggiornamento */
  __stale?: boolean;
  /** secondi impiegati dall'ultima raccolta sul server */
  collectSeconds?: number;
}

/**
 * Alcuni hosting gratuiti (InfinityFree) rispondono, a chi non ha il cookie di controllo, con una pagina HTML che
 * lo imposta via JavaScript. Un fetch non la esegue: la carico in un iframe nascosto (il browser esegue lo script,
 * salva il cookie e ricarica l'indirizzo) e poi riprovo.
 */
let challengePromise: Promise<void> | null = null;
function passChallenge(url: string): Promise<void> {
  if (challengePromise) return challengePromise;
  challengePromise = new Promise<void>((resolve) => {
    const f = document.createElement('iframe');
    f.style.cssText = 'position:fixed;width:0;height:0;border:0;opacity:0;pointer-events:none';
    f.setAttribute('aria-hidden', 'true');
    let loads = 0;
    const done = () => { clearTimeout(t); f.remove(); resolve(); };
    const t = setTimeout(done, 10000);
    f.onload = () => { if (++loads >= 2) done(); };
    f.src = url.split('?')[0];
    document.body.appendChild(f);
  }).finally(() => { setTimeout(() => { challengePromise = null; }, 30000); });
  return challengePromise;
}

async function fetchJsonPassingChallenge(url: string, signalMs: number): Promise<{ res: Response; data: any }> {
  const sep = url.includes('?') ? '&' : '?';
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await fetch(`${url}${sep}t=${Date.now()}`, { signal: AbortSignal.timeout(signalMs) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    try { return { res, data: JSON.parse(text) }; }
    catch {
      if (attempt === 0 && /^\s*<(!doctype|html)/i.test(text)) { await passChallenge(url); continue; }
      throw new Error('il server ha risposto con una pagina di controllo invece dei dati');
    }
  }
  throw new Error('risposta non valida');
}

async function fetchLiveData(): Promise<LiveWeatherResponse> {
  const url = import.meta.env.VITE_API_URL;

  // Produzione (Cloudflare Pages): collector sul NAS
  if (url) {
    const { res, data } = await fetchJsonPassingChallenge(url, 30000);
    if (!data?.success) throw new Error(data?.error || 'Unknown error');
    if (res.headers.get('X-SWM-Stale')) data.__stale = true;
    return data;
  }

  // Anteprima Lovable (VITE_API_URL non impostata): funzione Supabase come prima
  const { data, error } = await supabase.functions.invoke('fetch-weather-data');
  if (error) throw new Error(error.message);
  if (!data?.success) throw new Error(data?.error || 'Unknown error');
  return data;
}

/** Tasto "aggiorna": fa ripartire la raccolta sul server e resta in attesa finché non è finita. */
export function useManualRefresh() {
  const qc = useQueryClient();
  const [isRefreshing, setBusy] = useState(false);
  const refresh = useCallback(async () => {
    const url = import.meta.env.VITE_API_URL;
    setBusy(true);
    beginCollect(true);
    try {
      if (url) {
        await fetchJsonPassingChallenge(`${url}${url.includes('?') ? '&' : '?'}refresh=1`, 110000).catch(() => undefined);
      }
      await qc.invalidateQueries({ queryKey: ['live-weather-data'] });
      await qc.invalidateQueries({ queryKey: ['ensemble-forecast'] });
    } finally { setBusy(false); endCollect(); }
  }, [qc]);
  return { refresh, isRefreshing };
}

let refreshing = false;
let lastTry = 0;

export function useLiveWeatherData() {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ['live-weather-data'],
    queryFn: fetchLiveData,
    refetchInterval: 5 * 60 * 1000, // Refresh every 5 minutes
    staleTime: 2 * 60 * 1000, // Consider data stale after 2 minutes
    retry: 2,
  });
  // Copia del server vecchia: chiedo la raccolta con una richiesta dedicata e poi rileggo i dati
  const stale = !!query.data?.__stale;
  useEffect(() => {
    const url = import.meta.env.VITE_API_URL;
    if (!stale || !url || refreshing || Date.now() - lastTry < 180_000) return;
    refreshing = true; lastTry = Date.now();
    beginCollect(false);
    fetchJsonPassingChallenge(`${url}${url.includes('?') ? '&' : '?'}refresh=1`, 110000)
      .then(() => qc.invalidateQueries({ queryKey: ['live-weather-data'] }))
      .catch(() => undefined)
      .finally(() => { refreshing = false; endCollect(); });
  }, [stale, qc, query.dataUpdatedAt]);
  return query;
}
