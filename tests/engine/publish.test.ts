import { expect, it } from 'vitest';
import { createCatalog } from '../../src/engine/builtins';
import * as graph from '../../src/engine/graph';
import { createProject, loadProject, serialiseProject } from '../../src/engine/project';
import { compile } from '../../src/engine/sim/compile';
import { run } from '../../src/engine/sim/simulate';
import { createCircle } from '../../src/engine/templates';
import type { Expression } from '../../src/model/expression';
import { publicationProblem, publish, type Publication } from '../../src/model/publish';

const d: Expression = { format: 'enmajutsu-expression', version: 1, output: { meaning: '' }, tests: [],
  inputs: [{ name: 'power', meaning: '', value: 3 }, { name: 'held', meaning: '', value: 1 }], expr: ['+', 'power', ['*', 'power', 0.5]] };
const p: Publication = { name: 'Swell', target: 'intensity', bind: { held: 'intensity' } };

it('runs a published expression in a circuit, and keeps it through save and load', () => {
  const catalog = createCatalog();
  catalog.load(publish(d, p));
  let c = createCircle('basic');
  for (const id of ['core.fire-generator', 'user.swell', 'core.output']) c = graph.addRune(c, catalog.runes, id, { x: c.runes.length * 60, y: 0 }).circle;
  const [a, b, out] = c.runes.map((r) => r.id);
  for (const [from, to] of [[a!, b!], [b!, out!]]) {
    const r = graph.connect(c, catalog.runes, { nodeId: from!, portId: 'out' }, { nodeId: to!, portId: 'in' });
    if (!r.ok) throw new Error(r.reason);
    c = r.circle;
  }
  const released = (at: typeof catalog) => run(compile(c, at), 60).records.find((r) => r.action === 'released')!.changes;
  const transformed = run(compile(c, catalog), 60).records.find((r) => r.action === 'transformed')!;
  expect(transformed.changes).toContainEqual({ property: 'intensity', from: 1000, to: 4500 });
  const fresh = createCatalog();
  const result = loadProject(serialiseProject(createProject([c], catalog, { id: 'p', name: 'p' })), fresh);
  expect(result.ok).toBe(true);
  expect(released(fresh)).toEqual(released(catalog));
});

it('refuses a failing test, a mismatched output meaning, and wrong units', () => {
  expect(publicationProblem({ ...d, tests: [{ inputs: { power: 3, held: 1 }, expect: 1 }] }, p)).toContain('Test 1');
  const catalog = createCatalog();
  expect(catalog.loadDetailed(publish({ ...d, output: { meaning: 'temperature' } }, p)).ok).toBe(false);
  expect(catalog.loadDetailed(publish({ ...d, inputs: [{ name: 'power', meaning: '', value: 1 }, { name: 'held', meaning: '', value: 1 }], expr: ['+', 'power', 'held'] }, { ...p, bind: { held: 'quantity' } })).ok).toBe(false);
});
