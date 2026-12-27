import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createCatalog } from '../../src/engine/builtins';
import * as graph from '../../src/engine/graph';
import { createProject, loadProject, migrate, serialiseProject } from '../../src/engine/project';
import { createCircle } from '../../src/engine/templates';
import resonance from '../fixtures/resonance.json';

function resonanceProject() {
  const catalog = createCatalog();
  catalog.load(resonance);
  let circle = graph.addRune(createCircle('basic', 'Bell test'), catalog.runes, 'resonance.bell', { x: 0, y: -180 }).circle;
  circle = graph.addRune(circle, catalog.runes, 'core.amplifier', { x: 0, y: 180 }).circle;
  circle = graph.configureRune(circle, catalog.runes, 'rune-1', 'resonance.frequency', 528);
  circle = graph.configureRune(circle, catalog.runes, 'rune-1', 'resonance.tone-name', 'C');
  return { catalog, project: createProject([circle], catalog, { id: 'project-1', name: 'Bell test' }) };
}
const tampered = (change: (p: any) => void) => {
  const p = JSON.parse(serialiseProject(resonanceProject().project));
  change(p);
  return loadProject(JSON.stringify(p), createCatalog());
};

describe('definition packages', () => {
  it('adds a new domain from JSON alone', () => {
    const { catalog, project } = resonanceProject();
    expect(catalog.domains.get('resonance')?.name).toBe('Resonance');
    expect(project.circles[0]!.runes[0]!.configuration).toEqual({ 'resonance.frequency': 528, 'resonance.tone-name': 'C' });
    for (const f of readdirSync('src/engine', { recursive: true, encoding: 'utf8' }).filter((x) => x.endsWith('.ts'))) expect(readFileSync(`src/engine/${f}`, 'utf8')).not.toMatch(/resonance/i);
  });
  it('accepts nothing from a package with one bad reference', () => {
    const catalog = createCatalog();
    const bad = structuredClone(resonance);
    bad.runes[0]!.operations[0]!.id = 'resonance.missing';
    expect(() => catalog.load(bad)).toThrow(/unknown operation/);
    expect(catalog.domains.get('resonance')).toBeUndefined();
  });
  it('rejects a changed definition under the same version, and ignores an identical one', () => {
    const catalog = createCatalog();
    catalog.load(resonance);
    catalog.load(resonance);
    const changed = structuredClone(resonance);
    changed.properties[0]!.defaultValue = 100;
    expect(() => catalog.load(changed)).toThrow(/new version/);
  });
  it('will not let one meaning feed another', () => {
    const catalog = createCatalog();
    catalog.load(resonance);
    let c = graph.addRune(createCircle('basic'), catalog.runes, 'resonance.bell', { x: 0, y: 0 }).circle;
    c = graph.addRune(c, catalog.runes, 'core.threshold-trigger', { x: 100, y: 0 }).circle;
    expect(graph.connectionProblem(c, catalog.runes, { nodeId: 'rune-1', portId: 'tone' }, { nodeId: 'rune-2', portId: 'level' }))
      .toBe('Frequency cannot feed energy quantity without a conversion.');
  });
});

describe('project files', () => {
  it('survives save and reload unchanged in a fresh catalog', () => {
    const { project } = resonanceProject();
    const saved = serialiseProject(project);
    const fresh = createCatalog();
    const result = loadProject(saved, fresh);
    expect(result.ok && result.project).toEqual(project);
    if (result.ok) expect(serialiseProject(createProject(result.project.circles, fresh, result.project))).toBe(saved);
  });
  it('records the definition versions used', () => {
    const { uses } = resonanceProject().project;
    expect(uses.runes).toEqual([{ id: 'core.amplifier', version: 1 }, { id: 'resonance.bell', version: 1 }]);
    expect(uses.domains.map((d) => d.id)).toEqual(['energy', 'resonance']);
  });
  it('explains why a file is refused', () => {
    const reason = (change: (p: any) => void) => { const r = tampered(change); return r.ok ? 'loaded' : r.reason; };
    expect(reason((p) => { p.circles[0].runes[0].definitionVersion = 2; })).toMatch(/not available/);
    expect(reason((p) => { p.circles[0].runes[1].configuration.gain = 99; })).toMatch(/out of range/);
    expect(reason((p) => { p.circles[0].runes[1].position.x = 'left'; })).toMatch(/expected a number/);
    expect(reason((p) => { p.extra = 1; })).toMatch(/unknown field/);
    expect(reason((p) => { p.version = 9; })).toMatch(/newer/);
    expect(loadProject('{', createCatalog())).toEqual({ ok: false, reason: 'The file is not valid JSON.' });
  });
  it('runs migrations in order', () => {
    const old = { format: 'enmajutsu-project', version: 1, title: 'x' };
    const out = migrate(old, { 1: ({ title, ...d }) => ({ ...d, name: title }), 2: (d) => ({ ...d, added: true }) }, 3);
    expect(out).toEqual({ format: 'enmajutsu-project', version: 3, name: 'x', added: true });
    expect(() => migrate(old, {}, 2)).toThrow(/no migration/);
  });
});
