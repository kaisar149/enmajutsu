/**
 * Operations being authored inside a domain draft (roadmap 8.3). A draft compiles to the same
 * program steps any package may carry, and each published operation gets a rune to run it.
 */
import { meaningProblem } from '../model/meaning';
import { programProblem, READABLE, WRITABLE, type Expr, type Step, type Writable } from '../model/program';
import type { DomainDefinition, OperationDefinition, PortDefinition, PropertyDefinition, Ref, RuneSource } from '../model/types';
import { diagnostic, type Diagnostic } from './diagnostics';
import { canonical, type Catalog } from './registry';

/** `source` is `packet:<value>`, `own:<draft property key>` or `use:<property id>`. */
export interface DraftInput { name: string; source: string }
export interface DraftOperation {
  key: string;
  publishedId?: string;
  name: string;
  description: string;
  inputs: DraftInput[];
  values: { name: string; expr: Expr }[];
  conditions: { expr: Expr; reason: string }[];
  outputs: { target: Writable; expr: Expr }[];
  /** Energy taken from the packet. */
  cost?: Expr;
  /** Amount taken off the packet's stability, where 1 is fully stable. */
  stabilityCost?: Expr;
}

export const blankOperation = (key: string): DraftOperation =>
  ({ key, name: '', description: '', inputs: [], values: [], conditions: [], outputs: [] });

const STABILITY = 'stability_cost';
const reserved = (name: string) => (READABLE as readonly string[]).includes(name) || name === STABILITY || name.startsWith('out_');
const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const operationId = (domainId: string, o: DraftOperation): string => o.publishedId ?? `${domainId}.${slug(o.name)}`.slice(0, 80);

/** `read` turns an input's source into the name the program reads. */
export function toSteps(o: DraftOperation, read: (source: string) => string): Step[] {
  const atLeastZero = (name: string, what: string): Step => ({ require: ['>=', name, 0], reason: `${what} would be below zero` });
  return [
    ...o.inputs.map((i): Step => ({ let: i.name, value: read(i.source) })),
    ...o.values.map((v): Step => ({ let: v.name, value: v.expr })),
    ...o.conditions.map((c): Step => ({ require: c.expr, reason: c.reason })),
    ...(o.cost === undefined ? [] : [{ consume: o.cost }]),
    ...o.outputs.flatMap((w): Step[] => [
      { let: `out_${w.target}`, value: w.expr }, atLeastZero(`out_${w.target}`, w.target), { write: w.target, value: `out_${w.target}` },
    ]),
    ...(o.stabilityCost === undefined ? [] : [
      { let: STABILITY, value: o.stabilityCost }, atLeastZero(STABILITY, 'the stability cost'),
      { write: 'stability', value: ['-', 'stability', STABILITY] } as Step,
    ]),
  ];
}

/**
 * Reads a published operation back into the editor. Returns nothing for a program the editor could
 * not have written, so that one is never rewritten by accident.
 */
export function toDraftOperation(op: OperationDefinition, key: string, sourceOf: (propertyId: string) => string): DraftOperation | undefined {
  const b = op.behaviour;
  if (!b?.steps || b.source !== undefined || b.capacity !== undefined || b.fire !== undefined || b.report !== undefined || b.discharge) return;
  const properties = new Set(op.requiredProperties.map((r) => r.id));
  const draft: DraftOperation = { ...blankOperation(key), publishedId: op.id, name: op.name };
  const reads = new Map<string, string>();
  for (const s of b.steps) {
    if ('let' in s) {
      const v = s.value;
      if (s.let === STABILITY) draft.stabilityCost = v;
      else if (s.let.startsWith('out_')) draft.outputs.push({ target: s.let.slice(4) as Writable, expr: v });
      else if (typeof v === 'string' && (properties.has(v) || (READABLE as readonly string[]).includes(v))) {
        const source = properties.has(v) ? sourceOf(v) : `packet:${v}`;
        reads.set(source, v);
        draft.inputs.push({ name: s.let, source });
      } else draft.values.push({ name: s.let, expr: v });
    } else if ('require' in s) {
      const own = Array.isArray(s.require) && typeof s.require[1] === 'string' && (s.require[1].startsWith('out_') || s.require[1] === STABILITY);
      if (!own) draft.conditions.push({ expr: s.require, reason: s.reason });
    } else if ('consume' in s) draft.cost = s.consume;
  }
  return canonical(toSteps(draft, (source) => reads.get(source) ?? source)) === canonical(b.steps) ? draft : undefined;
}

export interface BuiltOperations {
  domain: DomainDefinition;
  operations: OperationDefinition[];
  runes: RuneSource[];
  outcome: Record<string, { id: string; version: number; change: 'new' | 'changed' | 'unchanged'; steps: Step[] }>;
  /** Located at `operation.<key>`. */
  problems: Diagnostic[];
}

/**
 * `domain` already lists its built property references. `fresh` holds property versions not yet
 * registered, and `ownIds` maps a draft property's key to its id.
 */
export function buildOperations(
  catalog: Catalog, domain: DomainDefinition, drafts: readonly DraftOperation[],
  fresh: readonly PropertyDefinition[] = [], ownIds: Record<string, string> = {},
): BuiltOperations {
  const out: BuiltOperations = { domain, operations: [], runes: [], outcome: {}, problems: [] };
  const custom = catalog.customDefinitions();
  const refs: Ref[] = [];
  const taken = new Set<string>();
  for (const d of drafts) {
    const problems: Diagnostic[] = [];
    const add = (explanation: string, remediation: string) =>
      problems.push(diagnostic('operation.invalid', `operation.${d.key}`, explanation, remediation));
    const id = operationId(domain.id, d);
    const latest = catalog.operations.get(id);
    if (!slug(d.name)) add('The operation has no name.', 'Name it, using at least one letter or digit.');
    else if (taken.has(id)) add('Two operations have the same id.', 'Give them different names.');
    else if ((latest && latest.domain !== domain.id) || (catalog.runes.get(id) && !latest)) add(`The id ${id} is already in use.`, 'Choose another name.');
    taken.add(id);

    const names = [...d.inputs, ...d.values].map((x) => x.name);
    for (const [i, name] of names.entries()) {
      if (!/^[a-z_]+$/.test(name)) add(`"${name}" is not a usable name.`, 'Use lower case letters and underscores.');
      else if (reserved(name)) add(`${name} is a reserved name.`, 'Choose another name.');
      else if (names.indexOf(name) !== i) add(`Two values are called ${name}.`, 'Give them different names.');
    }
    const used = new Map<string, PropertyDefinition>();
    const reads = new Map<string, string>();
    for (const input of d.inputs) {
      const [kind, ref = ''] = input.source.split(':');
      if (kind === 'packet' && (READABLE as readonly string[]).includes(ref)) { reads.set(input.source, ref); continue; }
      const propertyRef = domain.properties.find((r) => r.id === (kind === 'own' ? ownIds[ref] : ref));
      const property = propertyRef && (fresh.find((p) => p.id === propertyRef.id && p.version === propertyRef.version)
        ?? catalog.properties.get(propertyRef.id, propertyRef.version));
      if (!property) add(`${input.name} reads a property this domain no longer lists.`, 'Choose another source.');
      else if (property.type !== 'number') add(`${property.name} cannot be read by an operation.`, 'Read a number property with rune scope.');
      else { used.set(property.id, property); reads.set(input.source, property.id); }
    }
    if (!d.outputs.length && d.cost === undefined && d.stabilityCost === undefined) add('The operation changes nothing.', 'Add an output or a cost.');
    if (new Set(d.outputs.map((w) => w.target)).size !== d.outputs.length) add('Two outputs write the same value.', 'Keep one of them.');
    for (const {target} of d.outputs) {
      if ((WRITABLE as readonly string[]).includes(target)) continue;
      const ref = domain.properties.find(r=>r.id===target);
      const p = ref && (fresh.find(x=>x.id===target && x.version===ref.version) ?? catalog.properties.get(target,ref.version));
      if(!p || p.scope==='rune' || p.type!=='number') add('An output writes an unknown value.', 'Choose a numeric runtime property.');
      else used.set(target,p);
    }
    if (d.stabilityCost !== undefined && d.outputs.some((w) => w.target === 'stability')) add('Stability is both written and charged.', 'Keep the output or the stability cost.');
    if (d.conditions.some((c) => !c.reason.trim())) add('A condition has no reason.', 'Say what it means when the condition fails.');

    const steps = toSteps(d, (source) => reads.get(source) ?? source);
    if (!problems.length) {
      const properties = [...used.values()];
      const why = programProblem(steps, properties.map((p) => p.id)) || meaningProblem(steps, [],
        Object.fromEntries(properties.map((p) => [p.id, p.semantic])),
        Object.fromEntries(properties.flatMap((p) => (p.unit === undefined ? [] : [[p.id, p.unit]]))));
      if (why) add(why.replace('["as", meaning, value]', 'a convert meaning node'), 'Correct the expression.');
    }
    out.problems.push(...problems);
    if (problems.length) continue;

    const port = (name: 'in' | 'out'): PortDefinition => ({ id: name, name: name === 'in' ? 'Energy in' : 'Energy out', type: 'energy', direction: name === 'in' ? 'input' : 'output' });
    const propertyRefs = [...used.values()].map((p) => ({ id: p.id, version: p.version }));
    const operation: OperationDefinition = {
      id, version: latest?.version ?? 1, name: d.name.trim(), domain: domain.id, inputs: [port('in')], outputs: [port('out')],
      requiredProperties: propertyRefs, modifiedProperties: [], executionMode: 'continuous', operationType: 'transformation',
      behaviour: { kind: 'program', steps },
    };
    const change = !latest ? 'new' : canonical(latest) === canonical(operation) ? 'unchanged' : 'changed';
    if (change === 'changed') operation.version = Math.max(...catalog.operations.versions(id)) + 1;
    if (change !== 'unchanged') out.operations.push(operation);

    const before = custom.runes.filter((r) => r.id === id).sort((a, b) => b.version - a.version)[0];
    const rune: RuneSource = {
      id, version: before?.version ?? 1, name: operation.name, category: 'Transforms',
      description: d.description.trim() || `${operation.name}, from ${domain.name}.`, colour: domain.colour ?? '#8dd0c4',
      glyph: 'M3 3h10v10H3zM6 8h4M8 6v4', ports: [port('in'), port('out')], properties: propertyRefs,
      execution: { continuous: true }, operations: [{ id, version: operation.version }],
    };
    if (!before || canonical(before) !== canonical(rune)) {
      rune.version = before ? before.version + 1 : 1;
      out.runes.push(rune);
    }
    refs.push({ id, version: operation.version });
    out.outcome[d.key] = { id, version: operation.version, change, steps };
  }
  const kept = domain.operations.filter((r) => !taken.has(r.id));
  out.domain = { ...domain, operations: [...kept, ...refs] };
  return out;
}
