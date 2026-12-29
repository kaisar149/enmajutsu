import { expect, it } from 'vitest';
import { createCatalog } from '../../src/engine/builtins';
import { meaningProblem } from '../../src/model/meaning';
import resonance from '../fixtures/resonance.json';

it('rejects mixed units even where meanings cancel out', () => {
  const units = { rate: 'E/s', room: 'E' }, meanings = { rate: 'scalar', room: 'scalar' };
  expect(meaningProblem([{ write: 'intensity', value: ['+', 'rate', 'room'] }], [], meanings, units)).toContain('units');
  expect(meaningProblem([{ write: 'intensity', value: ['*', 'temperature', 'intensity'] }], [], {})).toContain('units');
  expect(meaningProblem([{ write: 'intensity', value: ['/', 'room', 'room'] }], [], meanings, units)).toBe('');
  expect(meaningProblem([], ['room'], meanings, units, ['E/s'])).toContain('needs E/s');
});

it('requires a unit on numbers and a scope on every property', () => {
  for (const key of ['unit', 'scope'] as const) {
    const pack = structuredClone(resonance) as { properties: Record<string, unknown>[] };
    delete pack.properties[0]![key];
    expect(createCatalog().loadDetailed(pack).ok).toBe(false);
  }
});
