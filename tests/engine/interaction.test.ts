import { expect, it } from 'vitest';
import { react, type Reaction } from '../../src/engine/interaction';
import { emitted, mix } from '../../src/engine/sim/packet';

const make = (id: string, priority: number, other: string, steps: Reaction['steps'] = []): Reaction =>
  ({ id, version: 1, name: id, priority, participants: ['fire', other], product: id, steps });
const input = mix(mix(emitted(1000, 'fire', 1), emitted(1000, 'water', 2)), emitted(1000, 'stone', 3));

it('gives contested fire to the higher priority in any list order', () => {
  const a = make('steam', 1, 'water'), b = make('lava', 0, 'stone');
  const r = react([b, a], input);
  expect(r).toEqual(react([a, b], input));
  expect(r.packet.composition).toEqual({ steam: 2000, stone: 1000 });
  expect(r.outcomes[1]).toMatchObject({ status: 'unavailable', reason: 'missing fire' });
});
it('rejects a second writer and a failing reaction without changing anything', () => {
  const big = mix(input, emitted(2000, 'fire', 4));
  const write = [{ write: 'temperature' as const, value: 5 }];
  const a = { ...make('a', 1, 'water', write), participants: ['fire', 'water'] };
  expect(react([a, make('b', 0, 'stone', write)], big).outcomes[1]!.reason).toBe('write conflict on temperature');
  const failed = react([make('c', 0, 'water', [{ consume: 'quantity' }, { require: 0, reason: 'no' }])], input);
  expect([failed.packet, failed.consumed]).toEqual([input, 0]);
});
