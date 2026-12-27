import { describe, expect, it } from 'vitest';
import * as graph from '../../src/engine/graph';
import { RuneRegistry } from '../../src/engine/registry';
import { BUILT_IN_RUNES } from '../../src/engine/runes';
import { createCircle } from '../../src/engine/templates';

const registry = new RuneRegistry(BUILT_IN_RUNES);
const add = (c: ReturnType<typeof createCircle>, id: string, x: number, y: number) => graph.addRune(c, registry, id, { x, y }).circle;
const pair = () => {
  let c = add(add(createCircle('basic'), 'core.fire-generator', -100, 0), 'core.amplifier', 100, 0);
  const r = graph.connect(c, registry, { nodeId: 'rune-1', portId: 'out' }, { nodeId: 'rune-2', portId: 'in' });
  if (r.ok) c = r.circle;
  return c;
};

describe('arranging', () => {
  it('moves a selection without distorting it at the boundary', () => {
    const c = graph.moveRunes(pair(), ['rune-1', 'rune-2'], { x: 1000, y: 0 });
    expect(c.runes.map((r) => r.position.x)).toEqual([300, 500]);
  });
  it('rotates about the shared centre', () => {
    const c = graph.rotateRunes(pair(), ['rune-1', 'rune-2'], 90);
    expect(c.runes.map((r) => [r.position.x, r.position.y, r.position.rotation])).toEqual([[0, -100, 90], [0, 100, 90]]);
  });
  it('duplicates internal links and groups, and drops emptied groups', () => {
    const grouped = graph.groupRunes(pair(), ['rune-1', 'rune-2']);
    const { circle, runeIds } = graph.duplicateRunes(grouped, ['rune-1', 'rune-2']);
    expect(runeIds).toEqual(['rune-3', 'rune-4']);
    expect(circle.connections).toHaveLength(2);
    expect(circle.groups).toHaveLength(2);
    expect(graph.withGroups(circle, ['rune-3'])).toEqual(['rune-3', 'rune-4']);
    expect(graph.removeRunes(circle, ['rune-3']).groups).toHaveLength(1);
  });
  it('spaces runes around the circle and along a line', () => {
    let c = add(add(add(createCircle('basic'), 'core.output', 0, -180), 'core.output', 180, 0), 'core.output', 0, 180);
    const ids = c.runes.map((r) => r.id);
    const around = graph.distributeAround(c, ids);
    for (const r of around.runes) expect(Math.hypot(r.position.x, r.position.y)).toBeCloseTo(180, 4);
    c = graph.moveRune(c, 'rune-2', { x: 0, y: -100 });
    expect(graph.distributeInLine(c, ids).runes.map((r) => r.position.y)).toEqual([-180, 0, 180]);
  });
  it('keeps paths out of the circuit and edits them as geometry', () => {
    const { circle, shapeId } = graph.addPath(pair(), [{ x: 0, y: 0 }, { x: 100, y: 0 }]);
    const moved = graph.rotatePath(graph.movePath(circle, shapeId, { x: 0, y: 10 }), shapeId, 90);
    expect(moved.geometry.shapes.at(-1)).toMatchObject({ points: [{ x: 50, y: -40 }, { x: 50, y: 60 }] });
    expect(moved.connections).toBe(circle.connections);
  });
  it('links structural ports only to structural ports', () => {
    const c = add(add(add(createCircle('basic'), 'core.anchor', 0, 0), 'core.seal', 100, 0), 'core.amplifier', -100, 0);
    const from = { nodeId: 'rune-1', portId: 'hold' };
    expect(graph.connect(c, registry, from, { nodeId: 'rune-2', portId: 'brace' }).ok).toBe(true);
    expect(graph.connectionProblem(c, registry, from, { nodeId: 'rune-3', portId: 'in' })).toBe('A structural output cannot feed an energy input.');
  });
});
