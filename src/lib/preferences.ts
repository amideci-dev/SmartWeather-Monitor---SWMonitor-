import { useCallback, useSyncExternalStore } from 'react';
import { ProfileId, PROFILES } from './profiles';
import { DEFAULT_THRESHOLDS, OLD_DEFAULT_THRESHOLDS, SnowmakingThresholds, sanitizeThresholds } from './snowmaking';

export type ThemeMode = 'chiaro' | 'scuro' | 'auto';

export interface Preferences {
  profile: ProfileId;
  theme: ThemeMode;
  thresholds: SnowmakingThresholds;
  /** stazione preferita (id): sempre per prima e aperta all'avvio nel profilo piste */
  favorite: string | null;
  /** stazioni per cui avvisare quando le condizioni permettono di innevare */
  snowNotify: string[];
}

const KEY = 'swm-preferences-v1';
const DEFAULTS: Preferences = { profile: 'nessuno', theme: 'chiaro', thresholds: DEFAULT_THRESHOLDS, favorite: null, snowNotify: [] };

function isOldDefault(t: Partial<SnowmakingThresholds> | undefined): boolean {
  return !!t && OLD_DEFAULT_THRESHOLDS.some((o) => t.optimal === o.optimal && t.good === o.good && t.limit === o.limit);
}

function read(): Preferences {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return DEFAULTS;
    const p = JSON.parse(raw) as Partial<Preferences>;
    return {
      profile: PROFILES.some((x) => x.id === p.profile) ? (p.profile as ProfileId) : DEFAULTS.profile,
      theme: p.theme === 'scuro' || p.theme === 'auto' ? p.theme : 'chiaro',
      thresholds: isOldDefault(p.thresholds) ? DEFAULT_THRESHOLDS : sanitizeThresholds(p.thresholds),
      favorite: typeof p.favorite === 'string' && p.favorite ? p.favorite : null,
      snowNotify: Array.isArray(p.snowNotify) ? p.snowNotify.filter((x): x is string => typeof x === 'string') : [],
    };
  } catch {
    return DEFAULTS; // storage non disponibile o dati corrotti
  }
}

let current: Preferences = read();
const listeners = new Set<() => void>();

function update(patch: Partial<Preferences>) {
  current = { ...current, ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(current)); } catch { /* storage bloccato: vale solo per la sessione */ }
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
const snapshot = () => current;

export function usePreferences() {
  const prefs = useSyncExternalStore(subscribe, snapshot, snapshot);
  return {
    prefs,
    setProfile: useCallback((profile: ProfileId) => update({ profile }), []),
    setTheme: useCallback((theme: ThemeMode) => update({ theme }), []),
    setThresholds: useCallback((t: Partial<SnowmakingThresholds>) => update({ thresholds: sanitizeThresholds({ ...current.thresholds, ...t }) }), []),
    setSnowNotify: useCallback((snowNotify: string[]) => update({ snowNotify }), []),
    setFavorite: useCallback((favorite: string | null) => update({ favorite }), []),
    resetThresholds: useCallback(() => update({ thresholds: DEFAULT_THRESHOLDS }), []),
  };
}

/** True se il tema scuro va applicato in questo momento. */
export function isDark(mode: ThemeMode): boolean {
  if (mode === 'scuro') return true;
  if (mode === 'chiaro') return false;
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches === true;
}
