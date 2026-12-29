import { describe, expect, it } from 'vitest';
import { createCatalog } from '../../src/engine/builtins';
import { activate, draftProblems, exportDomain, importDomains, newDomain, nextVersion } from '../../src/engine/domainLife';
import { publish } from '../../src/model/publish';

const resonance = () => ({ ...newDomain(), id: 'resonance', name: 'Resonance', colour: '#e39aa6' });

describe('domain lifecycle', () => {
  it('activates a valid draft and keeps old versions unchanged', () => {
    const catalog = createCatalog();
    expect(activate(catalog, resonance())).toEqual([]);
    const second = { ...nextVersion(catalog, catalog.domains.get('resonance')!), description: 'Hums.' };
    expect(activate(catalog, second)).toEqual([]);
    expect(catalog.domains.versions('resonance')).toEqual([1, 2]);
    expect(catalog.domains.get('resonance', 1)!.description).toBe('');
  });

  it('refuses a nameless, reserved, taken or stale draft and changes nothing', () => {
    const catalog = createCatalog();
    activate(catalog, resonance());
    const before = catalog.customDefinitions();
    const where = (d: ReturnType<typeof resonance>) => draftProblems(catalog, d).map((p) => p.location);
    expect(where({ ...resonance(), id: 'x', name: ' ' })).toEqual(['name']);
    expect(where({ ...resonance(), id: 'temporal', version: 2 })).toEqual(['id']);
    expect(where({ ...resonance(), id: 'user' })).toEqual(['id']);
    expect(where(resonance())).toEqual(['id']);
    expect(where({ ...resonance(), version: 4 })).toEqual(['version']);
    expect(draftProblems(catalog, { ...resonance(), id: 'y', colour: 'red' })).not.toEqual([]);
    expect(catalog.customDefinitions()).toEqual(before);
  });

  it('round-trips a domain package, with dependencies, into another catalog', () => {
    const from = createCatalog();
    activate(from, { ...resonance(), compatibleDomains: ['energy'] });
    const pack = exportDomain(from, 'resonance', 1);
    const to = createCatalog();
    expect(importDomains(to, JSON.stringify(pack)).ok).toBe(true);
    expect(to.domains.get('resonance')).toEqual(from.domains.get('resonance'));
  });

  it('exports the runes, operations and properties a domain owns', () => {
    const from = createCatalog();
    from.load(publish({ inputs: [{ name: 'gain', value: 2, meaning: '' }], expr: ['*', 'gain', 2], output: { meaning: '' }, tests: [] } as never, { name: 'Twice', target: 'intensity', bind: {} }));
    const pack = exportDomain(from, 'user', 1);
    expect(pack.definitions.runes.map((r) => r.id)).toEqual(['user.twice']);
    const to = createCatalog();
    expect(importDomains(to, JSON.stringify(pack)).ok).toBe(true);
    expect(to.customDefinitions()).toEqual(from.customDefinitions());
  });

  it('rejects a bad package without partial registration', () => {
    const from = createCatalog();
    activate(from, resonance());
    const good = exportDomain(from, 'resonance', 1);
    const catalog = createCatalog();
    const bad = [
      'not json',
      JSON.stringify({ ...good, dependencies: { ...good.dependencies, domains: [{ id: 'gone', version: 1 }] } }),
      JSON.stringify({ ...good, definitions: { ...good.definitions, domains: [...good.definitions.domains, { ...good.definitions.domains[0]!, id: 'temporal', version: 2 }] } }),
      JSON.stringify({ ...good, definitions: { ...good.definitions, domains: [...good.definitions.domains, { ...good.definitions.domains[0]!, id: 'other', compatibleDomains: ['gone'] }] } }),
    ];
    for (const source of bad) expect(importDomains(catalog, source).ok).toBe(false);
    expect(catalog.customDefinitions().domains).toEqual([]);
  });
});
