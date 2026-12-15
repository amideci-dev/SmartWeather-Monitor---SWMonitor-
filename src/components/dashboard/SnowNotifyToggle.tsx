import { useState } from 'react';
import { BellRing } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { usePreferences } from '@/lib/preferences';
import { enableNotifications, notificationPermission, resetSnowNotifyState, sendTestNotification } from '@/lib/notifications';

/** Spunta "Abilita notifica soglia": avvisa quando il bulbo umido permette di accendere i cannoni. */
export function SnowNotifyToggle({ stationIds, label }: { stationIds: string[]; label: string }) {
  const { prefs, setSnowNotify } = usePreferences();
  const [note, setNote] = useState('');
  const on = stationIds.length > 0 && stationIds.every((id) => prefs.snowNotify.includes(id));

  if (notificationPermission() === 'unsupported') {
    return <p className="text-[11px] text-muted-foreground">Questo browser non supporta le notifiche. Su iPhone aggiungi il sito alla schermata Home e aprilo da lì.</p>;
  }

  const toggle = async (next: boolean) => {
    setNote('');
    if (!next) {
      setSnowNotify(prefs.snowNotify.filter((id) => !stationIds.includes(id)));
      return;
    }
    const result = await enableNotifications();
    if (result !== 'granted') {
      setNote(result === 'denied' ? 'Le notifiche sono bloccate per questo sito: abilitale dalle impostazioni del browser.' : 'Permesso non concesso.');
      return;
    }
    resetSnowNotifyState(stationIds);
    setSnowNotify([...new Set([...prefs.snowNotify, ...stationIds])]);
    await sendTestNotification();
  };

  return (
    <div className="rounded-lg border bg-muted/30 p-2.5">
      <label className="flex cursor-pointer items-center gap-2">
        <BellRing className="h-4 w-4 shrink-0 text-primary" />
        <span className="flex-1 text-xs font-medium">{label}</span>
        <Switch checked={on} onCheckedChange={toggle} aria-label={label} />
      </label>
      <p className="mt-1 text-[10px] leading-snug text-muted-foreground">
        Una notifica quando il bulbo umido scende sotto la soglia «al limite» (modificabile da «Soglie»). Arriva se l'app è aperta o in secondo piano, non a app chiusa; la stessa stazione non è riavvisata prima di 3 ore.
      </p>
      {note && <p className="mt-1 text-[10px] text-destructive">{note}</p>}
    </div>
  );
}
