/** Stops values that share a storage type but mean different things from being mixed. */
import type { Expr, Step } from './program';

/** '' is a plain number, which combines with anything. */
type Kind = string;
const PLAIN = new Set(['ratio', 'multiplier', 'gain', 'scalar']);
export const PACKET_MEANING: Record<string, string> = { quantity: 'energy', intensity: 'intensity', stability: 'stability', temperature: 'temperature', frequency: 'frequency' };

export function meaningProblem(steps: Step[], slots: (Expr | undefined)[], meanings: Record<string, string>): string {
  const known = new Map(Object.entries({ ...PACKET_MEANING, ...meanings }).map(([k, v]) => [k, PLAIN.has(v) ? '' : v]));
  let problem = '';
  const join = (a: Kind, b: Kind, how: string): Kind => {
    if (a && b && a !== b) problem ||= `${how} mixes ${a} with ${b}; convert one with ["as", meaning, value]`;
    return a || b;
  };
  const kind = (e: Expr): Kind => {
    if (typeof e === 'number') return '';
    if (typeof e === 'string') return known.get(e) ?? '';
    const [op, x, y, z] = e;
    if (op === 'as') { kind(y!); return x as string; }
    if (op === 'if') { kind(x!); return join(kind(y!), kind(z!), 'if'); }
    const a = kind(x!);
    if (op === 'not') return '';
    if (op === 'abs') return a;
    const b = kind(y!);
    if (op === 'clamp') return join(join(a, b, op), kind(z!), op);
    if (op === 'and' || op === 'or') return '';
    // Products and quotients of two meanings are a new, unnamed quantity.
    if (op === '*') return a && b ? '' : a || b;
    if (op === '/') return b ? '' : a;
    const both = join(a, b, op);
    return op === '+' || op === '-' || op === 'min' || op === 'max' ? both : '';
  };
  for (const s of steps) {
    if ('let' in s) known.set(s.let, kind(s.value));
    else if ('require' in s) kind(s.require);
    else if ('consume' in s) join(PACKET_MEANING.quantity!, kind(s.consume), 'consume');
    else join(PACKET_MEANING[s.write]!, kind(s.value), `writing ${s.write}`);
  }
  slots.forEach((e) => e !== undefined && kind(e));
  return problem;
}
