import { useCallback, useSyncExternalStore } from "react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

const isIos = () =>
  /iphone|ipad|ipod/i.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

// Lo stato vive nel modulo: l'evento "beforeinstallprompt" arriva una volta sola e deve restare
// disponibile anche se i componenti si smontano (per esempio andando su Info e tornando indietro).
interface State { deferred: BeforeInstallPromptEvent | null; installed: boolean }
let state: State = { deferred: null, installed: typeof window !== "undefined" && isStandalone() };
const listeners = new Set<() => void>();
const set = (patch: Partial<State>) => { state = { ...state, ...patch }; listeners.forEach((l) => l()); };

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    set({ deferred: e as BeforeInstallPromptEvent });
  });
  window.addEventListener("appinstalled", () => set({ installed: true, deferred: null }));
}

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
const getState = () => state;

/** Gestisce l'installazione come web app (Chrome/Edge/Android) e il caso iOS (istruzioni manuali). */
export function useInstallPrompt() {
  const { deferred, installed } = useSyncExternalStore(subscribe, getState, getState);

  const install = useCallback(async () => {
    if (!state.deferred) return;
    const ev = state.deferred;
    await ev.prompt();
    await ev.userChoice;
    set({ deferred: null });
  }, []);

  const showIosHint = !installed && !deferred && typeof navigator !== "undefined" && isIos();

  return { canInstall: !installed && !!deferred, showIosHint, install };
}
