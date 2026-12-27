import { useState } from 'react';

/** A per-viewer layout choice. `null` means "not chosen", so the caller's default applies. */
export function usePreference(key: string): [boolean | null, (v: boolean) => void] {
  const [value, setValue] = useState<boolean | null>(() => {
    try { const v = localStorage.getItem(key); return v === null ? null : v === 'true'; } catch { return null; }
  });
  return [value, (v) => { setValue(v); try { localStorage.setItem(key, String(v)); } catch { /* not saved */ } }];
}
