import { useCallback, useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { LiveAlert } from '@/data/mockAlert';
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

async function fetchLiveData(): Promise<LiveWeatherResponse> {
  const url = import.meta.env.VITE_API_URL;

  // Produzione (Cloudflare Pages): collector sul NAS
  if (url) {
    const sep = url.includes('?') ? '&' : '?';
    const res = await fetch(`${url}${sep}t=${Date.now()}`, { signal: AbortSignal.timeout(30000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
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
    try {
      if (url) {
        const sep = url.includes('?') ? '&' : '?';
        await fetch(`${url}${sep}refresh=1&t=${Date.now()}`, { signal: AbortSignal.timeout(110000) }).catch(() => undefined);
      }
      await qc.invalidateQueries({ queryKey: ['live-weather-data'] });
      await qc.invalidateQueries({ queryKey: ['ensemble-forecast'] });
    } finally { setBusy(false); }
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
    const sep = url.includes('?') ? '&' : '?';
    fetch(`${url}${sep}refresh=1&t=${Date.now()}`, { signal: AbortSignal.timeout(110000) })
      .then(() => qc.invalidateQueries({ queryKey: ['live-weather-data'] }))
      .catch(() => undefined)
      .finally(() => { refreshing = false; });
  }, [stale, qc, query.dataUpdatedAt]);
  return query;
}
