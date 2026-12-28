import { describe, expect, it } from 'vitest';
import { createCatalog } from '../../src/engine/builtins';
import { resolveDependencies } from '../../src/engine/dependencies';
import { loadProjectDetailed } from '../../src/engine/project';
import resonance from '../fixtures/resonance.json';

describe('Stage 7.7 diagnostics and dependency resolution', () => {
  it('reports stable structured diagnostics for unresolved project references', () => {
    const project = {
      format: 'enmajutsu-project', version: 2, id: 'p', name: 'P',
      uses: { domains: [], properties: [], operations: [], runes: [{ id: 'missing.rune', version: 4 }] },
      definitions: { domains: [], properties: [], operations: [], runes: [] }, circles: [], world: {}, laws: [], experiments: [], discoveries: [],
    };
    const result = loadProjectDetailed(JSON.stringify(project), createCatalog());
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.diagnostics[0]).toMatchObject({ code: 'reference.unresolved', severity: 'error', location: 'project' });
  });

  it('resolves exact versions and reports missing dependencies deterministically', () => {
    const catalog = createCatalog();
    catalog.load(resonance);
    const manifest = { format: 'enmajutsu-package' as const, version: 1 as const, id: 'test', dependencies: {
      domains: [{ id: 'resonance', version: 1 }, { id: 'resonance', version: 2 }],
      properties: [], operations: [], runes: [],
    } };
    expect(resolveDependencies(manifest, catalog)).toMatchObject([
      { code: 'dependency.unresolved', reference: { id: 'resonance', version: 2 } },
    ]);
  });

  it('keeps every live registry unchanged when a package fails late validation', () => {
    const catalog = createCatalog();
    catalog.load(resonance);
    const before = catalog.customDefinitions();
    const bad = structuredClone(resonance);
    bad.runes[0]!.ports.push({ ...bad.runes[0]!.ports[0]!, id: bad.runes[0]!.ports[0]!.id });
    expect(catalog.loadDetailed(bad).ok).toBe(false);
    expect(catalog.customDefinitions()).toEqual(before);
  });
});
