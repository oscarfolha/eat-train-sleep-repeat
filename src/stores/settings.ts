import { create } from 'zustand';

import { DEFAULT_SETTINGS, readSettings, writeSettings, type AppSettings } from '@/data/settings';
import { seedIfNeeded } from '@/db/seed';

interface SettingsState extends AppSettings {
  loaded: boolean;
  bootError: Error | null;
  /** Seed builtin data and load settings; run once after migrations. */
  boot: () => void;
  update: (patch: Partial<AppSettings>) => void;
}

/** In-memory mirror of the `settings` table; SQLite stays the source of truth. */
export const useSettings = create<SettingsState>()((set) => ({
  ...DEFAULT_SETTINGS,
  loaded: false,
  bootError: null,
  boot: () => {
    try {
      seedIfNeeded();
      set({ ...readSettings(), loaded: true });
    } catch (e) {
      set({ bootError: e instanceof Error ? e : new Error(String(e)) });
    }
  },
  update: (patch) => {
    writeSettings(patch);
    set(patch);
  },
}));
