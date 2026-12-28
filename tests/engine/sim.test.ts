import { describe, expect, it } from 'vitest';
import { createCatalog } from '../../src/engine/builtins';
import * as graph from '../../src/engine/graph';
import { compile } from '../../src/engine/sim/compile';
import { split, emitted, mix } from '../../src/engine/sim/packet';
import { schedule, type Scheduled } from '../../src/engine/sim/queue';
import { draw } from '../../src/engine/sim/rng';
import { createState, energyInSystem, run, step, type SimState } from '../../src/engine/sim/simulate';
import { createCircle } from '../../src/engine/templates';
import type { MagicCircle } from '../../src/model/types';

const catalog = createCatalog();
const R = { gen: 'core.fire-generator', amp: 'core.amplifier', res: 'core.reservoir', trig: 'core.threshold-trigger', out: 'core.output' };

/** Builds a circle from rune kinds and "1.out>2.in" links. */
function circuit(kinds: (keyof typeof R)[], links: string[]): MagicCircle {
  let c = createCircle('basic');
  for (const [i, k] of kinds.entries()) c = graph.addRune(c, catalog.runes, R[k], { x: i * 60, y: 0 }).circle;
  for (const link of links) {
    const [a, b] = link.split('>').map((end) => { const [n, portId] = end.split('.'); return { nodeId: `rune-${n}`, portId: portId! }; });
    const r = graph.connect(c, catalog.runes, a!, b!);
    if (!r.ok) throw new Error(r.reason);
    c = r.circle;
  }
  return c;
}
const simulate = (c: MagicCircle, ticks: number) => run(compile(c, catalog), ticks);
const balanced = (s: SimState) =>
  expect(s.ledger.released + s.ledger.cost + s.ledger.overflow + s.ledger.dissipated + energyInSystem(s)).toBe(s.ledger.produced);

const trigger = () => circuit(['gen', 'res', 'trig', 'out'], ['1.out>2.in', '2.level>3.level', '2.out>4.in', '3.fired>4.release']);

describe('simulation', () => {
  it('generator to output delivers the rated energy', () => {
    const { state, events } = simulate(circuit(['gen', 'out'], ['1.out>2.in']), 61);
    expect(state.ledger.produced).toBe(10166);
    expect(state.ledger.released).toBe(10000);
    expect(events).toEqual([]);
    balanced(state);
  });
  it('vents a source with nowhere to send', () => {
    const { state } = simulate(circuit(['gen'], []), 60);
    expect(state.ledger).toMatchObject({ produced: 10000, dissipated: 10000 });
  });
  it('amplifies intensity at an explicit energy cost', () => {
    const { state, records } = simulate(circuit(['gen', 'amp', 'out'], ['1.out>2.in', '2.out>3.in']), 120);
    const amplified = records.find((r) => r.action === 'transformed')!;
    expect(amplified.cost).toBe(16);
    expect(amplified.changes[0]).toEqual({ property: 'intensity', from: 1000, to: 2000 });
    expect(state.ledger.cost).toBeGreaterThan(0);
    balanced(state);
  });
  it('stores until the threshold, then triggers a release once', () => {
    const c = graph.configureRune(trigger(), catalog.runes, 'rune-3', 'threshold', 5);
    const { state, events, records } = simulate(c, 45);
    expect(events.map((e) => e.type)).toEqual(['threshold-reached', 'trigger-activated', 'energy-released']);
    expect(events[2]!.quantity).toBeGreaterThanOrEqual(5000);
    expect(events[2]!.composition).toEqual({ fire: events[2]!.quantity });
    balanced(state);
    // Walking back from the effect reaches the trigger.
    const byId = new Map(records.map((r) => [r.id, r]));
    const seen = new Set<string>();
    const walk = (id: number, depth: number): void => { const r = byId.get(id); if (!r || depth > 40) return; seen.add(r.action); r.causes.forEach((x) => walk(x, depth + 1)); };
    walk(events[2]!.cause, 0);
    expect([...seen]).toEqual(expect.arrayContaining(['event', 'released', 'sent', 'produced']));
  });
  it('does not release if the signal link is cut', () => {
    const c = graph.disconnect(graph.configureRune(trigger(), catalog.runes, 'rune-3', 'threshold', 5), 'link-2');
    expect(simulate(c, 120).events).toEqual([]);
  });
  it('keeps a feedback cycle bounded and balanced', () => {
    const c = circuit(['gen', 'res', 'amp'], ['1.out>2.in', '2.out>3.in', '3.out>2.in']);
    const { state } = simulate(c, 3000);
    expect(state.halted).toBe(false);
    expect(state.inFlight.length).toBeLessThan(10);
    expect(energyInSystem(state)).toBeLessThanOrEqual(100_000 + 400);
    balanced(state);
  });
  it('reports the intensity cap and critical stability', () => {
    const loop = simulate(circuit(['gen', 'res', 'amp'], ['1.out>2.in', '2.out>3.in', '3.out>2.in']), 600);
    expect(loop.records.some((r) => r.constraints.includes('intensity-cap'))).toBe(true);
    let c = circuit(['gen', 'amp', 'amp', 'res'], ['1.out>2.in', '2.out>3.in', '3.out>4.in']);
    for (const id of ['rune-2', 'rune-3']) c = graph.configureRune(c, catalog.runes, id, 'gain', 9);
    const { events } = simulate(c, 60);
    expect(events.filter((e) => e.type === 'stability-failure').length).toBeGreaterThan(0);
  });
  it('honours flow limits and delays', () => {
    const c = circuit(['gen', 'res'], ['1.out>2.in']);
    const slow: MagicCircle = { ...c, connections: c.connections.map((l) => ({ ...l, configuration: { flowRate: 2, delay: 0.5 } })) };
    expect(simulate(slow, 30).state.nodes['rune-2']!.held.quantity).toBe(0);
    const { state } = simulate(slow, 91);
    expect(state.nodes['rune-2']!.held.quantity).toBe(2000);
    balanced(state);
  });
  it('gives identical results for identical runs, whatever order the runes were stored in', () => {
    const c = graph.configureRune(trigger(), catalog.runes, 'rune-3', 'threshold', 2);
    const shuffled = { ...c, runes: [...c.runes].reverse(), connections: [...c.connections].reverse() };
    const a = simulate(c, 200);
    expect(JSON.stringify(simulate(shuffled, 200))).toBe(JSON.stringify(a));
    expect(a.events.length).toBeGreaterThan(3);
  });
  it('leaves the previous state untouched', () => {
    const plan = compile(trigger(), catalog);
    const first = createState(plan);
    const copy = structuredClone(first);
    step(plan, first);
    expect(first).toEqual(copy);
  });
  it('orders events by tick, priority, then sequence, and splits packets exactly', () => {
    const q: Scheduled<string>[] = [];
    [['d', 2, 0], ['c', 1, 0], ['a', 1, 1], ['b', 1, 1]].forEach(([item, tick, priority], seq) =>
      schedule(q, { item: item as string, tick: tick as number, priority: priority as number, seq }));
    expect(q.map((e) => e.item)).toEqual(['a', 'b', 'c', 'd']);
    const [a, b] = split(mix(emitted(5, 'fire', 1), emitted(2, 'water', 2)), 3);
    expect([a.quantity, b.quantity]).toEqual([3, 4]);
    expect(Object.values(a.composition).reduce((x, y) => x + y)).toBe(3);
    expect(draw(7)).toEqual(draw(7));
  });
});
