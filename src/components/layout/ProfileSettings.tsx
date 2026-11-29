import { Check, Moon, Monitor, Sun } from 'lucide-react';
import { PROFILES } from '@/lib/profiles';
import { ThemeMode, usePreferences } from '@/lib/preferences';

const THEMES: { id: ThemeMode; label: string; icon: typeof Sun }[] = [
  { id: 'chiaro', label: 'Giorno', icon: Sun },
  { id: 'scuro', label: 'Notte', icon: Moon },
  { id: 'auto', label: 'Auto', icon: Monitor },
];

/** Scelta del profilo e del tema: usata nel menu desktop e nel pannello mobile. */
export function ProfileSettings({ onDone }: { onDone?: () => void }) {
  const { prefs, setProfile, setTheme } = usePreferences();

  return (
    <div className="space-y-4">
      <div>
        <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Profilo</p>
        <div className="space-y-1">
          {PROFILES.map((p) => {
            const active = prefs.profile === p.id;
            return (
              <button
                key={p.id}
                onClick={() => { setProfile(p.id); onDone?.(); }}
                className={`flex w-full items-start gap-2 rounded-lg border px-3 py-2 text-left transition-colors ${
                  active ? 'border-primary bg-primary/10' : 'border-transparent hover:bg-muted'
                }`}
              >
                <Check className={`mt-0.5 h-4 w-4 shrink-0 ${active ? 'text-primary' : 'opacity-0'}`} />
                <span>
                  <span className="block text-sm font-semibold">{p.label}</span>
                  <span className="block text-xs text-muted-foreground">{p.description}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Aspetto</p>
        <div className="grid grid-cols-3 gap-1 rounded-lg bg-muted p-1">
          {THEMES.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setTheme(id)}
              className={`flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${
                prefs.theme === id ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>
        <p className="mt-2 text-[11px] text-muted-foreground">La scelta resta salvata su questo dispositivo.</p>
      </div>
    </div>
  );
}
