import { DolineData } from '@/hooks/useLiveWeatherData';
import { DolinaInfoCard } from './DolinaInfoCard';

/** Sottosezione leggera: una riga con il titolo in mezzo, poi il riquadro delle doline. */
export function DolineSection({ doline }: { doline?: DolineData }) {
  return (
    <section id="doline" className="space-y-4">
      <div className="flex items-center gap-3" role="separator" aria-label="Dati Alta Montagna - Doline">
        <div className="h-px flex-1 bg-border" />
        <h2 className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Dati Alta Montagna - Doline</h2>
        <div className="h-px flex-1 bg-border" />
      </div>
      <DolinaInfoCard doline={doline} />
    </section>
  );
}
