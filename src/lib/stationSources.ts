export interface StationSourceInfo {
  provider: string;
  detail: string;
  url?: string;
}

const PM = (slug: string) => `https://www.primierometeo.it/${slug}/`;

/** Da dove arrivano i dati di ogni stazione (mostrato nella scheda stazione). */
export const STATION_SOURCES: Record<string, StationSourceInfo> = {
  colverde: { provider: 'PrimieroMeteo', detail: 'Stazione privata della rete PrimieroMeteo, lettura della pagina pubblica.', url: PM('colverde') },
  puntaces: { provider: 'PrimieroMeteo', detail: 'Stazione privata della rete PrimieroMeteo (Malga Ces), lettura della pagina pubblica.', url: PM('puntaces') },
  colbricon: { provider: 'PrimieroMeteo', detail: 'Stazione privata della rete PrimieroMeteo (Colbricon Express), lettura della pagina pubblica.', url: PM('colbricon') },
  passorolle: { provider: 'PrimieroMeteo', detail: 'Stazione privata della rete PrimieroMeteo (Passo Rolle), lettura della pagina pubblica.', url: PM('passorolle') },
  paradiso: { provider: 'PrimieroMeteo', detail: 'Stazione privata della rete PrimieroMeteo (Cima Paradiso), lettura della pagina pubblica.', url: PM('paradiso') },
  rosetta: { provider: 'MeteoTriveneto', detail: 'Stazione di ODV MeteoTriveneto all\'arrivo della funivia, lettura delle pagine pubbliche.', url: 'https://www.meteotriveneto.it/funivia/' },
  pradellnasse: { provider: 'MeteoTrentino (PAT)', detail: 'Stazione ufficiale della Provincia autonoma di Trento (T0450), dato aperto.', url: 'https://www.meteotrentino.it/' },
  passorollemt: { provider: 'MeteoTrentino (PAT)', detail: 'Stazione ufficiale della Provincia autonoma di Trento (T0103), dato aperto.', url: 'https://www.meteotrentino.it/' },
  passovalles: { provider: 'MeteoTrentino (PAT)', detail: 'Stazione ufficiale della Provincia autonoma di Trento (T0104), dato aperto.', url: 'https://www.meteotrentino.it/' },
  calaita: { provider: 'MeteoTrentino (PAT)', detail: 'Stazione ufficiale della Provincia autonoma di Trento (T0429), dato aperto.', url: 'https://www.meteotrentino.it/' },
  fradusta: { provider: 'MeteoTrentino (PAT)', detail: 'Stazione ufficiale della Provincia autonoma di Trento (T0444), dato aperto.', url: 'https://www.meteotrentino.it/' },
  arpavpale: { provider: 'ARPAV Veneto', detail: 'Stazione nivologica ARPAV n. 641 (Taibon Agordino), feed XML in licenza CC BY 4.0. Dati non validati, medie su 30 minuti, nessuna raffica.', url: 'https://www.arpa.veneto.it/previsioni/it/html/meteo-dati' },
  croderosse: { provider: 'Weather Underground', detail: 'Stazione personale (IPRIMI4) pubblicata su Weather Underground.', url: 'https://www.wunderground.com/dashboard/pws/IPRIMI4' },
};
