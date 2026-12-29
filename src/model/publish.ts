/**
 * Turns a saved expression into an ordinary definition package: a rune with one operation that
 * writes the result onto passing energy. The engine sees nothing it would not see in any package.
 */
import { evaluateExpression, expressionProblem, type Expression } from './expression';
import { PACKET_MEANING, PACKET_UNIT } from './meaning';
import { READABLE, WRITABLE, type Step, type Writable } from './program';
import type { DefinitionPackage, PortDefinition, PropertyDefinition } from './types';

export type Source = 'setting' | (typeof READABLE)[number];
export interface Publication {
  name: string;
  target: Writable;
  /** Where each input comes from, by input name. Left out, it is a setting on the rune. */
  bind: Record<string, Source>;
}

export const slug = (name: string): string => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30);
export const WRITE_TARGETS = WRITABLE;
export const SOURCES: readonly Source[] = ['setting', ...READABLE];

export function publicationProblem(d: Expression, p: Publication): string {
  if (!slug(p.name)) return 'Give the rune a name with at least one letter or digit.';
  const shape = expressionProblem(d);
  if (shape) return shape;
  for (const [i, t] of d.tests.entries()) {
    const r = evaluateExpression(d, t.inputs);
    if (r.value !== t.expect) return `Test ${i + 1} no longer passes: expected ${t.expect}, got ${r.failed || r.value}.`;
  }
  return '';
}

export function publish(d: Expression, p: Publication, version = 1): DefinitionPackage {
  const id = `user.${slug(p.name)}`;
  const port = (name: 'in' | 'out'): PortDefinition => ({ id: name, name: name === 'in' ? 'Energy in' : 'Energy out', type: 'energy', direction: name === 'in' ? 'input' : 'output' });
  const settings: PropertyDefinition[] = [];
  const steps: Step[] = d.inputs.map((input) => {
    const source = p.bind[input.name] ?? 'setting';
    if (source !== 'setting') {
      // Declaring a meaning on a packet value states a conversion away from its own.
      const value = input.meaning && input.meaning !== PACKET_MEANING[source] ? ['as', input.meaning, source] as [string, string, string] : source;
      return { let: input.name, value };
    }
    const property = `${id}.${input.name.replace(/_/g, '-')}`;
    settings.push({
      id: property, version, name: input.name.replace(/_/g, ' '), type: 'number', semantic: input.meaning || 'scalar', domain: 'user',
      unit: PACKET_UNIT[input.meaning] ?? '1', scope: 'rune', defaultValue: input.value, mutable: true, description: `Input of ${p.name}.`,
    });
    return { let: input.name, value: property };
  });
  const { min, max } = d.output;
  steps.push({ let: 'result', value: d.expr }, { require: ['>=', 'result', 0], reason: 'result is below zero' });
  if (min !== undefined) steps.push({ require: ['>=', 'result', min], reason: 'result is below the declared range' });
  if (max !== undefined) steps.push({ require: ['<=', 'result', max], reason: 'result is above the declared range' });
  // An output with a declared meaning must match the target; a plain one takes its meaning and unit.
  steps.push({ write: p.target, value: d.output.meaning ? ['as', d.output.meaning, 'result'] : 'result' });
  const refs = settings.map(({ id: property }) => ({ id: property, version }));
  return {
    domains: [{ id: 'user', version: 1, name: 'My operations', description: 'Operations published from the Expression lab.',
      properties: [], operations: [], laws: [], compatibleDomains: ['energy'], interactions: [], tags: ['custom'], author: '' }],
    properties: settings,
    operations: [{ id, version, name: p.name, domain: 'user', inputs: [port('in')], outputs: [port('out')], requiredProperties: refs, modifiedProperties: [],
      executionMode: 'continuous', operationType: 'transformation', behaviour: { kind: 'program', steps } }],
    runes: [{ id, version, name: p.name, category: 'Transforms', description: `Sets ${p.target} from your expression.`, colour: '#bba9e6',
      glyph: 'M3 3h10v10H3zM6 8h4M8 6v4', ports: [port('in'), port('out')], properties: refs, execution: { continuous: true }, operations: [{ id, version }] }],
  };
}
