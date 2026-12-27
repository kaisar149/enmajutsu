import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from '../../src/state/store';

const s = () => useStore.getState();
const initial = useStore.getState();
beforeEach(() => useStore.setState(initial, true));

describe('editor store', () => {
  it('undoes and redoes, and clears redo after a new edit', () => {
    s().addRune('core.amplifier', { x: 0, y: 0 });
    s().undo();
    expect(s().circle.runes).toHaveLength(0);
    expect(s().selection).toBeNull();
    s().redo();
    expect(s().circle.runes).toHaveLength(1);
    s().undo();
    s().addRune('core.output', { x: 0, y: 0 });
    expect(s().future).toHaveLength(0);
  });
  it('connects by choosing an output then an input', () => {
    s().addRune('core.fire-generator', { x: 0, y: 0 });
    s().addRune('core.amplifier', { x: 100, y: 0 });
    s().choosePort({ nodeId: 'rune-2', portId: 'in' });
    expect(s().toast?.message).toMatch(/output port first/);
    s().choosePort({ nodeId: 'rune-1', portId: 'out' });
    s().choosePort({ nodeId: 'rune-2', portId: 'in' });
    expect(s().circle.connections).toHaveLength(1);
    expect(s().pending).toBeNull();
  });
  it('offers undo after delete', () => {
    s().addRune('core.amplifier', { x: 0, y: 0 });
    s().deleteSelected();
    expect(s().toast).toMatchObject({ message: 'Rune deleted', undo: true });
    s().undo();
    expect(s().circle.runes).toHaveLength(1);
  });
});
