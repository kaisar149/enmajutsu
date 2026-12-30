/**
 * Interactions being authored inside a domain draft (roadmap 8.4). The program part has the same
 * shape as an operation draft, so both compile to the same steps.
 */
import { programProblem, READABLE, WRITABLE } from '../model/program';
import type { DomainDefinition, OperationDefinition, PropertyDefinition, Ref } from '../model/types';
import { diagnostic, type Diagnostic } from './diagnostics';
import { reactionProblem, type Reaction } from './interaction';
import { blankOperation, toDraftOperation, toSteps, type DraftOperation } from './operationDraft';
import { canonical, type Catalog } from './registry';

export interface DraftInteraction extends DraftOperation {
  phase?: 'arrival' | 'release';
  priority: number;
  /** The other participating domains. The owning domain always takes part. */
  domains: string[];
  elements: string[];
  product: string;
  laws: string[];
  /** Ids of published operations, run before this interaction's own steps. */
  operations: string[];
  onFail: 'pass' | 'dissipate';
  onConflict: 'reject' | 'yield';
}

export const blankInteraction = (key: string): DraftInteraction => ({
  ...blankOperation(key), priority: 0, domains: [], elements: [], product: '', laws: [], operations: [], onFail: 'pass', onConflict: 'reject',
});

/** Operations an interaction may call: energy transforms that read no rune property. */
export const callable = (op: OperationDefinition): boolean => {
  const b = op.behaviour;
  return !!b?.steps?.length && !op.requiredProperties.length && b.source === undefined && b.capacity === undefined && b.fire === undefined && !b.discharge;
};

const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const interactionId = (domainId: string, d: DraftInteraction): string => d.publishedId ?? `${domainId}.${slug(d.name)}`.slice(0, 80);

export interface BuiltInteractions {
  domain: DomainDefinition;
  fresh: Reaction[];
  outcome: Record<string, { id: string; version: number; change: 'new' | 'changed' | 'unchanged'; definition: Reaction }>;
  /** Located at `interaction.<key>`. */
  problems: Diagnostic[];
}

export function buildInteractions(
  catalog: Catalog, domain: DomainDefinition, drafts: readonly DraftInteraction[],
  properties: readonly PropertyDefinition[] = [], ownIds: Record<string, string> = {}, operations: readonly OperationDefinition[] = [],
): BuiltInteractions {
  const out: BuiltInteractions = { domain, fresh: [], outcome: {}, problems: [] };
  const links: DomainDefinition['interactions'] = [];
  const taken = new Set<string>();
  for (const d of drafts) {
    const problems: Diagnostic[] = [];
    const add = (explanation: string, remediation: string) =>
      problems.push(diagnostic('interaction.invalid', `interaction.${d.key}`, explanation, remediation));
    const id = interactionId(domain.id, d);
    const latest = catalog.interactions.get(id);
    if (!slug(d.name)) add('The interaction has no name.', 'Name it, using at least one letter or digit.');
    else if (taken.has(id)) add('Two interactions have the same id.', 'Give them different names.');
    taken.add(id);
    if (!Number.isInteger(d.priority)) add('The priority is not a whole number.', 'Write a whole number.');
    if (!d.domains.some((x) => x !== domain.id)) add('No other domain takes part.', 'Choose at least one participant.');

    const requires = new Map<string, Ref>(), reads = new Map<string, string>();
    for (const input of d.inputs) {
      const [kind, ref = ''] = input.source.split(':');
      if (kind === 'packet' && (READABLE as readonly string[]).includes(ref)) { reads.set(input.source, ref); continue; }
      const wanted = kind === 'own' ? ownIds[ref] : ref;
      const property = wanted ? properties.find((p) => p.id === wanted) ?? catalog.properties.get(wanted, domain.properties.find((r) => r.id === wanted)?.version) : undefined;
      if (!property) add(`${input.name} requires a property that is not available.`, 'Choose another source.');
      else { requires.set(property.id, { id: property.id, version: property.version }); reads.set(input.source, property.id); }
    }
    const names = [...d.inputs, ...d.values].map((x) => x.name);
    if (names.some((n, i) => !/^[a-z_]+$/.test(n) || (READABLE as readonly string[]).includes(n) || n.startsWith('out_') || n === 'stability_cost' || names.indexOf(n) !== i)) {
      add('Input and value names must be different, unreserved, lower case words.', 'Rename them, using letters and underscores.');
    }
    if (new Set(d.outputs.map((w) => w.target)).size !== d.outputs.length) add('Two outputs write the same value.', 'Keep one of them.');
    for(const {target} of d.outputs){
      if((WRITABLE as readonly string[]).includes(target)) continue;
      const p=properties.find(x=>x.id===target)??catalog.properties.get(target);
      if(!p || p.type!=='number' || p.scope==='rune') add('Unknown runtime property.', 'Choose a numeric output.');
      else requires.set(target,{id:target,version:p.version});
    }
    if (d.stabilityCost !== undefined && d.outputs.some((w) => w.target === 'stability')) add('Stability is both written and charged.', 'Keep the output or the stability cost.');
    if (d.conditions.some((c) => !c.reason.trim())) add('A condition has no reason.', 'Say what it means when the condition fails.');

    const calls = d.operations.flatMap((wanted) => {
      const op = operations.find((o) => o.id === wanted) ?? catalog.operations.get(wanted);
      if (!op || !callable(op)) { add(`${wanted} cannot be called.`, 'Choose an operation that transforms energy and reads no property.'); return []; }
      return [{ id: op.id, version: op.version }];
    });
    if (!d.outputs.length && d.cost === undefined && d.stabilityCost === undefined && !calls.length && !d.elements.length) {
      add('The interaction changes nothing.', 'Add an output, a cost, an operation or a product.');
    }

    const definition: Reaction = {
      id, version: latest?.version ?? 1, name: d.name.trim(), priority: d.priority, ...(d.phase==='arrival'?{phase:d.phase}:{}),
      participants: d.elements, product: d.product, steps: toSteps(d, (source) => reads.get(source) ?? source),
      domains: [domain.id, ...d.domains.filter((x) => x !== domain.id)],
      ...(requires.size ? { requires: [...requires.values()] } : {}), ...(d.laws.length ? { laws: d.laws } : {}),
      ...(calls.length ? { operations: calls } : {}), onFail: d.onFail, onConflict: d.onConflict,
    };
    if (!problems.length) {
      const why = reactionProblem(definition) || programProblem(definition.steps, [...requires.keys()]);
      if (why) add(`The interaction ${why}.`, 'Correct it.');
    }
    out.problems.push(...problems);
    if (problems.length) continue;

    const change = !latest ? 'new' : canonical(latest) === canonical(definition) ? 'unchanged' : 'changed';
    if (change === 'changed') definition.version = Math.max(...catalog.interactions.versions(id)) + 1;
    if (change !== 'unchanged') out.fresh.push(definition);
    out.outcome[d.key] = { id, version: definition.version, change, definition };
    for (const other of definition.domains!.slice(1)) links.push({ id, version: definition.version, withDomain: other, description: d.description });
  }
  out.domain = { ...domain, interactions: [...domain.interactions.filter((x) => !taken.has(x.id)), ...links] };
  return out;
}

/** Reads a published interaction back, or nothing if the editor could not have written it. */
export function toDraftInteraction(
  r: Reaction, domainId: string, key: string, sourceOf: (propertyId: string) => string, description = '',
): DraftInteraction | undefined {
  if (r.domains?.[0] !== domainId) return;
  const body = toDraftOperation({
    id: r.id, version: r.version, name: r.name, domain: domainId, inputs: [], outputs: [], requiredProperties: r.requires ?? [],
    modifiedProperties: [], executionMode: 'event', operationType: 'rule', behaviour: { kind: 'program', steps: r.steps },
  }, key, sourceOf);
  return body && {
    ...body, description, priority: r.priority, ...(r.phase?{phase:r.phase}:{}), domains: r.domains.slice(1), elements: r.participants, product: r.product,
    laws: r.laws ?? [], operations: (r.operations ?? []).map((o) => o.id), onFail: r.onFail ?? 'pass', onConflict: r.onConflict ?? 'reject',
  };
}
