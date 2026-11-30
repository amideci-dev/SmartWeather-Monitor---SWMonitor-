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
  /** id del sensore live nel collettore (busa / pendio / sella / rosetta / sellamanna / busamanna2) */
  liveId?: string;
  /** solo marker in mappa: il sito non ha un dato in diretta */
  mapOnly?: boolean;
  /** webcam (id in mockWebcams) da mostrare nel dettaglio */
  webcamId?: string;
}

export const DOLINE_MAP_SITES: DolinaMapSite[] = [
  { id: 'fradusta-fondo', name: 'Busa Fradusta - fondo', altitude: 2607, lat: null, lng: null, liveId: 'busa' },
  { id: 'fradusta-pendio', name: 'Busa Fradusta - pendio', altitude: 2611, lat: null, lng: null, liveId: 'pendio' },
  { id: 'fradusta-sella', name: 'Busa Fradusta - sella', altitude: 2611, lat: null, lng: null, liveId: 'sella' },
  { id: 'rosetta-dolina', name: 'Dolina Rosetta', altitude: 2556, lat: null, lng: null, liveId: 'rosetta', webcamId: 'cam-rosetta-rifugio' },
  { id: 'manna-sella', name: 'Sella di Manna', altitude: 2592, lat: 46.262467, lng: 11.858858, liveId: 'sellamanna' },
  { id: 'manna-busa1', name: 'Busa di Manna 1', altitude: 2546, lat: 46.266222, lng: 11.86325, mapOnly: true },
  { id: 'manna-busa2', name: 'Busa di Manna 2', altitude: 2544, lat: null, lng: null, liveId: 'busamanna2' },
];
