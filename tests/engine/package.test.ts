import { expect, it } from 'vitest';
import { createCatalog } from '../../src/engine/builtins';
import { activate, exportDomain, importDomains, newDomain, type DomainPackage } from '../../src/engine/domainLife';
import { blankInteraction } from '../../src/engine/interactionDraft';

const LAW = 'LAW: Calm\nSCOPE: domain resonance\nTHEN: intensity = 2';
const made = () => {
  const catalog = createCatalog();
  const hum = { ...blankInteraction('i1'), name: 'Hum', domains: ['elemental'], cost: 10, laws: ['Calm'] };
  expect(activate(catalog, { ...newDomain(), id: 'resonance', name: 'Resonance' }, [], [], [hum])).toEqual([]);
  return exportDomain(catalog, 'resonance', 1, [LAW, 'LAW: Other\nTHEN: intensity = 3', 'nonsense']);
};
const refused = (change: (p: DomainPackage) => void) => {
  const pack = made(), catalog = createCatalog();
  change(pack);
  const before = catalog.customDefinitions();
  const result = importDomains(catalog, JSON.stringify(pack));
  expect(catalog.customDefinitions()).toEqual(before);
  return result.ok ? 'accepted' : result.diagnostics[0]!.code;
};

it('carries only the associated laws', () => {
  const result = importDomains(createCatalog(), JSON.stringify(made()));
  expect(result.ok && result.laws).toEqual([LAW]);
});
it('refuses an unreadable law and registers nothing', () => {
  expect(refused((p) => { p.laws = ['nonsense']; })).toBe('package.invalid_law');
});
it('refuses a reference it neither carries nor declares', () => {
  expect(refused((p) => { p.dependencies.domains = []; })).toBe('package.undeclared_dependency');
});
it('names a changed definition under an installed version', () => {
  const catalog = createCatalog();
  expect(importDomains(catalog, JSON.stringify(made())).ok).toBe(true);
  const changed = made();
  changed.definitions.domains[0]!.description = 'Different';
  const result = importDomains(catalog, JSON.stringify(changed));
  expect(!result.ok && result.diagnostics[0]!.explanation).toContain('resonance@1');
  expect(catalog.domains.get('resonance')!.description).toBe('');
});
