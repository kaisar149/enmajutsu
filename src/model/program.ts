/**
 * Operation programs: data the engine interprets on an arriving energy packet. Steps run in order,
 * with no loops or jumps. Values are integer thousandths; numbers written in a program are units.
 */
export type Expr = number | string | [string, ...Expr[]];
export type Step =
  | { let: string; value: Expr }
  | { require: Expr; reason: string }
  | { consume: Expr }
  | { write: Writable; value: Expr };
export const READABLE = ['quantity', 'intensity', 'stability', 'temperature', 'frequency'] as const;
export const WRITABLE = ['intensity', 'stability', 'temperature', 'frequency'] as const;
export type Writable = (typeof WRITABLE)[number] | `${string}.${string}`;
export const PROGRAM_LIMITS = { steps: 32, terms: 64, magnitude: 1e15 } as const;

const ARITY: Record<string, number> = { '+': 2, '-': 2, '*': 2, '/': 2, min: 2, max: 2, '<': 2, '<=': 2, '>': 2, '>=': 2, '=': 2, if: 3, and: 2, or: 2, not: 1, abs: 1, clamp: 3 };

/** Returns why the program is invalid, or '' if it may run. */
export function programProblem(steps: unknown, properties: readonly string[]): string {
  if (!Array.isArray(steps) || steps.length > PROGRAM_LIMITS.steps) return `needs a list of at most ${PROGRAM_LIMITS.steps} steps`;
  const known = new Set<string>([...READABLE, ...properties]);
  let terms = 0;
  const check = (e: unknown): string => {
    if (++terms > PROGRAM_LIMITS.terms) return 'is too complex';
    if (typeof e === 'number') return Number.isFinite(e) && Math.abs(e) <= 1e9 ? '' : 'has a number out of range';
    if (typeof e === 'string') return known.has(e) ? '' : `reads ${e}, which is not available`;
    if (Array.isArray(e) && e[0] === 'as') return e.length === 3 && typeof e[1] === 'string' ? check(e[2]) : 'has a malformed conversion';
    if (!Array.isArray(e) || !Object.hasOwn(ARITY, e[0]) || e.length !== ARITY[e[0] as string]! + 1) return 'has an unknown or malformed instruction';
    return e.slice(1).map(check).find(Boolean) ?? '';
  };
  for (const [i, s] of (steps as Record<string, unknown>[]).entries()) {
    const at = (why: string) => `step ${i + 1} ${why}`;
    if (typeof s !== 'object' || !s) return at('is not an instruction');
    let value: unknown;
    if (typeof s.let === 'string') value = s.value;
    else if ('require' in s && typeof s.reason === 'string') value = s.require;
    else if ('consume' in s) value = s.consume;
    else if ((WRITABLE as readonly unknown[]).includes(s.write) || (typeof s.write === "string" && s.write.includes(".") && properties.includes(s.write))) value = s.value;
    else return at('is an unknown instruction');
    const why = check(value);
    if (why) return at(why);
    if (typeof s.let === 'string') known.add(s.let);
  }
  return '';
}
