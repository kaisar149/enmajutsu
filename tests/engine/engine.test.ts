import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { radialPoints, snap, DEFAULT_SNAP } from '../../src/engine/geometry';
import * as graph from '../../src/engine/graph';
import { RuneRegistry } from '../../src/engine/registry';
import { createCatalog } from '../../src/engine/builtins';
import { TEMPLATES, createCircle } from '../../src/engine/templates';

const registry = createCatalog().runes;

/** Builds the brief's §23 chain: generator, amplifier, reservoir, trigger, output. */
function chain() {
  let circle = createCircle('basic');
  const ids = ['core.fire-generator', 'core.amplifier', 'core.reservoir', 'core.threshold-trigger', 'core.output'].map((d, i) => {
    const added = graph.addRune(circle, registry, d, radialPoints(5, 180)[i]!);
    circle = added.circle;
    return added.runeId;
  });
  return { circle, ids };
}

describe('geometry', () => {
  it('spaces points evenly from the top', () => {
    expect(radialPoints(4, 100)).toEqual([{ x: 0, y: -100 }, { x: 100, y: 0 }, { x: 0, y: 100 }, { x: -100, y: 0 }]);
  });
  it('snaps to ring and division', () => {
    expect(snap({ x: 4, y: -170 }, [180], DEFAULT_SNAP)).toEqual({ x: 0, y: -180 });
  });
  it('snaps to the grid only when polar snaps are off', () => {
    expect(snap({ x: 27, y: 33 }, [180], { ...DEFAULT_SNAP, rings: false, radial: false, grid: true })).toEqual({ x: 20, y: 40 });
  });
});

describe('templates', () => {
  it('are geometry only', () => {
    for (const t of TEMPLATES) {
      const c = createCircle(t.id);
      expect(c.geometry.shapes.length).toBeGreaterThan(0);
      expect(c.runes).toEqual([]);
      expect(c.connections).toEqual([]);
    }
  });
});

describe('registry', () => {
  it('keeps old versions and refuses to overwrite one', () => {
    const reg = new RuneRegistry(createCatalog().runes.list());
    const v1 = reg.get('core.amplifier')!;
    expect(() => reg.register(v1)).toThrow();
    reg.register({ ...v1, version: 2, name: 'Amplifier II' });
    expect(reg.get('core.amplifier')!.version).toBe(2);
    expect(reg.get('core.amplifier', 1)!.name).toBe('Amplifier');
  });
});

describe('circuit graph', () => {
  it('connects generator through to output', () => {
    let { circle, ids: [gen, amp, res, trig, out] } = chain();
    const links: [string, string, string, string][] = [
      [gen!, 'out', amp!, 'in'], [amp!, 'out', res!, 'in'], [res!, 'level', trig!, 'level'],
      [res!, 'out', out!, 'in'], [trig!, 'fired', out!, 'release'],
    ];
    for (const [a, ap, b, bp] of links) {
      const result = graph.connect(circle, registry, { nodeId: a, portId: ap }, { nodeId: b, portId: bp });
      expect(result.ok).toBe(true);
      if (result.ok) circle = result.circle;
    }
    expect(circle.connections.map((c) => c.type)).toEqual(['energy', 'energy', 'signal', 'energy', 'signal']);
  });
  it('rejects mismatched, reversed, self and duplicate links', () => {
    const { circle, ids: [gen, amp, res] } = chain();
    const why = (a: string, ap: string, b: string, bp: string, c = circle) =>
      graph.connectionProblem(c, registry, { nodeId: a, portId: ap }, { nodeId: b, portId: bp });
    expect(why(res!, 'level', amp!, 'in')).toMatch(/signal output/);
    expect(why(amp!, 'in', gen!, 'out')).toMatch(/output to an input/);
    expect(why(amp!, 'out', amp!, 'in')).toMatch(/itself/);
    const first = graph.connect(circle, registry, { nodeId: gen!, portId: 'out' }, { nodeId: amp!, portId: 'in' });
    expect(first.ok && why(gen!, 'out', amp!, 'in', first.circle)).toMatch(/already/);
  });
  it('removes a rune with its links and never reuses a live id', () => {
    const { circle, ids: [gen, amp] } = chain();
    const linked = graph.connect(circle, registry, { nodeId: gen!, portId: 'out' }, { nodeId: amp!, portId: 'in' });
    if (!linked.ok) throw new Error(linked.reason);
    const removed = graph.removeRune(linked.circle, gen!);
    expect(removed.connections).toEqual([]);
    expect(graph.addRune(removed, registry, 'core.output', { x: 0, y: 0 }).runeId).toBe('rune-6');
  });
  it('clamps configuration and ignores wrong types', () => {
    const { circle, ids: [, amp] } = chain();
    expect(graph.configureRune(circle, registry, amp!, 'gain', 99).runes[1]!.configuration.gain).toBe(10);
    expect(graph.configureRune(circle, registry, amp!, 'gain', true)).toBe(circle);
    expect(graph.configureRune(circle, registry, amp!, 'nope', 1)).toBe(circle);
  });
  it('keeps decoration separate from the circuit', () => {
    const { circle } = chain();
    const drawn = graph.addShape(circle, 'spokes').circle;
    expect(drawn.connections).toBe(circle.connections);
    expect(drawn.runes).toBe(circle.runes);
  });
  it('is deterministic', () => {
    expect(chain()).toEqual(chain());
  });
});

describe('engine boundaries', () => {
  const dir = 'src/engine';
  it('has no DOM, UI, randomness, clock or rune-specific code', () => {
    for (const file of readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter((x) => x.endsWith('.ts'))) {
      const source = readFileSync(`${dir}/${file}`, 'utf8');
      expect(source, file).not.toMatch(/from ['"](react|three|zustand)|\bdocument\.|\bwindow\.|Math\.random|Date\.now|new Date|performance\.now|'elemental\./);
      expect(source, file).not.toMatch(/['"]core\./);
    }
  });
});
