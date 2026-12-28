/** What happens when two domains meet: a trial release of 100 E at intensity 1. */
import type { DomainDefinition } from '../model/types';
import { applyLaws, type Law } from './laws/law';
import { stabilityLevel } from './sim/simulate';

export function compatibility(a: DomainDefinition, b: DomainDefinition, laws: Law[]) {
  const both = [a.id, b.id];
  const trial = applyLaws(laws, { intensity: 1000, stability: 1000, quantity: 100000 }, {}, both);
  const lacks = (x: DomainDefinition, y: DomainDefinition) => y.properties.filter((p) => !x.properties.some((q) => q.id === p.id)).map((p) => p.id);
  return {
    declared: a.compatibleDomains.includes(b.id) || b.compatibleDomains.includes(a.id),
    interactions: laws.filter((l) => l.scope === 2 && both.every((d) => l.domains.includes(d))).map((l) => l.name),
    missing: { [a.name]: lacks(a, b), [b.name]: lacks(b, a) },
    cost: (100000 - trial.v.quantity) / 1000,
    affordable: trial.failed !== 'cost',
    stability: stabilityLevel(trial.v.stability),
  };
}
