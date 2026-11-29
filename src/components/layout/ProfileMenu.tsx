import { SlidersHorizontal } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { getProfile } from '@/lib/profiles';
import { usePreferences } from '@/lib/preferences';
import { ProfileSettings } from './ProfileSettings';

/** Menu profilo nell'intestazione (solo desktop: su telefono c'è il pannello dalla barra in basso). */
export function ProfileMenu() {
  const { prefs } = usePreferences();
  const profile = getProfile(prefs.profile);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          className="hidden items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors hover:bg-muted md:inline-flex"
          title="Profilo e aspetto"
        >
          <SlidersHorizontal className="h-3.5 w-3.5 text-primary" />
          <span className="max-w-[140px] truncate">{profile.id === 'nessuno' ? 'Profilo' : profile.label}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="z-[400] w-80">
        <ProfileSettings />
      </PopoverContent>
    </Popover>
  );
}
