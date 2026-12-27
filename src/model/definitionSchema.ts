import { bool, fail, id, isRecord, list, matching, num, object, oneOf, text, version, type Check } from './schema';

const any: Check = () => {};
export const ref = object({ id, version });

const port = object(
  { id, name: text, type: oneOf('energy', 'signal', 'structural'), direction: oneOf('input', 'output') },
  { acceptedElements: list(text), capacity: num, semantic: id },
);

// Default values are checked against the storage type by the registry.
const property = object(
  { id, version, name: text, type: oneOf('number', 'boolean', 'string', 'vector3'), semantic: id, domain: id, defaultValue: any, mutable: bool, description: text },
  { unit: text, minimum: num, maximum: num },
);

const BEHAVIOURS: Record<string, Record<string, Check>> = {
  emit: { rate: id }, amplify: { gain: id, costPerGain: num, stabilityPerGain: num }, store: { capacity: id }, threshold: { level: id }, release: {},
};
const behaviour: Check = (v, p) => {
  const kind = isRecord(v) && typeof v.kind === 'string' && Object.hasOwn(BEHAVIOURS, v.kind) ? v.kind : fail(p, 'unknown behaviour');
  object({ kind: text, ...BEHAVIOURS[kind] })(v, p);
};

const operation = object(
  {
    id, version, name: text, domain: id, inputs: list(port), outputs: list(port), requiredProperties: list(ref), modifiedProperties: list(ref),
    executionMode: oneOf('continuous', 'event', 'hybrid'), operationType: oneOf('property', 'transformation', 'relationship', 'rule'),
  },
  { behaviour, resourceCost: object({ energy: num }), stabilityCost: num },
);

const domain = object({
  id, version, name: text, description: text, properties: list(ref), operations: list(ref), laws: list(id), compatibleDomains: list(id),
  interactions: list(object({ id, withDomain: id, description: text })), tags: list(text), author: text,
});

const rune = object({
  id, version, name: text, category: text, description: text,
  colour: matching(/^#[0-9a-fA-F]{6}$/, 'a colour like #8fb8e6'),
  glyph: matching(/^[MmLlHhVvCcSsQqTtAaZz0-9 ,.+-]*$/, 'an SVG path'),
  ports: list(port),
  properties: list(object({ id, version }, { defaultValue: any, minimum: num, maximum: num })),
  execution: object({}, { continuous: bool, eventDriven: bool }),
  operations: list(ref),
});

export const definitionPackage = object({ domains: list(domain), properties: list(property), operations: list(operation), runes: list(rune) });
