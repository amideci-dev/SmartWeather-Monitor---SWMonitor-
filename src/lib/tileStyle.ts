import { CloudRain, Droplets, Gauge, LucideIcon, Mountain, Snowflake, Sun, Thermometer, ThermometerSnowflake, ThermometerSun, Waves, Wind } from 'lucide-react';

/** Icone (lucide, a tratto, tutte nello stesso stile) e colori dei riquadri del Briefing: gli stessi toni usati nelle schede stazione. */
export interface TileStyle { icon: LucideIcon; text: string; border: string; hex: string }

const COLD: TileStyle = { icon: ThermometerSnowflake, text: 'text-info', border: 'border-l-info', hex: '#38bdf8' };
const HOT: TileStyle = { icon: ThermometerSun, text: 'text-destructive', border: 'border-l-destructive', hex: '#f87171' };

const STYLES: Record<string, TileStyle> = {
  'Minima oggi': COLD,
  'Massima oggi': HOT,
  'Più fredda': COLD,
  'Più calda': HOT,
  'Media stazioni': { icon: Thermometer, text: 'text-foreground', border: 'border-l-primary', hex: '#ffffff' },
  'Vento': { icon: Wind, text: 'text-teal-500', border: 'border-l-teal-500', hex: '#2dd4bf' },
  'Raffica max oggi': { icon: Wind, text: 'text-warning', border: 'border-l-warning', hex: '#fbbf24' },
  'Pioggia oggi': { icon: CloudRain, text: 'text-info', border: 'border-l-info', hex: '#38bdf8' },
  'Neve al suolo': { icon: Snowflake, text: 'text-cyan-400', border: 'border-l-cyan-400', hex: '#67e8f9' },
  'Dolina più fredda': { icon: Mountain, text: 'text-info', border: 'border-l-info', hex: '#38bdf8' },
  'Idrometri (media)': { icon: Waves, text: 'text-info', border: 'border-l-info', hex: '#38bdf8' },
  'Pressione': { icon: Gauge, text: 'text-indigo-400', border: 'border-l-indigo-400', hex: '#a5b4fc' },
  'Punto di rugiada': { icon: Droplets, text: 'text-info', border: 'border-l-info', hex: '#38bdf8' },
  'Radiazione solare': { icon: Sun, text: 'text-warning', border: 'border-l-warning', hex: '#fbbf24' },
  'Temperatura percepita': { icon: Thermometer, text: 'text-orange-400', border: 'border-l-orange-400', hex: '#fb923c' },
};

export function tileStyle(title: string): TileStyle | null {
  return STYLES[title] ?? null;
}
