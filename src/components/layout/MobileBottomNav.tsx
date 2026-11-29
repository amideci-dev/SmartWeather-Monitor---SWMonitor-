import { Activity, ClipboardList, CloudSun, Map, SlidersHorizontal } from 'lucide-react';

export type MobileView = 'situazione' | 'previsioni' | 'briefing';

interface Props {
  activeView: MobileView;
  onView: (view: MobileView) => void;
  onMap: () => void;
  onProfile: () => void;
}

/** Barra di navigazione in basso, solo su telefono. */
export function MobileBottomNav({ activeView, onView, onMap, onProfile }: Props) {
  const item = (active: boolean) =>
    `flex flex-1 flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium transition-colors ${
      active ? 'text-primary' : 'text-muted-foreground'
    }`;
  return (
    <nav
      data-tour="views-mobile"
      className="fixed inset-x-0 bottom-0 z-[140] flex border-t bg-card/95 backdrop-blur-md md:hidden"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      aria-label="Navigazione principale"
    >
      <button className={item(activeView === 'situazione')} onClick={() => onView('situazione')}>
        <Activity className="h-5 w-5" />Situazione
      </button>
      <button className={item(activeView === 'previsioni')} onClick={() => onView('previsioni')}>
        <CloudSun className="h-5 w-5" />Previsioni
      </button>
      <button className={item(activeView === 'briefing')} onClick={() => onView('briefing')}>
        <ClipboardList className="h-5 w-5" />Briefing
      </button>
      <button data-tour="map-btn" className={item(false)} onClick={onMap}>
        <Map className="h-5 w-5" />Mappa
      </button>
      <button data-tour="profile-btn" className={item(false)} onClick={onProfile}>
        <SlidersHorizontal className="h-5 w-5" />Profilo
      </button>
    </nav>
  );
}
