import { describe, expect, it } from 'vitest';
import { createCatalog } from '../../src/engine/builtins';
import { activate, exportDomain, importDomains, newDomain, nextVersion } from '../../src/engine/domainLife';
import { blankOperation, toDraftOperation, type DraftOperation } from '../../src/engine/operationDraft';
import { blankProperty } from '../../src/engine/propertyDraft';
import { runProgram } from '../../src/engine/sim/program';

const domain = () => ({ ...newDomain(), id: 'resonance', name: 'Resonance' });
const pitch = () => ({ ...blankProperty('p1'), name: 'Pitch', semantic: 'pitch', unit: 'Hz', defaultText: '440' });
const amplify = (): DraftOperation => ({
  ...blankOperation('o1'), name: 'Resonate',
  inputs: [{ name: 'pitch', source: 'own:p1' }, { name: 'strength', source: 'packet:intensity' }],
  values: [{ name: 'ratio', expr: ['/', 'pitch', ['as', 'pitch', 220]] }],
  conditions: [{ expr: ['>', 'ratio', 1], reason: 'pitch is too low' }],
  outputs: [{ target: 'intensity', expr: ['*', 'strength', ['as', 'intensity', 'ratio']] }],
  cost: 5, stabilityCost: 0.1,
});
const packet = { quantity: 100000, intensity: 1000, stability: 1000, temperature: 0, frequency: 0 };

describe('operation authoring', () => {
  it('publishes an operation and its rune, which the program runtime executes', () => {
    const catalog = createCatalog();
    expect(activate(catalog, domain(), [pitch()], [amplify()])).toEqual([]);
    const op = catalog.operations.get('resonance.resonate')!;
    expect(catalog.runes.get('resonance.resonate')!.properties.map((p) => p.id)).toEqual(['resonance.pitch']);
    const effect = runProgram(op.behaviour!.steps!, packet, { 'resonance.pitch': 440000 });
    expect(effect).toMatchObject({ failed: '', consumed: 5000, writes: { intensity: 2000, stability: 900 } });
    expect(runProgram(op.behaviour!.steps!, packet, { 'resonance.pitch': 100000 }).failed).toBe('pitch is too low');
  });

  it('reads a published operation back and versions only real changes', () => {
    const catalog = createCatalog();
    activate(catalog, domain(), [pitch()], [amplify()]);
    const back = toDraftOperation(catalog.operations.get('resonance.resonate')!, 'o1', () => 'own:p1')!;
    expect(back).toEqual({ ...amplify(), publishedId: 'resonance.resonate' });
    const own = [{ ...pitch(), publishedId: 'resonance.pitch' }];
    const next = () => ({ ...nextVersion(catalog, catalog.domains.get('resonance')!), properties: [], operations: [] });
    expect(activate(catalog, next(), own, [back])).toEqual([]);
    expect(catalog.operations.versions('resonance.resonate')).toEqual([1]);
    expect(activate(catalog, next(), own, [{ ...back, cost: 6 }])).toEqual([]);
    expect(catalog.operations.versions('resonance.resonate')).toEqual([1, 2]);
    expect(catalog.runes.versions('resonance.resonate')).toEqual([1, 2]);
  });

  it('refuses unit mistakes, unknown names, excess complexity and empty operations', () => {
    const catalog = createCatalog();
    const bad: Partial<DraftOperation>[] = [
      { outputs: [{ target: 'intensity', expr: 'pitch' }] },
      { outputs: [{ target: 'intensity', expr: 'missing' }] },
      { outputs: [{ target: 'intensity', expr: Array.from({ length: 70 }).reduce<any>((e) => ['+', e, 1], 1) }] },
      { outputs: [], cost: undefined, stabilityCost: undefined },
    ];
    for (const patch of bad) expect(activate(catalog, domain(), [pitch()], [{ ...amplify(), ...patch }])).not.toEqual([]);
    expect(catalog.customDefinitions().operations).toEqual([]);
  });

  it('travels in a package', () => {
    const from = createCatalog();
    activate(from, domain(), [pitch()], [amplify()]);
    const to = createCatalog();
    expect(importDomains(to, JSON.stringify(exportDomain(from, 'resonance', 1))).ok).toBe(true);
    expect(to.customDefinitions()).toEqual(from.customDefinitions());
  });
});
