export type ProfileId = 'nessuno' | 'piste' | 'protezione-civile' | 'escursionista' | 'generale';
export type SectionId = 'riepilogo' | 'innevamento' | 'idrometri' | 'neve' | 'webcams' | 'eventi';

export interface Profile {
  id: ProfileId;
  label: string;
  description: string;
  /** Stazioni in evidenza; le altre finiscono sotto "Altre stazioni". Vuoto = tutte in evidenza. */
  stations: string[];
  /** Sezioni mostrate, nell'ordine. Vuoto = tutte, nell'ordine di sempre. */
  sections: SectionId[];
}

export const DEFAULT_SECTION_ORDER: SectionId[] = ['riepilogo', 'webcams', 'idrometri', 'neve'];

export const PROFILES: Profile[] = [
  {
    id: 'nessuno',
    label: 'Nessun profilo',
    description: 'Tutti i dati, come sempre',
    stations: [],
    sections: [],
  },
  {
    id: 'piste',
    label: 'Piste e innevamento',
    description: 'Stazioni di pista, bulbo umido, neve al suolo',
    // stazioni dentro le aree sci o a pochi metri da piste e impianti (controllo con OpenStreetMap)
    stations: ['colverde', 'pradellnasse', 'colbricon', 'passorolle', 'passorollemt', 'paradiso', 'puntaces'],
    sections: ['innevamento', 'riepilogo', 'neve', 'webcams'],
  },
  {
    id: 'protezione-civile',
    label: 'Protezione civile',
    description: 'Eventi estremi: pioggia, neve, vento e idrometri',
    stations: [],
    sections: ['eventi', 'idrometri', 'riepilogo', 'neve', 'webcams'],
  },
  {
    id: 'escursionista',
    label: 'Escursionista',
    description: 'Quota, vento e neve in alta quota, webcam',
    stations: ['puntaces', 'rosetta', 'arpavpale', 'passorolle', 'paradiso', 'colbricon', 'fradusta', 'passovalles'],
    sections: ['riepilogo', 'neve', 'webcams'],
  },
  {
    id: 'generale',
    label: 'Generale',
    description: 'Tutto, con le schede più compatte',
    stations: [],
    sections: ['riepilogo', 'neve', 'idrometri', 'webcams'],
  },
];

export const getProfile = (id: ProfileId): Profile => PROFILES.find((p) => p.id === id) ?? PROFILES[0];
