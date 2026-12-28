import { describe, expect, it } from 'vitest';
import core from '../../src/model/definitions/core.json';
import { createCatalog } from '../../src/engine/builtins';
import * as graph from '../../src/engine/graph';
import { compile } from '../../src/engine/sim/compile';
import { run } from '../../src/engine/sim/simulate';
import { createCircle } from '../../src/engine/templates';
import { programProblem, type Step } from '../../src/model/program';

/** A new operation and rune made only of data: the amplifier with a different program. */
function fixture(steps: Step[]) {
  const amp = core.runes.find((r) => r.id === 'core.amplifier')!;
  const op = core.operations.find((o) => o.id === amp.operations[0]!.id)!;
  const catalog = createCatalog();
  catalog.load({
    domains: [], properties: [],
    operations: [{ ...op, id: 'test.chill', behaviour: { kind: 'program', steps } }],
    runes: [{ ...amp, id: 'test.chiller', operations: [{ id: 'test.chill', version: op.version }] }],
  } as never);
  let c = createCircle('basic');
  for (const [i, id] of ['core.fire-generator', 'test.chiller', 'core.output'].entries()) c = graph.addRune(c, catalog.runes, id, { x: i * 60, y: 0 }).circle;
  for (const [a, b] of [['rune-1', 'rune-2'], ['rune-2', 'rune-3']]) {
    const r = graph.connect(c, catalog.runes, { nodeId: a!, portId: 'out' }, { nodeId: b!, portId: 'in' });
    if (!r.ok) throw new Error(r.reason);
    c = r.circle;
  }
  return run(compile(c, catalog), 120);
}

describe('operation programs', () => {
  it('runs an operation the engine has no name for, deterministically', () => {
    const steps: Step[] = [{ consume: ['/', 'quantity', 2] }, { write: 'temperature', value: 5 }];
    const a = fixture(steps);
    expect(a.records.find((r) => r.action === 'transformed')!.changes[0]).toMatchObject({ property: 'temperature', to: 5000 });
    expect(a.state.ledger.cost).toBeGreaterThan(0);
    expect(fixture(steps)).toEqual(a);
  });
  it('a failing program changes nothing and says why', () => {
    const { records, state } = fixture([{ consume: 'quantity' }, { require: 0, reason: 'too cold' }]);
    expect(records.find((r) => r.action === 'rejected')!.constraints).toEqual(['too cold']);
    expect(state.ledger.cost).toBe(0);
    expect(fixture([{ write: 'intensity', value: ['/', 1, 0] }]).records.some((r) => r.constraints.includes('division by zero'))).toBe(true);
  });
  it('rejects invalid programs before they can run', () => {
    expect(programProblem([{ write: 'quantity', value: 1 }], [])).toContain('unknown instruction');
    expect(programProblem([{ consume: 'mana' }], [])).toContain('not available');
    expect(programProblem([{ consume: ['eval', 1] }], [])).toContain('malformed');
    expect(programProblem(Array(33).fill({ consume: 0 }), [])).toContain('at most 32');
    expect(() => fixture([{ consume: 'mana' }])).toThrow('not available');
  });
});

describe('no operation is built into the engine', () => {
  it('has no named behaviour kinds in any definition', () => {
    const kinds = createCatalog().operations.list().flatMap((o) => (o.behaviour ? [o.behaviour.kind] : []));
    expect(new Set(kinds)).toEqual(new Set(['program']));
  });
  it('runs a source whose rate is a new formula', () => {
    const fire = core.operations.find((o) => o.id === 'core.amplify')!;
    const catalog = createCatalog();
    const gen = catalog.runes.get('core.fire-generator', 1)!;
    catalog.load({
      domains: [], properties: [],
      operations: [{ ...fire, id: 'test.surge', requiredProperties: [{ id: 'output-rate', version: 1 }], behaviour: { kind: 'program', source: ['*', 'output-rate', 3] } }],
      runes: [{ ...gen, id: 'test.surger', properties: [{ id: 'output-rate', version: 1 }], operations: [{ id: 'test.surge', version: fire.version }] }],
    } as never);
    const c = graph.addRune(createCircle('basic'), catalog.runes, 'test.surger', { x: 0, y: 0 }).circle;
    expect(run(compile(c, catalog), 60).state.ledger.produced).toBe(30000);
  });
});
