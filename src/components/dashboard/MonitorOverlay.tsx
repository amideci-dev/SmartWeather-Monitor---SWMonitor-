import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { Board } from '@/lib/board';
import { BoardView } from './BoardView';

/** Visualizzazione Monitor: pagina pulita a schermo intero, solo logo, località, ora e una X a comparsa. */
export function MonitorOverlay({ board, onClose }: { board: Board; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [showX, setShowX] = useState(true);
  const [clock, setClock] = useState(() => new Date());
  const timer = useRef<number>();
  const askedFs = useRef(false);

  const poke = useCallback(() => {
    setShowX(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setShowX(false), 3000);
  }, []);

  useEffect(() => {
    poke();
    const tick = setInterval(() => setClock(new Date()), 15_000);
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); else poke(); };
    window.addEventListener('keydown', key);
    // schermo intero (non sempre disponibile, per esempio su iPhone): in quel caso resta la pagina pulita
    const el = ref.current;
    if (el?.requestFullscreen) { askedFs.current = true; el.requestFullscreen().catch(() => { askedFs.current = false; }); }
    const onFs = () => { if (askedFs.current && !document.fullscreenElement) onClose(); };
    document.addEventListener('fullscreenchange', onFs);
    // evita lo spegnimento dello schermo mentre è esposto
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } };
    const getLock = () => nav.wakeLock?.request('screen').then((l) => { lock = l; }).catch(() => undefined);
    void getLock();
    const vis = () => { if (document.visibilityState === 'visible') void getLock(); };
    document.addEventListener('visibilitychange', vis);
    return () => {
      clearInterval(tick); window.clearTimeout(timer.current);
      window.removeEventListener('keydown', key);
      document.removeEventListener('fullscreenchange', onFs);
      document.removeEventListener('visibilitychange', vis);
      askedFs.current = false;
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
      void lock?.release();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const time = clock.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Rome' });
  const date = clock.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Rome' });

  return createPortal(
    <div
      ref={ref}
      className={`fixed inset-0 z-[700] flex flex-col bg-background px-[3vw] py-[3vh] ${showX ? '' : 'cursor-none'}`}
      onPointerMove={poke}
      onPointerDown={poke}
    >
      <header className="mb-[1.2vh] flex shrink-0 items-center gap-[1.5vh]">
        <img src="/logo-mark.svg" alt="SWMonitor" style={{ height: 'clamp(2rem, 7vh, 5rem)', width: 'clamp(2rem, 7vh, 5rem)' }} />
        <div className="min-w-0">
          <h1 className="truncate font-extrabold leading-tight" style={{ fontSize: 'clamp(1.1rem, 4vh, 3rem)' }}>{board.title}</h1>
          <p className="truncate text-muted-foreground" style={{ fontSize: 'clamp(0.7rem, 1.8vh, 1.3rem)' }}>{board.subtitle}</p>
        </div>
        <div className="ml-auto pr-[6vh] text-right">
          <p className="font-extrabold leading-none tabular-nums" style={{ fontSize: 'clamp(1.4rem, 5vh, 4rem)' }}>{time}</p>
          <p className="capitalize text-muted-foreground" style={{ fontSize: 'clamp(0.7rem, 1.8vh, 1.3rem)' }}>{date}</p>
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto md:overflow-hidden">
        <BoardView board={board} />
      </div>
      <button
        onClick={onClose}
        aria-label="Chiudi Visualizzazione Monitor"
        className={`absolute right-[1.2vw] top-[1.2vh] rounded-full bg-foreground/80 p-2 text-background transition-opacity duration-300 ${showX ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
      >
        <X className="h-5 w-5" />
      </button>
    </div>,
    document.body,
  );
}
