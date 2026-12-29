import { describe, expect, it } from 'vitest';
import { createCatalog } from '../../src/engine/builtins';
import { activate, exportDomain, importDomains, newDomain } from '../../src/engine/domainLife';
import { connect, addRune } from '../../src/engine/graph';
import { blankInteraction, toDraftInteraction, type DraftInteraction } from '../../src/engine/interactionDraft';
import { blankOperation, type DraftOperation } from '../../src/engine/operationDraft';
import { blankProperty } from '../../src/engine/propertyDraft';
import { authored, currentRules } from '../../src/engine/rules';
import { createProject, loadProject, serialiseProject } from '../../src/engine/project';
import { compile } from '../../src/engine/sim/compile';
import { energyInSystem, run } from '../../src/engine/sim/simulate';
import { createCircle } from '../../src/engine/templates';
import type { Catalog } from '../../src/engine/registry';

const def = { ...newDomain(), id: 'resonance', name: 'Resonance' };
const own = [{ ...blankProperty('p1'), name: 'Pitch', semantic: 'wave-pitch', defaultText: '3' }];
const tune: DraftOperation = { ...blankOperation('o1'), name: 'Tune', inputs: [{ name: 'pitch', source: 'own:p1' }], outputs: [{ target: 'frequency', expr: ['as', 'frequency', 'pitch'] }] };
const ring = (patch: Partial<DraftInteraction> = {}): DraftInteraction => ({
  ...blankInteraction('i1'), name: 'Ringing flame', domains: ['elemental'], inputs: [{ name: 'pitch', source: 'own:p1' }],
  outputs: [{ target: 'temperature', expr: ['as', 'temperature', ['*', 'pitch', 100]] }], cost: ['*', 'quantity', 0.1], ...patch,
});

/** fire > tune > output, an open channel. */
function circuit(catalog: Catalog) {
  let c = createCircle('basic');
  const ids = ['core.fire-generator', 'resonance.tune', 'core.output'].map((d) => {
    const added = addRune(c, catalog.runes, d, { x: 0, y: 0 });
    c = added.circle;
    return added.runeId;
  });
  for (const [a, b] of [[0, 1], [1, 2]]) {
    const r = connect(c, catalog.runes, { nodeId: ids[a!]!, portId: 'out' }, { nodeId: ids[b!]!, portId: 'in' });
    if (!r.ok) throw new Error(r.reason);
    c = r.circle;
  }
  return c;
}
const simulate = (catalog: Catalog) => {
  const { reactions, operations } = authored(currentRules(catalog), catalog);
  return run({ ...compile(circuit(catalog), catalog), reactions, operations }, 30);
};
const make = (i = ring()) => {
  const catalog = createCatalog();
  expect(activate(catalog, def, own, [tune], [i])).toEqual([]);
  return catalog;
};

describe('authored interactions', () => {
  it('change the release, charge energy and keep the ledger balanced', () => {
    const { state, records } = simulate(make());
    expect(state.reactions[0]).toMatchObject({ name: 'Ringing flame', status: 'applied' });
    expect(records.find((r) => r.action === 'transformed' && r.changes.some((c) => c.property === 'temperature' && c.to === 300_000 && c.from === 0))).toBeDefined();
    expect(records.filter((r) => r.action === 'transformed').at(-1)!.constraints[0]).toContain('resonance.ringing-flame: applied');
    const { produced, released, cost, overflow, dissipated } = state.ledger;
    expect(state.ledger.cost).toBeGreaterThan(0);
    expect(released + cost + overflow + dissipated + energyInSystem(state)).toBe(produced);
  });

  it('lose the energy on failure only when told to', () => {
    const conditions = [{ expr: ['>', 'pitch', 10] as ['>', string, number], reason: 'pitch too low' }];
    expect(simulate(make(ring({ conditions }))).state.ledger.released).toBeGreaterThan(0);
    const lost = simulate(make(ring({ conditions, onFail: 'dissipate' }))).state;
    expect([lost.ledger.released, lost.reactions[0]!.reason]).toEqual([0, 'pitch too low']);
    expect(lost.ledger.dissipated).toBe(lost.ledger.produced - energyInSystem(lost));
  });

  it('wait for a required law', () => {
    expect(simulate(make(ring({ laws: ['Nobody'] }))).state.reactions[0]!.reason).toBe('law Nobody is not switched on');
  });

  it('refuse a draft with no partner or a missing operation', () => {
    for (const patch of [{ domains: [] }, { operations: ['nope'] }]) {
      expect(activate(createCatalog(), def, own, [tune], [ring(patch)]).map((p) => p.location)).toContain('interaction.i1');
    }
  });

  it('reads back into the editor, and survives export and a project file', () => {
    const catalog = make();
    const published = catalog.interactions.get('resonance.ringing-flame')!;
    expect(toDraftInteraction(published, 'resonance', 'i1', () => 'own:p1')).toMatchObject({ domains: ['elemental'], cost: ['*', 'quantity', 0.1] });
    const other = createCatalog();
    expect(importDomains(other, JSON.stringify(exportDomain(catalog, 'resonance', 1))).ok).toBe(true);
    expect(simulate(other).state).toEqual(simulate(catalog).state);
    const saved = serialiseProject(createProject([circuit(catalog)], catalog, { id: 'p', name: 'p' }));
    const fresh = createCatalog();
    const result = loadProject(saved, fresh);
    expect(result.ok && result.project.rules.interactions).toEqual([{ id: published.id, version: 1 }]);
  });
});
