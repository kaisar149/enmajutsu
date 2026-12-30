/** Stops values that share a storage type but mean or measure different things from being mixed. */
import type { Expr, Step } from './program';
import { combine, describe, dimension, same, UNKNOWN_UNIT, type Dimension } from './units';

/** '' is a plain meaning, which combines with any meaning. A null dimension is a bare number, which fits any unit. */
interface Kind { meaning: string; dim: Dimension | null }
const PLAIN = new Set(['ratio', 'multiplier', 'gain', 'scalar']);
export const PACKET_MEANING: Record<string, string> = { quantity: 'energy', intensity: 'intensity', stability: 'stability', temperature: 'temperature', frequency: 'frequency' };
export const PACKET_UNIT: Record<string, string> = { quantity: 'E', intensity: '×', stability: '×', temperature: 'K', frequency: 'Hz' };
/** What each behaviour slot must measure. A report may be anything; a fire condition is checked inside. */
export const SLOT_UNIT = { source: 'E/s', capacity: 'E' } as const;

export function meaningProblem(
  steps: Step[], slots: (Expr | undefined)[], meanings: Record<string, string>,
  units: Record<string, string> = {}, expected: (string | undefined)[] = [],
): string {
  const known = new Map<string, Kind>(Object.entries({ ...PACKET_MEANING, ...meanings }).map(([k, v]) => {
    const unit = PACKET_UNIT[k] ?? units[k];
    return [k, { meaning: PLAIN.has(v) ? '' : v, dim: unit === undefined || unit === UNKNOWN_UNIT ? null : dimension(unit) }];
  }));
  const bare: Kind = { meaning: '', dim: null };
  let problem = '';
  const join = (a: Kind, b: Kind, how: string): Kind => {
    if (a.meaning && b.meaning && a.meaning !== b.meaning) problem ||= `${how} mixes ${a.meaning} with ${b.meaning}; convert one with ["as", meaning, value]`;
    else if (a.dim && b.dim && !same(a.dim, b.dim)) problem ||= `${how} mixes units: ${describe(a.dim)} with ${describe(b.dim)}`;
    return { meaning: a.meaning || b.meaning, dim: a.dim ?? b.dim };
  };
  const kind = (e: Expr): Kind => {
    if (typeof e === 'number') return bare;
    if (typeof e === 'string') return known.get(e) ?? bare;
    const [op, x, y, z] = e;
    // A conversion is explicit, so it frees the value from its old meaning and unit.
    if (op === 'as') { kind(y!); return { meaning: x as string, dim: null }; }
    if (op === 'if') { kind(x!); return join(kind(y!), kind(z!), 'if'); }
    const a = kind(x!);
    if (op === 'not') return bare;
    if (op === 'abs') return a;
    const b = kind(y!);
    if (op === 'clamp') return join(join(a, b, op), kind(z!), op);
    if (op === 'and' || op === 'or') return bare;
    if (op === '*' || op === '/') {
      const dim = !a.dim && !b.dim ? null : combine(a.dim ?? {}, b.dim ?? {}, op === '*' ? 1 : -1);
      // Products and quotients of two meanings are a new, unnamed quantity; its unit is still tracked.
      const meaning = op === '*' ? (a.meaning && b.meaning ? '' : a.meaning || b.meaning) : b.meaning ? '' : a.meaning;
      return { meaning, dim };
    }
    const both = join(a, b, op);
    return op === '+' || op === '-' || op === 'min' || op === 'max' ? both : bare;
  };
  const target = (name: string): Kind => known.get(name) ?? ({ meaning: PACKET_MEANING[name]!, dim: dimension(PACKET_UNIT[name]!) });
  for (const s of steps) {
    if ('let' in s) known.set(s.let, kind(s.value));
    else if ('require' in s) kind(s.require);
    else if ('consume' in s) join(target('quantity'), kind(s.consume), 'consume');
    else join(target(s.write), kind(s.value), `writing ${s.write}`);
  }
  slots.forEach((e, i) => {
    if (e === undefined) return;
    const k = kind(e), unit = expected[i];
    if (unit !== undefined && k.dim && !same(k.dim, dimension(unit))) problem ||= `needs ${unit}, not ${describe(k.dim)}`;
  });
  return problem;
}
