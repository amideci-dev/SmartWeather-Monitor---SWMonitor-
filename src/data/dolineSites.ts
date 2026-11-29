/**
 * Siti freddi (doline) delle Pale di San Martino, progetto ODV MeteoTriveneto.
 * `lat`/`lng` vanno compilati con la posizione reale del sensore: il marker compare in mappa solo se ci sono.
 */
export interface DolinaMapSite {
  id: string;
  name: string;
  altitude: number;
  lat: number | null;
  lng: number | null;
  /** id del sensore live nel collettore (busa / pendio / sella) */
  liveId?: string;
}

export const DOLINE_MAP_SITES: DolinaMapSite[] = [
  { id: 'fradusta-fondo', name: 'Busa Fradusta - fondo', altitude: 2607, lat: null, lng: null, liveId: 'busa' },
  { id: 'fradusta-pendio', name: 'Busa Fradusta - pendio', altitude: 2611, lat: null, lng: null, liveId: 'pendio' },
  { id: 'fradusta-sella', name: 'Busa Fradusta - sella', altitude: 2611, lat: null, lng: null, liveId: 'sella' },
];
