import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { Button } from '@/components/ui/button';

export type TourView = 'situazione' | 'previsioni' | 'briefing';

interface Step {
  title: string;
  text: string;
  view?: TourView;
  /** valori di data-tour da cercare, nell'ordine; si usa il primo visibile */
  targets?: string[];
  emoji: string;
}

const STEPS: Step[] = [
  {
    emoji: '👋', title: 'Benvenuto su SWMonitor',
    text: 'Raccoglie in un solo posto i dati delle stazioni meteo, degli idrometri e dei nivometri tra San Martino, Passo Rolle e le Pale. Ti mostro in un minuto dove trovare le cose. Puoi saltare la guida quando vuoi.',
  },
  {
    emoji: '🧭', title: 'Le tre viste', view: 'situazione', targets: ['views-mobile', 'views'],
    text: 'Situazione: i dati misurati adesso. Previsioni: i modelli per i prossimi giorni. Briefing: il riassunto di San Martino, pronto da condividere.',
  },
  {
    emoji: '📍', title: 'Salta tra le sezioni', view: 'situazione', targets: ['sections'],
    text: 'Da qui vai direttamente a Innevamento, Stazioni, Webcam, Idrometri, Nivometri, Valanghe. Le doline di alta montagna si trovano subito sotto le stazioni.',
  },
  {
    emoji: '📊', title: 'Le stazioni', view: 'situazione', targets: ['stations'],
    text: 'Ogni scheda mostra temperatura, umidità e vento. Toccane una per il dettaglio completo: pioggia, raffiche, bulbo umido e la fonte dei dati. Se una stazione non risponde, lo vedi subito.',
  },
  {
    emoji: '🗺️', title: 'Mappa, radar e fulmini', view: 'situazione', targets: ['map', 'map-btn'],
    text: 'Le stazioni sulla mappa, il radar delle precipitazioni della Protezione Civile e la mappa dei fulmini in tempo reale. Toccando un marcatore apri la stazione.',
  },
  {
    emoji: '🔔', title: 'Allerte e aggiornamento', view: 'situazione', targets: ['alerts'],
    text: "L'avviso di Protezione Civile e la campanella con le allerte per vento e idrometri. Il pulsante accanto aggiorna i dati: comunque si rinnovano da soli ogni pochi minuti.",
  },
  {
    emoji: '⚙️', title: 'Profilo e aspetto', view: 'situazione', targets: ['profile', 'profile-btn'],
    text: 'Scegli un profilo (per esempio Piste, con la scheda Innevamento programmato) e il tema chiaro o scuro. Da qui regoli anche le soglie del bulbo umido per la produzione di neve.',
  },
  {
    emoji: '🎿', title: 'Innevamento', view: 'situazione', targets: ['innevamento'],
    text: 'Con il profilo Piste trovi il bulbo umido delle stazioni, la finestra utile a 72 ore e le domande frequenti su soglie e produzione di neve.',
  },
  {
    emoji: '🌤️', title: 'Previsioni', view: 'previsioni', targets: ['forecast'],
    text: 'Previsione ufficiale, accumulo di neve fresca e modelli ensemble, per capire non solo cosa succederà ma anche quanto i modelli sono d\'accordo.',
  },
  {
    emoji: '📋', title: 'Briefing e storia', view: 'briefing', targets: ['briefing-actions'],
    text: 'Il riepilogo centrato su San Martino si genera da solo. Con «Genera ora» lo aggiorni, con «Storia» crei l\'immagine da condividere sui social.',
  },
  {
    emoji: '✅', title: 'Fatto!', view: 'situazione',
    text: 'Puoi rivedere questa guida in qualsiasi momento dal link «Tutorial» in fondo alla pagina. Buona montagna.',
  },
];

const KEY = 'swm-tour-v1';
export const tourSeen = (): boolean => { try { return localStorage.getItem(KEY) === 'done'; } catch { return true; } };
const markSeen = () => { try { localStorage.setItem(KEY, 'done'); } catch { /* ignora */ } };

function findTarget(names?: string[]): HTMLElement | null {
  if (!names) return null;
  for (const n of names) {
    for (const el of Array.from(document.querySelectorAll<HTMLElement>(`[data-tour="${n}"]`))) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) return el;
    }
  }
  return null;
}

interface Props { open: boolean; onClose: () => void; onView: (v: TourView) => void }

export function GuidedTour({ open, onClose, onView }: Props) {
  const [i, setI] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const step = STEPS[i];

  const measure = useCallback(() => {
    const el = findTarget(step.targets);
    setRect(el ? el.getBoundingClientRect() : null);
  }, [step]);

  useEffect(() => { if (open) setI(0); }, [open]);

  // cambio vista, scorrimento verso l'elemento, misura
  useEffect(() => {
    if (!open) return;
    if (step.view) onView(step.view);
    const t1 = setTimeout(() => {
      findTarget(step.targets)?.scrollIntoView({ block: 'center', behavior: 'auto' });
      setTimeout(measure, 60);
    }, 220);
    return () => clearTimeout(t1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, i]);

  useLayoutEffect(() => {
    if (!open) return;
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => { window.removeEventListener('resize', measure); window.removeEventListener('scroll', measure, true); };
  }, [open, measure]);

  if (!open) return null;

  const finish = () => { markSeen(); onClose(); };
  const last = i === STEPS.length - 1;
  const vw = window.innerWidth, vh = window.innerHeight;
  const pad = 6;
  // posizione della scheda: sotto o sopra l'elemento evidenziato; sul telefono sempre in basso
  const mobile = vw < 640;
  const cardW = Math.min(360, vw - 24);
  let cardStyle: React.CSSProperties;
  if (!rect || mobile) {
    cardStyle = mobile
      ? { left: 12, right: 12, bottom: rect && rect.top > vh / 2 ? undefined : 72, top: rect && rect.top > vh / 2 ? 12 : undefined }
      : { left: '50%', top: '50%', transform: 'translate(-50%, -50%)', width: cardW };
  } else {
    const below = rect.bottom + 16 + 220 < vh;
    const left = Math.min(Math.max(12, rect.left + rect.width / 2 - cardW / 2), vw - cardW - 12);
    cardStyle = below ? { left, top: rect.bottom + pad + 12, width: cardW } : { left, bottom: vh - rect.top + pad + 12, width: cardW };
  }

  return (
    <div className="fixed inset-0 z-[600]" role="dialog" aria-modal="true" aria-label="Guida all'uso">
      {rect ? (
        <div
          className="pointer-events-none absolute rounded-xl ring-2 ring-primary transition-all duration-200"
          style={{
            left: rect.left - pad, top: rect.top - pad, width: rect.width + pad * 2, height: rect.height + pad * 2,
            boxShadow: '0 0 0 9999px rgba(0,0,0,0.62)',
          }}
        />
      ) : (
        <div className="absolute inset-0 bg-black/60" />
      )}
      {/* intercetta i tocchi per non attivare la pagina sotto */}
      <div className="absolute inset-0" onClick={(e) => e.stopPropagation()} />

      <div className="absolute rounded-2xl border bg-card p-4 text-card-foreground shadow-2xl" style={cardStyle}>
        <div className="flex items-start gap-3">
          <span className="text-2xl" aria-hidden>{step.emoji}</span>
          <div className="min-w-0">
            <p className="text-sm font-bold">{step.title}</p>
            <p className="mt-1 text-[13px] leading-snug text-muted-foreground">{step.text}</p>
          </div>
        </div>
        <div className="mt-3 flex items-center gap-2">
          <div className="flex gap-1" aria-label={`Passo ${i + 1} di ${STEPS.length}`}>
            {STEPS.map((_, k) => (
              <span key={k} className={`h-1.5 rounded-full transition-all ${k === i ? 'w-4 bg-primary' : 'w-1.5 bg-muted-foreground/30'}`} />
            ))}
          </div>
          <div className="ml-auto flex items-center gap-1.5">
            {!last && <Button variant="ghost" size="sm" className="h-8 px-2 text-xs" onClick={finish}>Salta</Button>}
            {i > 0 && <Button variant="outline" size="sm" className="h-8 px-3 text-xs" onClick={() => setI(i - 1)}>Indietro</Button>}
            <Button size="sm" className="h-8 px-3 text-xs" onClick={() => (last ? finish() : setI(i + 1))}>{last ? 'Inizia' : 'Avanti'}</Button>
          </div>
        </div>
      </div>
    </div>
  );
}
