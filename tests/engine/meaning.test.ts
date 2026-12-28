import { expect, it } from 'vitest';
import { createCatalog } from '../../src/engine/builtins';
import { meaningProblem } from '../../src/model/meaning';

it('refuses to mix meanings unless converted', () => {
  const rate = { rate: 'time-rate' };
  expect(meaningProblem([{ write: 'temperature', value: 'rate' }], [], rate)).toContain('mixes temperature with time-rate');
  expect(meaningProblem([], [['+', 'temperature', 'rate']], rate)).not.toBe('');
  expect(meaningProblem([{ write: 'temperature', value: ['as', 'temperature', 'rate'] }], [], rate)).toBe('');
});
it('gives every property an owner', () => expect(createCatalog().properties.list().every((p) => p.scope)).toBe(true));
