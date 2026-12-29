import { expect, it } from 'vitest';
import { createCatalog } from '../../src/engine/builtins';
import { applyLaws, parseLaw } from '../../src/engine/laws/law';
import { lawVocabulary, ownedScopes } from '../../src/engine/laws/vocab';
import { apply, createWorld } from '../../src/engine/world';
import texts from '../../src/model/definitions/laws.json';

const catalog = createCatalog();
const laws = texts.map((t) => parseLaw(t, lawVocabulary(catalog)));

it('keeps a local time rate until a law replaces it', () => {
  const world = createWorld();
  const release = (element: string, domain: string) => {
    const r = applyLaws(laws, { intensity: 1000, stability: 1000, quantity: 1000 }, { [element]: 1000 }, [domain]);
    return apply(world, 'entity-1', ownedScopes(catalog), r.v as Record<string, number>, r.written);
  };
  expect(release('time', 'temporal')).toContainEqual({ property: 'region-1.rate', from: 1000, to: 2000 });
  expect(release('fire', 'elemental')).toEqual([]);
  expect(world.regions['region-1']!.rate).toBe(2000);
});
