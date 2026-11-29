import { useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useInstallPrompt } from '@/hooks/useInstallPrompt';

const KEY = 'swm-install-prompt-v1';
const SNOOZE_DAYS = 30;

const wasDismissed = (): boolean => {
  try {
    const t = Number(localStorage.getItem(KEY));
    return Number.isFinite(t) && t > 0 && Date.now() - t < SNOOZE_DAYS * 86_400_000;
  } catch {
    return false;
  }
};
const remember = () => { try { localStorage.setItem(KEY, String(Date.now())); } catch { /* ignora */ } };

/** Alla prima apertura propone di installare SWMonitor come app; se rifiutato, non torna per 30 giorni. */
export function InstallPrompt() {
  const { canInstall, showIosHint, install } = useInstallPrompt();
  const [visible, setVisible] = useState(false);
  const available = canInstall || showIosHint;

  useEffect(() => {
    if (!available || wasDismissed()) return;
    const id = setTimeout(() => setVisible(true), 4000); // dopo che la pagina si è caricata
    return () => clearTimeout(id);
  }, [available]);

  if (!visible || !available) return null;

  const close = () => { remember(); setVisible(false); };

  return (
    <div
      className="fixed inset-x-3 bottom-[4.5rem] z-[250] mx-auto max-w-md rounded-2xl border bg-card p-4 shadow-xl md:bottom-6 md:left-auto md:right-6 md:mx-0"
      role="dialog"
      aria-label="Installa SWMonitor"
    >
      <button onClick={close} className="absolute right-2 top-2 rounded-md p-1 text-muted-foreground hover:bg-muted" aria-label="Chiudi">
        <X className="h-4 w-4" />
      </button>
      <div className="flex items-start gap-3 pr-5">
        <img src="/logo-mark.svg" alt="" className="h-10 w-10 shrink-0" />
        <div className="min-w-0">
          <p className="text-sm font-bold">Installa SWMonitor</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Si apre come un'app, a schermo intero e più in fretta, direttamente dalla schermata Home.
          </p>
          {canInstall ? (
            <div className="mt-3 flex gap-2">
              <Button size="sm" onClick={() => { void install(); close(); }}>
                <Download className="mr-1.5 h-3.5 w-3.5" />Installa
              </Button>
              <Button size="sm" variant="ghost" onClick={close}>Non ora</Button>
            </div>
          ) : (
            <>
              <p className="mt-2 flex flex-wrap items-center gap-1 text-xs">
                In Safari tocca <Share className="inline h-3.5 w-3.5" /> Condividi, poi «Aggiungi alla schermata Home».
              </p>
              <Button size="sm" variant="ghost" className="mt-2" onClick={close}>Ho capito</Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
