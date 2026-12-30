import type { Expr } from './program';
import type { Behaviour } from './types';
import { UNIT_PATTERN } from './units';
import { programProblem } from './program';
import { bool, fail, id, list, matching, num, object, oneOf, text, version, type Check } from './schema';

const any: Check = () => {};
export const ref = object({ id, version });

const port = object(
  { id, name: text, type: oneOf('energy', 'signal', 'structural'), direction: oneOf('input', 'output') },
  { acceptedElements: list(text), capacity: num, semantic: id },
);

// Default values are checked against the storage type by the registry.
const property = object(
  { id, version, name: text, type: oneOf('number', 'boolean', 'string', 'vector3'), semantic: id, domain: id, defaultValue: any, mutable: bool, description: text, scope: oneOf('packet', 'rune', 'entity', 'region', 'world') },
  { unit: matching(UNIT_PATTERN, 'a unit like E, E/s or 1'), minimum: num, maximum: num },
);

const behaviour: Check = object({ kind: oneOf('program') }, { source: any, capacity: any, steps: any, report: any, fire: any, discharge: bool });

const operationShape = object(
  {
    id, version, name: text, domain: id, inputs: list(port), outputs: list(port), requiredProperties: list(ref), modifiedProperties: list(ref),
    executionMode: oneOf('continuous', 'event', 'hybrid'), operationType: oneOf('property', 'transformation', 'relationship', 'rule'),
  },
  { behaviour, resourceCost: object({ energy: num }), stabilityCost: num },
);

const operation: Check = (v, p) => {
  operationShape(v, p);
  const o = v as { behaviour?: Behaviour; requiredProperties: { id: string }[] };
  const b = o.behaviour;
  if (!b) return;
  const names = o.requiredProperties.map((r) => r.id);
  const value = (e: Expr | undefined, extra: string[] = []) => (e === undefined ? '' : programProblem([{ write: 'temperature', value: e }], [...names, ...extra]));
  const problem = programProblem(b.steps ?? [], names) || value(b.source) || value(b.capacity) || value(b.report) || value(b.fire, ['signal']);
  if (problem) fail(`${p}.behaviour`, problem);
};

const domain = object({
  id, version, name: text, description: text, properties: list(ref), operations: list(ref), laws: list(id), compatibleDomains: list(id),
  interactions: list(object({ id, withDomain: id, description: text }, { version })), tags: list(text), author: text,
}, { colour: matching(/^#[0-9a-fA-F]{6}$/, 'a colour like #8fb8e6') });

const rune = object({
  id, version, name: text, category: text, description: text,
  colour: matching(/^#[0-9a-fA-F]{6}$/, 'a colour like #8fb8e6'),
  glyph: matching(/^[MmLlHhVvCcSsQqTtAaZz0-9 ,.+-]*$/, 'an SVG path'),
  ports: list(port),
  properties: list(object({ id, version }, { defaultValue: any, minimum: num, maximum: num })),
  execution: object({}, { continuous: bool, eventDriven: bool }),
  operations: list(ref),
});

const interaction = object(
  { id, version, name: text, priority: num, participants: list(id), product: (v, p) => { if (v !== '') id(v, p); }, steps: (v, p) => { if (!Array.isArray(v)) fail(p, 'expected a list'); } },
  { domains: list(id), requires: list(ref), laws: list(text), operations: list(ref), phase: oneOf('arrival','release'), onFail: oneOf('pass', 'dissipate'), onConflict: oneOf('reject', 'yield') },
);

export const definitionPackage = object(
  { domains: list(domain), properties: list(property), operations: list(operation), runes: list(rune) },
  { interactions: list(interaction) },
);
