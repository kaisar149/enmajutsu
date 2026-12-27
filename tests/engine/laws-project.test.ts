import { expect, it } from 'vitest';
import { createCatalog } from '../../src/engine/builtins';
import { createProject, loadProject, serialiseProject } from '../../src/engine/project';

const load = (p: object) => loadProject(JSON.stringify(p), createCatalog());
const make = () => createProject([], createCatalog(), { id: 'p', name: 'p' }, { world: { profile: 'Custom' }, laws: [{ text: 'LAW: a\nTHEN: intensity = 2', on: true }] });
it('keeps laws through save and load', () => {
  const r = loadProject(serialiseProject(make()), createCatalog());
  expect(r.ok && r.project.laws).toEqual(make().laws);
});
it('migrates a version 1 file', () => {
  const r = load({ ...make(), version: 1, world: {}, laws: [] });
  expect(r.ok && [r.project.version, r.project.laws]).toEqual([2, []]);
});
it('rejects an enabled invalid law', () => expect(load({ ...make(), laws: [{ text: 'nonsense', on: true }] }).ok).toBe(false));
