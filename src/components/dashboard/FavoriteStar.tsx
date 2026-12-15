import { Star } from 'lucide-react';
import { usePreferences } from '@/lib/preferences';

/** Stella per mettere una stazione tra i preferiti (una sola: va per prima e si apre all'avvio nel profilo piste). */
export function FavoriteStar({ stationId, className = '' }: { stationId: string; className?: string }) {
  const { prefs, setFavorite } = usePreferences();
  const on = prefs.favorite === stationId;
  return (
    <button
      type="button"
      onClick={() => setFavorite(on ? null : stationId)}
      aria-pressed={on}
      aria-label={on ? 'Togli dai preferiti' : 'Metti tra i preferiti'}
      title={on ? 'Stazione preferita: tocca per toglierla' : 'Metti tra i preferiti: sarà sempre la prima'}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
        on ? 'border-warning/50 bg-warning/15 text-warning' : 'text-muted-foreground hover:bg-muted'
      } ${className}`}
    >
      <Star className={`h-4 w-4 ${on ? 'fill-current' : ''}`} />
      {on ? 'Preferita' : 'Preferita?'}
    </button>
  );
}
