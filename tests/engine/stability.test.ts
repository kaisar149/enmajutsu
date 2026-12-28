import { expect, it } from 'vitest';
import { createCatalog } from '../../src/engine/builtins';
import { compatibility } from '../../src/engine/compat';
import { parseLaw } from '../../src/engine/laws/law';
import { lawVocabulary } from '../../src/engine/laws/vocab';
import texts from '../../src/model/definitions/laws.json';

const c = createCatalog();
const get = (id: string) => c.domains.list().find((d) => d.id === id)!;
it('reports interaction laws and instability', () => {
  const unstable = parseLaw('LAW: u\nSCOPE: interaction temporal biological\nTHEN: stability = 0.6');
  const r = compatibility(get('temporal'), get('biological'), [...texts.map((t) => parseLaw(t, lawVocabulary(createCatalog()))), unstable]);
  expect(r.interactions).toEqual(['Quickened growth', 'u']);
  expect(r.stability).toBe('moderate');
});
