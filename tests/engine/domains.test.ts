import { expect, it } from 'vitest';
import { createCatalog } from '../../src/engine/builtins';
import { applyLaws, parseLaw } from '../../src/engine/laws/law';
import { lawVocabulary } from '../../src/engine/laws/vocab';
import texts from '../../src/model/definitions/laws.json';

const laws = texts.map((t) => parseLaw(t, lawVocabulary(createCatalog())));
const v = { intensity: 1000, stability: 1000, quantity: 10000 };
it('loads the new runes', () => expect(createCatalog().runes.get('core.time-generator', 1)).toBeDefined());
it('temporal acceleration speeds growth through a law', () => {
  expect(applyLaws(laws, v, {}, ['biological']).v.growth).toBe(1000);
  expect(applyLaws(laws, v, {}, ['biological', 'temporal']).v.growth).toBe(2000);
});
it('fire and water make steam', () => expect(applyLaws(laws, v, { fire: 1, water: 1 }).made).toEqual(['steam']));
