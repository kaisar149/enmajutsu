/** Stage 7 examples through the app's own path: circuit → store → plan → simulation. */
import { describe, expect, it } from 'vitest';
import * as graph from '../../src/engine/graph';
import { run } from '../../src/engine/sim/simulate';
import { createCircle } from '../../src/engine/templates';
import { useLaws } from '../../src/state/laws';
import { useSim } from '../../src/state/sim';
import { catalog, useStore } from '../../src/state/store';

/** Sources feed a reservoir; its threshold triggers the output. */
function release(...sources: string[]) {
  let c = createCircle('basic');
  const add = (id: string) => { const r = graph.addRune(c, catalog.runes, id, { x: c.runes.length * 60, y: 0 }); c = r.circle; return c.runes.at(-1)!.id; };
  const link = (a: string, ap: string, b: string, bp: string) => {
    const r = graph.connect(c, catalog.runes, { nodeId: a, portId: ap }, { nodeId: b, portId: bp });
    if (!r.ok) throw new Error(r.reason);
    c = r.circle;
  };
  const from = sources.map((s) => add(`core.${s}-generator`));
  const res = add('core.reservoir'), trig = add('core.threshold-trigger'), out = add('core.output');
  from.forEach((f) => link(f, 'out', res, 'in'));
  link(res, 'level', trig, 'level'); link(res, 'out', out, 'in'); link(trig, 'fired', out, 'release');
  useStore.setState({ circle: c });
  useSim.getState().reset();
  const { plan, error } = useSim.getState();
  expect(error).toBeNull();
  const result = run(plan!, 1200);
  const l = result.state.ledger;
  return { ...result, ledger: l, event: result.events.find((e) => e.type === 'energy-released')! };
}

describe('stage 7 full pipeline', () => {
  it('fire and water react into steam energy, traceably', () => {
    const { event, ledger, state, records } = release('fire', 'water');
    const byId = new Map(records.map(r=>[r.id,r]));
    const released = byId.get(byId.get(event.cause)!.causes[0]!)!;
    expect(byId.get(released.causes[0]!)!.changes.some(c=>c.property==='composition.steam')).toBe(true);
    expect(state.reactions[0]).toMatchObject({ id: 'core.steam', status: 'applied' });
    expect(event.note).toBe('made steam');
    expect(Object.keys(event.composition!).sort()).toContain('steam');
    expect(ledger.released).toBeGreaterThan(0);
  });
  it.each([[['life'], 'growth 1'], [['life', 'time'], 'time 2, growth 2']] as const)('%j gives %s', (sources, note) => {
    expect(release(...sources).event.note).toBe(note);
  });
  it('a lone fire source makes no steam or growth', () => expect(release('fire').event.note).toBe(''));
});

describe('property ownership', () => {
  it('keeps growth on an entity and time rate on a region', () => {
    const { state } = release('life', 'time');
    expect(state.world.entities['entity-1']!.properties.growth).toBeGreaterThanOrEqual(2000);
    const region = state.world.regions['region-1']!;
    expect(region.rate).toBe(2000);
    // Local time ran ahead; the global tick did not.
    expect(state.tick).toBe(1200);
    expect(region.local).toBeGreaterThan(1200 * 1000);
  });
});

describe('causal records', () => {
  it('records every entity, region and resource write', () => {
    const changed = release('life', 'time').records.filter((r) => r.action === 'stored').flatMap((r) => r.changes.map((c) => c.property));
    for (const p of ['entity-1.growth', 'region-1.time', 'region-1.rate', 'resource.growth.created']) expect(changed).toContain(p);
  });
  it('records what a reaction changed', () => {
    const made = release('fire', 'water').records.find((r) => r.changes.some((c) => c.property === 'composition.steam'))!;
    expect(made.changes.map((c) => c.property)).toContain('temperature');
  });
});

it('records the energy a law charges', () => {
  useLaws.setState({ entries: [{ text: 'LAW: Toll\nSCOPE: world\nTHEN: intensity *= 1\nCOST: energy = 2', on: true }] });
  const { records } = release('fire');
  expect(records.some((r) => r.action === 'transformed' && r.cost === 2000 && r.laws.includes('Toll'))).toBe(true);
  useLaws.setState({ entries: [] });
});
