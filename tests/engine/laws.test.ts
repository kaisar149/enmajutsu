import { describe, expect, it } from 'vitest';
import { applyLaws, conflicts, parseLaw } from '../../src/engine/laws/law';

const v = { intensity: 1000, stability: 1000, quantity: 10000 };
const law = (name: string, body: string) => parseLaw(`LAW: ${name}\n${body}`);
describe('laws', () => {
  it('rejects bad text with a line number', () => expect(() => law('x', 'THEN: intensity *= alert(1)')).toThrow('Line 2'));
  it('applies the same result in any list order', () => {
    const a = law('a', 'THEN: intensity += 1'), b = law('b', 'PRIORITY: 1\nTHEN: intensity *= 3');
    expect(applyLaws([a, b], v, {})).toEqual(applyLaws([b, a], v, {}));
    expect(applyLaws([b, a], v, {}).v.intensity).toBe(6000);
  });
  it('charges cost and fails when unaffordable', () => {
    expect(applyLaws([law('c', 'THEN: intensity = 2\nCOST: energy = 3')], v, {}).v.quantity).toBe(7000);
    expect(applyLaws([law('d', 'THEN: intensity = 2\nCOST: energy = 30')], v, {}).failed).toBe('cost');
  });
  it('reports conflicting assignments', () => expect(conflicts([law('a', 'THEN: stability = 1'), law('b', 'THEN: stability = 0')])).toHaveLength(1));
});

describe('domain targeting', () => {
  const l = law('t', 'SCOPE: domain temporal\nTHEN: intensity = 3');
  it('applies only where the domain feeds in', () => {
    expect(applyLaws([l], v, {}, ['elemental']).v.intensity).toBe(1000);
    expect(applyLaws([l], v, {}, ['elemental', 'temporal']).v.intensity).toBe(3000);
  });
  it('needs the right number of names', () => expect(() => law('u', 'SCOPE: interaction temporal\nTHEN: intensity = 1')).toThrow('Line 2'));
});
