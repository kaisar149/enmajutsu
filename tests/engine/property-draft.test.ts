import { describe, expect, it } from 'vitest';
import { createCatalog } from '../../src/engine/builtins';
import { activate, exportDomain, importDomains, newDomain, nextVersion } from '../../src/engine/domainLife';
import { blankProperty, buildProperties, toDraftProperty } from '../../src/engine/propertyDraft';

const domain = () => ({ ...newDomain(), id: 'resonance', name: 'Resonance' });
const pitch = () => ({ ...blankProperty('p1'), name: 'Pitch', semantic: 'pitch', unit: 'Hz', defaultText: '440', minText: '0' });

describe('property authoring', () => {
  it('publishes own properties beside reused ones, and versions only what changed', () => {
    const catalog = createCatalog();
    const reused = { id: 'time', version: 1 };
    expect(activate(catalog, { ...domain(), properties: [reused] }, [pitch()])).toEqual([]);
    expect(catalog.domains.get('resonance')!.properties).toEqual([reused, { id: 'resonance.pitch', version: 1 }]);
    const published = toDraftProperty(catalog.properties.get('resonance.pitch')!, 'p1');
    const next = () => nextVersion(catalog, catalog.domains.get('resonance')!);
    expect(buildProperties(catalog, next(), [published]).outcome.p1!.change).toBe('unchanged');
    expect(activate(catalog, next(), [{ ...published, name: 'Tone', defaultText: '220' }])).toEqual([]);
    expect(catalog.properties.versions('resonance.pitch')).toEqual([1, 2]);
    expect(catalog.properties.get('resonance.pitch', 1)!.defaultValue).toBe(440);
  });

  it('accepts each storage type', () => {
    const catalog = createCatalog();
    const own = [
      { ...blankProperty('p1'), name: 'On', semantic: 'on', type: 'boolean' as const, defaultText: 'true' },
      { ...blankProperty('p2'), name: 'Word', semantic: 'word', type: 'string' as const, defaultText: 'hum' },
      { ...blankProperty('p3'), name: 'Axis', semantic: 'axis', type: 'vector3' as const, defaultText: '1, 0, -1' },
    ];
    expect(activate(catalog, domain(), own)).toEqual([]);
    expect(catalog.properties.get('resonance.axis')!.defaultValue).toEqual({ x: 1, y: 0, z: -1 });
    expect(toDraftProperty(catalog.properties.get('resonance.axis')!, 'p3').defaultText).toBe('1, 0, -1');
  });

  it('locates each mistake on its field and registers nothing', () => {
    const catalog = createCatalog();
    const where = (patch: object) => buildProperties(catalog, domain(), [{ ...pitch(), ...patch }]).problems.map((p) => p.location.split('.')[2]);
    expect(where({ name: '' })).toEqual(['name']);
    expect(where({ semantic: 'Bad Meaning' })).toEqual(['semantic']);
    expect(where({ unit: '' })).toEqual(['unit']);
    expect(where({ semantic: 'temperature', unit: 'm' })).toEqual(['unit']);
    expect(where({ defaultText: 'x' })).toEqual(['default']);
    expect(where({ defaultText: '-1' })).toEqual(['default']);
    expect(where({ maxText: '-5' })).toEqual(['maximum']);
    expect(where({ type: 'vector3', defaultText: '1, 2' })).toEqual(['default']);
    expect(activate(catalog, domain(), [pitch(), { ...pitch(), key: 'p2' }])).not.toEqual([]);
    expect(catalog.customDefinitions().properties).toEqual([]);
  });

  it('carries authored and reused properties through a package', () => {
    const from = createCatalog();
    activate(from, domain(), [pitch()]);
    activate(from, { ...newDomain(), id: 'echo', name: 'Echo', properties: [{ id: 'resonance.pitch', version: 1 }] });
    const to = createCatalog();
    expect(importDomains(to, JSON.stringify(exportDomain(from, 'echo', 1))).ok).toBe(true);
    expect(to.properties.get('resonance.pitch')).toEqual(from.properties.get('resonance.pitch'));
  });
});
