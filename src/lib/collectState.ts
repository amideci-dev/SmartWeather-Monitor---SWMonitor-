import { useSyncExternalStore } from 'react';

/** Stato condiviso "raccolta dati in corso" (tasto Aggiorna o copia vecchia sul server). */
export interface CollectState { collecting: boolean; blocking: boolean; startedAt: number }

let state: CollectState = { collecting: false, blocking: false, startedAt: 0 };
const listeners = new Set<() => void>();
const emit = (s: CollectState) => { state = s; listeners.forEach((l) => l()); };

/** blocking = overlay a tutto schermo (richiesta dell'utente); altrimenti solo una scheda discreta. */
export function beginCollect(blocking: boolean) {
  emit({ collecting: true, blocking: blocking || (state.collecting && state.blocking), startedAt: state.collecting ? state.startedAt : Date.now() });
}
export function endCollect() { emit({ collecting: false, blocking: false, startedAt: 0 }); }

export function useCollectState(): CollectState {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => { listeners.delete(l); }; },
    () => state,
    () => state,
  );
}
