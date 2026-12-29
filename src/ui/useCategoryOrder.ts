/** The order the viewer put the library's categories in. A per-viewer layout choice, like the panel pins. */
import { useState } from 'react';

const KEY = 'layout.library-order';
const read = (): string[] => {
  try { const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []; } catch { return []; }
};

export function useCategoryOrder(present: readonly string[]) {
  const [saved, setSaved] = useState(read);
  // Categories never moved, such as ones from a newly opened project, follow in their usual order.
  const order = [...saved.filter((c) => present.includes(c)), ...present.filter((c) => !saved.includes(c))];
  /** Puts `category` at `index`, counted among the others. */
  const move = (category: string, index: number) => {
    const next = order.filter((c) => c !== category);
    next.splice(Math.max(0, Math.min(next.length, index)), 0, category);
    // Keep the places of categories this circle does not have right now.
    const all = [...next, ...saved.filter((c) => !present.includes(c))];
    setSaved(all);
    try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* not saved */ }
  };
  return [order, move] as const;
}
