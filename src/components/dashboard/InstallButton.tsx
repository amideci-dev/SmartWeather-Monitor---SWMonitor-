import { Download } from "lucide-react";
import { toast } from "sonner";
import { useInstallPrompt } from "@/hooks/useInstallPrompt";

/** Pulsante "Installa app" (nel piè di pagina). Appare solo se l'installazione è possibile. */
export function InstallButton() {
  const { canInstall, showIosHint, install } = useInstallPrompt();
  if (!canInstall && !showIosHint) return null;

  const onClick = () => {
    if (canInstall) {
      void install();
    } else {
      toast("Installa SWMonitor", {
        description: "In Safari tocca Condividi, poi «Aggiungi alla schermata Home».",
        duration: 8000,
      });
    }
  };

  return (
    <button
      onClick={onClick}
      className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
      title="Installa come app"
    >
      <Download className="h-3 w-3" />
      Installa app
    </button>
  );
}
