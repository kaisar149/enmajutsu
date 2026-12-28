import { expect, it } from 'vitest';
import { advance, createWorld, scheduleLocal } from '../../src/engine/world';

it('fires local events deterministically without touching global ticks', () => {
  const go = () => {
    const w = createWorld();
    w.regions['region-2'] = { ...structuredClone(w.regions['region-1']!), id: 'region-2', rate: 2000 };
    scheduleLocal(w, 'slow', 'region-1', 4000);
    scheduleLocal(w, 'fast', 'region-2', 4000);
    scheduleLocal(w, 'also-fast', 'region-2', 4000);
    for (let t = 1; t <= 4; t++) advance(w, t);
    return w.fired.map((f) => [f.id, f.tick]);
  };
  expect(go()).toEqual([['fast', 2], ['also-fast', 2], ['slow', 4]]);
  expect(go()).toEqual(go());
});
