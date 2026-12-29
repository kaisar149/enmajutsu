import { expect, it } from 'vitest';
import { createCatalog } from '../../src/engine/builtins';
import { lawVocabulary } from '../../src/engine/laws/vocab';
import { createProject, loadProject, loadProjectDetailed, serialiseProject } from '../../src/engine/project';
import { createCircle } from '../../src/engine/templates';
import resonance from '../fixtures/resonance.json';

const newer = (catalog = createCatalog()) => ({ domains: [], operations: [], runes: [], properties: [{ ...catalog.properties.get('growth')!, version: 2, defaultValue: 5 }] });
const project = () => createProject([createCircle('basic')], createCatalog(), { id: 'p', name: 'p' });

it('keeps a saved project on the property versions, laws and reactions it was saved with', () => {
  const catalog = createCatalog();
  catalog.load(newer());
  const result = loadProject(serialiseProject(project()), catalog);
  if (!result.ok) throw new Error(result.reason);
  const { rules } = result.project;
  expect(lawVocabulary(catalog, rules.properties).growth).toBe(0);
  expect(lawVocabulary(catalog).growth).toBe(5000);
  expect([rules.laws.length, rules.reactions[0]!.id]).toEqual([3, 'core.steam']);
  // Saving again must not move the pins.
  expect(createProject([createCircle('basic')], catalog, { id: 'p', name: 'p' }, result.project).rules).toEqual(rules);
});

it('migrates a version 2 file, adding rules, scope and units', () => {
  const old = JSON.parse(serialiseProject(project()));
  delete old.rules;
  old.version = 2;
  old.definitions = JSON.parse(JSON.stringify(resonance), (k, v) => (k === 'scope' || k === 'unit' ? undefined : v));
  const catalog = createCatalog();
  const result = loadProject(JSON.stringify(old), catalog);
  if (!result.ok) throw new Error(result.reason);
  expect(catalog.properties.get('resonance.frequency')).toMatchObject({ scope: 'rune', unit: '?' });
  expect(result.project.rules.laws).toHaveLength(3);
});

it('registers nothing when a later check fails, and says what to do', () => {
  const bad = { ...project(), definitions: resonance, laws: [{ text: 'garbage', on: true }] };
  const catalog = createCatalog();
  const result = loadProjectDetailed(JSON.stringify(bad), catalog);
  expect(result.ok).toBe(false);
  expect(catalog.domains.get('resonance')).toBeUndefined();
  if (!result.ok) expect(result.diagnostics[0]!.remediation).not.toBe('');
});

it('still opens an old custom source whose rate had no unit', () => {
  const old = JSON.parse(serialiseProject(project()));
  delete old.rules;
  old.version = 2;
  old.definitions = { domains: [], runes: [],
    properties: [{ id: 'old.rate', version: 1, name: 'Rate', type: 'number', semantic: 'energy-rate', domain: 'energy', defaultValue: 1, mutable: true, description: '' }],
    operations: [{ id: 'old.emit', version: 1, name: 'Emit', domain: 'energy', inputs: [], outputs: [], requiredProperties: [{ id: 'old.rate', version: 1 }], modifiedProperties: [],
      executionMode: 'continuous', operationType: 'transformation', behaviour: { kind: 'program', source: 'old.rate' } }] };
  old.definitions.runes = [{ id: 'old.source', version: 1, name: 'Old', category: 'Sources', description: '', colour: '#888888', glyph: '', ports: [],
    properties: [{ id: 'old.rate', version: 1 }], execution: {}, operations: [{ id: 'old.emit', version: 1 }] }];
  const result = loadProject(JSON.stringify(old), createCatalog());
  expect(result.ok ? '' : result.reason).toBe('');
});
