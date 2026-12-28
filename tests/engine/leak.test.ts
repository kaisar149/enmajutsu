import { describe, expect, it } from 'vitest';
import { createCatalog } from '../../src/engine/builtins';
import * as graph from '../../src/engine/graph';
import { parseLaw } from '../../src/engine/laws/law';
import { compile } from '../../src/engine/sim/compile';
import { energyInSystem, run } from '../../src/engine/sim/simulate';
import { createCircle } from '../../src/engine/templates';

const catalog = createCatalog();
let c = createCircle('basic');
c = graph.addRune(c, catalog.runes, 'core.fire-generator', { x: 0, y: 0 }).circle;
c = graph.addRune(c, catalog.runes, 'core.output', { x: 60, y: 0 }).circle;
const linked = graph.connect(c, catalog.runes, { nodeId: 'rune-1', portId: 'out' }, { nodeId: 'rune-2', portId: 'in' });
if (linked.ok) c = linked.circle;
const at = (body: string, vocab = {}) => run({ ...compile(c, catalog), laws: [parseLaw(`LAW: t\n${body}`, vocab)] }, 61);

describe('stability outcomes', () => {
  it.each([[0.6, 9040], [0.3, 10000]])('at %f releases %i and loses no energy', (s, released) => {
    const { state } = at(`THEN: stability = ${s}`);
    const l = state.ledger;
    expect(l.released).toBe(released);
    expect(l.released + l.cost + l.overflow + l.dissipated + energyInSystem(state)).toBe(l.produced);
  });
  it('accepts a property the engine has never heard of', () => {
    expect(at('THEN: intensity = resonance', { resonance: 3000 }).state.ledger.released).toBe(10000);
    expect(() => at('THEN: resonance = 1')).toThrow('Line 2');
  });
});
