import { describe, expect, it } from 'vitest';
import { useSim } from '../../src/state/sim';
import { useStore } from '../../src/state/store';

describe('run store', () => {
  it('keeps a run when a rune moves and resets it when the circuit changes', () => {
    useStore.getState().addRune('core.fire-generator', { x: 0, y: 0 });
    useSim.getState().advance(10);
    useStore.getState().edit((c) => ({ ...c, name: 'Renamed' }));
    expect(useSim.getState().state.tick).toBe(10);
    useStore.getState().addRune('core.reservoir', { x: 100, y: 0 });
    expect(useSim.getState().state.tick).toBe(0);
  });
});
