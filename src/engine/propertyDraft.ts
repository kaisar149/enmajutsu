/**
 * Properties being authored inside a domain draft (roadmap 8.2). Numbers stay as typed text until
 * the draft is built, so a half-typed value is never silently changed.
 */
import { PACKET_MEANING, PACKET_UNIT } from '../model/meaning';
import { id as idCheck } from '../model/schema';
import type { DomainDefinition, PropertyDefinition, PropertyScope, PropertyValue, Ref, StorageType } from '../model/types';
import { describe, dimension, same, UNIT_PATTERN, UNKNOWN_UNIT } from '../model/units';
import { diagnostic, type Diagnostic } from './diagnostics';
import { canonical, type Catalog } from './registry';

export interface DraftProperty {
  key: string;
  /** Set once published: the id then stays, whatever the property is renamed to. */
  publishedId?: string;
  name: string;
  type: StorageType;
  semantic: string;
  unit: string;
  scope: PropertyScope;
  mutable: boolean;
  description: string;
  defaultText: string;
  minText: string;
  maxText: string;
}

export const TYPES: readonly StorageType[] = ['number', 'boolean', 'string', 'vector3'];
export const SCOPES: readonly PropertyScope[] = ['packet', 'rune', 'entity', 'region', 'world'];
export const DEFAULT_TEXT: Record<StorageType, string> = { number: '0', boolean: 'false', string: '', vector3: '0, 0, 0' };
/** These meanings combine with any other, so they fix no unit. */
const PLAIN = new Set(['ratio', 'multiplier', 'gain', 'scalar']);

export const blankProperty = (key: string): DraftProperty => ({
  key, name: '', type: 'number', semantic: '', unit: '1', scope: 'rune', mutable: true, description: '',
  defaultText: '0', minText: '', maxText: '',
});

export function toDraftProperty(p: PropertyDefinition, key: string): DraftProperty {
  const v = p.defaultValue;
  return {
    key, publishedId: p.id, name: p.name, type: p.type, semantic: p.semantic, unit: p.unit ?? '', scope: p.scope,
    mutable: p.mutable, description: p.description,
    defaultText: typeof v === 'object' ? `${v.x}, ${v.y}, ${v.z}` : String(v),
    minText: p.minimum === undefined ? '' : String(p.minimum), maxText: p.maximum === undefined ? '' : String(p.maximum),
  };
}

const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const propertyId = (domainId: string, p: DraftProperty): string =>
  p.publishedId ?? `${domainId}.${slug(p.name)}`.slice(0, 80);

const numberFrom = (s: string): number | undefined => (s.trim() && Number.isFinite(Number(s)) ? Number(s) : undefined);

function valueFrom(type: StorageType, s: string): PropertyValue | undefined {
  if (type === 'string') return s;
  if (type === 'boolean') return s === 'true' ? true : s === 'false' ? false : undefined;
  if (type === 'number') return numberFrom(s);
  const [x, y, z, ...more] = s.split(',').map(numberFrom);
  return x === undefined || y === undefined || z === undefined || more.length ? undefined : { x, y, z };
}

/** The unit already used for a meaning, by the packet or by another registered or drafted property. */
function meaningUnit(catalog: Catalog, meaning: string, others: PropertyDefinition[]): string | undefined {
  if (PLAIN.has(meaning)) return undefined;
  const packet = Object.keys(PACKET_MEANING).find((k) => PACKET_MEANING[k] === meaning);
  if (packet) return PACKET_UNIT[packet];
  return [...catalog.properties.list(), ...others].find((p) => p.semantic === meaning && p.unit && p.unit !== UNKNOWN_UNIT)?.unit;
}

export interface Built {
  /** The domain with its property references filled in. */
  domain: DomainDefinition;
  /** Property versions that do not exist yet. */
  fresh: PropertyDefinition[];
  /** What activating will do with each drafted property, by key. */
  outcome: Record<string, { id: string; version: number; change: 'new' | 'changed' | 'unchanged' }>;
  /** Located at `property.<key>.<field>`. */
  problems: Diagnostic[];
}

export function buildProperties(catalog: Catalog, domain: DomainDefinition, own: readonly DraftProperty[]): Built {
  const problems: Diagnostic[] = [], fresh: PropertyDefinition[] = [], refs: Ref[] = [];
  const outcome: Built['outcome'] = {};
  const taken = new Set<string>();
  for (const d of own) {
    const add = (field: string, explanation: string, remediation: string) =>
      problems.push(diagnostic(`property.${field}`, `property.${d.key}.${field}`, explanation, remediation));
    const before = problems.length;
    const id = propertyId(domain.id, d);
    const latest = catalog.properties.get(id);
    if (!d.name.trim() || !slug(d.name)) add('name', 'The property has no name.', 'Name it, using at least one letter or digit.');
    else if (taken.has(id)) add('name', 'Two properties have the same id.', 'Give them different names.');
    else if (latest && latest.domain !== domain.id) add('name', `The id ${id} belongs to another domain.`, 'Choose another name.');
    taken.add(id);
    try { idCheck(d.semantic, 'meaning'); } catch { add('semantic', 'The meaning is missing or has characters that are not allowed.', 'Use lower case letters, digits and hyphens, such as wave-pitch.'); }

    const value = valueFrom(d.type, d.defaultText);
    if (value === undefined) add('default', `The default is not a ${d.type}.`, d.type === 'vector3' ? 'Write three numbers separated by commas.' : 'Correct the default.');
    let minimum: number | undefined, maximum: number | undefined;
    if (d.type === 'number') {
      const unit = d.unit.trim();
      if (!UNIT_PATTERN.test(unit) || unit === UNKNOWN_UNIT) add('unit', 'A number needs a unit.', 'Write a unit such as E, E/s or m, or 1 if it has none.');
      else {
        const used = meaningUnit(catalog.fork(), d.semantic, fresh);
        if (used && latest?.semantic !== d.semantic && !same(dimension(used), dimension(unit))) {
          add('unit', `${d.semantic} is measured in ${describe(dimension(used))}, not ${describe(dimension(unit))}.`, 'Use that unit, or give this a different meaning.');
        }
      }
      minimum = numberFrom(d.minText);
      maximum = numberFrom(d.maxText);
      if (d.minText.trim() && minimum === undefined) add('minimum', 'The minimum is not a number.', 'Correct it or leave it empty.');
      if (d.maxText.trim() && maximum === undefined) add('maximum', 'The maximum is not a number.', 'Correct it or leave it empty.');
      if (minimum !== undefined && maximum !== undefined && minimum > maximum) add('maximum', 'The maximum is below the minimum.', 'Swap or correct the limits.');
      else if (typeof value === 'number' && (value < (minimum ?? -Infinity) || value > (maximum ?? Infinity))) add('default', 'The default is outside the range.', 'Change the default or the range.');
    }
    if (problems.length > before) continue;

    const candidate: PropertyDefinition = {
      id, version: latest?.version ?? 1, name: d.name.trim(), type: d.type, semantic: d.semantic, domain: domain.id,
      ...(d.type === 'number' ? { unit: d.unit.trim() } : {}), scope: d.scope, defaultValue: value!,
      ...(minimum === undefined ? {} : { minimum }), ...(maximum === undefined ? {} : { maximum }),
      mutable: d.mutable, description: d.description,
    };
    const change = !latest ? 'new' : canonical(latest) === canonical(candidate) ? 'unchanged' : 'changed';
    if (change === 'changed') candidate.version = Math.max(...catalog.properties.versions(id)) + 1;
    if (change !== 'unchanged') fresh.push(candidate);
    refs.push({ id, version: candidate.version });
    outcome[d.key] = { id, version: candidate.version, change };
  }
  const reused = domain.properties.filter((r) => !taken.has(r.id));
  return { domain: { ...domain, properties: [...reused, ...refs] }, fresh, outcome, problems };
}
