import { expect, it } from 'vitest';
import { createCatalog } from '../../src/engine/builtins';
import { activate, newDomain } from '../../src/engine/domainLife';
import { inspect } from '../../src/engine/inspect';
import { blankInteraction, type DraftInteraction } from '../../src/engine/interactionDraft';

const check = (patch: Partial<DraftInteraction>, laws: string[] = [], both = true) => {
  const catalog = createCatalog();
  const draft = { ...blankInteraction('i1'), name: 'Hum', domains: ['elemental'], cost: 10, ...patch };
  expect(activate(catalog, { ...newDomain(), id: 'resonance', name: 'Resonance' }, [], [], [draft])).toEqual([]);
  const own = catalog.domains.get('resonance')!;
  return inspect(catalog, both ? [own, catalog.domains.get('elemental')!] : [own], { laws, pins: [] }).filter((f) => f.subject === 'Hum');
};

it('reports what an interaction would use', () => {
  expect(check({})[0]!.explanation).toBe('Can run. Uses 10 E of a 100 E packet.');
});
it('says what is missing', () => {
  expect(check({}, [], false)[0]!.explanation).toContain('Also needs Elemental');
  expect(check({ laws: ['Calm'] })[0]).toMatchObject({ severity: 'warning', explanation: 'The law Calm is not switched on.' });
});
it('warns about the stability it leaves', () => {
  expect(check({ stabilityCost: 0.6 }).map((f) => f.explanation)).toContain('Leaves stability low. Intensity would be halved.');
});
it('finds no problems in the built-in domains', () => {
  const catalog = createCatalog();
  expect(inspect(catalog, catalog.domains.list(), { laws: [], pins: [] }).filter((f) => f.severity === 'problem')).toEqual([]);
});
