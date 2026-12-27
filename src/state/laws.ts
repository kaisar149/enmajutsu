import { create } from 'zustand';

const law = (name: string, body: string) => `LAW: ${name}\nSCOPE: world\n${body}`;
export const BUILTIN = [
  law('Arcane Ceiling', 'LIMIT: intensity <= 1.5'),
  law('Wild Surge', 'THEN: intensity *= 2\n  stability -= 0.8'),
  law('Free Casting', 'THEN: stability = 1'),
  law('Temporal Toll', 'THEN: intensity *= 1.2\nCOST: energy = intensity * 2'),
];
export const PROFILES: Record<string, number[]> = { 'Classical Arcana': [0], 'Unstable Reality': [1], 'Freeform Magic': [2], 'Temporal World': [3], Custom: [] };
export interface Entry { text: string; on: boolean }
const forProfile = (entries: Entry[], p: string) => entries.map((e, i) => (i < BUILTIN.length ? { ...e, on: PROFILES[p]!.includes(i) } : e));
const KEY = 'enmajutsu.laws';
const load = (): { profile: string; entries: Entry[] } => {
  try { const s = JSON.parse(localStorage.getItem(KEY) ?? ''); if (Array.isArray(s.entries)) return s; } catch { /* first run */ }
  return { profile: 'Custom', entries: BUILTIN.map((text) => ({ text, on: false })) };
};
export const useLaws = create<{ profile: string; entries: Entry[]; setProfile: (p: string) => void; put: (i: number, e: Entry) => void }>()((set) => ({
  ...load(),
  setProfile: (profile) => set((s) => ({ profile, entries: forProfile(s.entries, profile) })),
  put: (i, e) => set((s) => { const entries = [...s.entries]; entries[i] = e; return { entries, profile: 'Custom' }; }),
}));
useLaws.subscribe(({ profile, entries }) => { try { localStorage.setItem(KEY, JSON.stringify({ profile, entries })); } catch { /* full */ } });
