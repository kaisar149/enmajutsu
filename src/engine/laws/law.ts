/** Declarative laws: text to a checked tree, run by a bounded interpreter. Values are thousandths. */
export const PROPS = ['intensity', 'stability', 'quantity'] as const;
/** The core three, plus any property the registries declare. */
type Prop = string;
type Vocab = Record<string, number>;
type Expr = number | Prop | { op: string; a: Expr; b: Expr };
type Cond = { element: string } | { left: Expr; op: string; right: Expr };
export interface Law { name: string; scope: number; domains: string[]; priority: number; when: Cond[]; vocab: Vocab; then: { prop: Prop; op: string; value: Expr }[]; make: string; cost: Expr; limit: { prop: Prop; op: string; value: Expr }[] }
export type Values = Record<(typeof PROPS)[number], number>;
interface Bag extends Values { [property: string]: number }
const SCOPES = ['world', 'domain', 'interaction'];
const isProp = (s: string, vocab: Vocab) => (PROPS as readonly string[]).includes(s) || Object.hasOwn(vocab, s);

function expr(text: string, vocab: Vocab, fail: () => never): Expr {
  const t = text.match(/\d+(\.\d+)?|[a-z][a-z0-9-]*\.[a-z0-9-]+|[a-z_]+|\S/g) ?? [];
  if (t.length > 40) fail();
  let i = 0;
  const atom = (): Expr => {
    const x = t[i++] ?? fail();
    if (x === '(') { const e = sum(); if (t[i++] !== ')') fail(); return e; }
    if (/^\d/.test(x)) return Math.round(Number(x) * 1000);
    return isProp(x, vocab) ? x : fail();
  };
  const chain = (next: () => Expr, ops: string) => (): Expr => {
    let a = next();
    while (t[i] && ops.includes(t[i]!)) a = { op: t[i++]!, a, b: next() };
    return a;
  };
  const sum: () => Expr = chain(chain(atom, '*/'), '+-');
  const result = sum();
  return i === t.length ? result : fail();
}

export function parseLaw(source: string, vocab: Vocab = {}): Law {
  const law: Law = { name: '', scope: 0, domains: [], vocab, priority: 0, when: [], then: [], make: '', cost: 0, limit: [] };
  let section = '';
  source.split('\n').forEach((raw, n) => {
    const fail = (why = 'cannot read this'): never => { throw new Error(`Line ${n + 1}: ${why} ("${raw.trim()}")`); };
    const head = /^\s*(LAW|SCOPE|PRIORITY|WHEN|THEN|COST|LIMIT):(.*)$/.exec(raw);
    if (head) section = head[1]!;
    const line = (head ? head[2]! : raw).trim();
    if (!line) return;
    if (section === 'LAW') law.name = line;
    else if (section === 'SCOPE') {
      const [kind = '', ...domains] = line.split(/\s+/);
      law.scope = SCOPES.indexOf(kind); law.domains = domains;
      if (law.scope < 0 || (law.scope < 2 ? domains.length !== law.scope : domains.length < 2)) fail('use world, domain <name> or interaction <name> <name>');
    }
    else if (section === 'PRIORITY') { law.priority = Number(line); if (!Number.isInteger(law.priority)) fail('priority is a whole number'); }
    else if (section === 'WHEN') for (const part of line.split(/\bAND\b/).map((p) => p.trim()).filter(Boolean)) {
      const el = /^element\s*=\s*([a-z_]+)$/.exec(part);
      const cmp = /^(.+?)(<=|>=|<|>|=)(.+)$/.exec(part);
      if (el) law.when.push({ element: el[1]! });
      else if (cmp) law.when.push({ left: expr(cmp[1]!, vocab, fail), op: cmp[2]!, right: expr(cmp[3]!, vocab, fail) });
      else fail();
    } else if (section === 'THEN' || section === 'LIMIT') {
      const made = section === 'THEN' && /^make\s+([a-z_]+)$/.exec(line);
      if (made) { law.make = made[1]!; return; }
      const m = (section === 'THEN' ? /^([a-z_][a-z0-9_.-]*)\s*(\*=|\+=|-=|=)(.+)$/ : /^([a-z_][a-z0-9_.-]*)\s*(<=|>=)(.+)$/).exec(line) ?? fail();
      const prop = m[1]!;
      if (!isProp(prop, vocab) || prop === 'quantity') fail('only intensity and stability can be changed');
      (section === 'THEN' ? law.then : law.limit).push({ prop, op: m[2]!, value: expr(m[3]!, vocab, fail) });
    } else if (section === 'COST') law.cost = expr((/^energy\s*=(.+)$/.exec(line) ?? fail('write energy = …'))[1]!, vocab, fail);
    else fail('start with LAW:');
  });
  if (!law.name || !law.then.length && !law.limit.length && !law.make) throw new Error('A law needs LAW: and a THEN: or LIMIT: line.');
  return law;
}

/** World, then domain, then interaction; then priority; then name. Never list or rune order. */
export const orderLaws = (laws: Law[]): Law[] => [...laws].sort((a, b) => a.scope - b.scope || a.priority - b.priority || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));

export function conflicts(laws: Law[]): string[] {
  const seen = new Map<string, string>(), out: string[] = [];
  for (const l of orderLaws(laws)) for (const e of l.then.filter((x) => x.op === '=')) {
    const key = `${l.scope}/${l.priority}/${e.prop}`;
    if (seen.has(key)) out.push(`"${seen.get(key)}" and "${l.name}" both set ${e.prop}. Give one a different priority.`);
    seen.set(key, l.name);
  }
  return out;
}

const run = (e: Expr, v: Record<Prop, number>): number => {
  if (typeof e === 'number') return e;
  if (typeof e === 'string') return v[e]!;
  const a = run(e.a, v), b = run(e.b, v);
  const r = e.op === '+' ? a + b : e.op === '-' ? a - b : e.op === '*' ? (a * b) / 1000 : b ? (a * 1000) / b : 0;
  return Math.max(-1e12, Math.min(1e12, Math.floor(r)));
};
const test = (a: number, op: string, b: number) => (op === '<' ? a < b : op === '>' ? a > b : op === '<=' ? a <= b : op === '>=' ? a >= b : a === b);
const clamp = (p: Prop, x: number) => Math.max(0, Math.min(p === 'stability' ? 1000 : 1e12, x));

export function applyLaws(laws: Law[], input: Values, composition: Record<string, number>, present: readonly string[] = []) {
  // Declared properties start at their defaults for each release; the clock never changes.
  const defaults: Vocab = Object.assign({}, ...laws.map((l) => l.vocab));
  const v = { ...defaults, ...input } as Bag, made: string[] = [], applied: string[] = [];
  // Only what a law set or a limit moved counts as written; defaults are just starting values.
  const written = new Set<string>();
  for (const law of orderLaws(laws)) {
    if (!law.domains.every((d) => present.includes(d))) continue;
    if (!law.when.every((c) => ('element' in c ? (composition[c.element] ?? 0) > 0 : test(run(c.left, v), c.op, run(c.right, v))))) continue;
    for (const e of law.then) {
      const x = run(e.value, v);
      written.add(e.prop);
      v[e.prop] = clamp(e.prop, e.op === '=' ? x : e.op === '+=' ? v[e.prop]! + x : e.op === '-=' ? v[e.prop]! - x : Math.floor((v[e.prop]! * x) / 1000));
    }
    for (const l of law.limit) {
      const next = clamp(l.prop, (l.op === '<=' ? Math.min : Math.max)(v[l.prop]!, run(l.value, v)));
      if (next !== v[l.prop]) written.add(l.prop);
      v[l.prop] = next;
    }
    if (law.make) made.push(law.make);
    const cost = Math.max(0, run(law.cost, v));
    applied.push(law.name);
    if (cost > v.quantity) return { v, applied, made, written, failed: 'cost' };
    v.quantity -= cost;
  }
  return { v, applied, made, written, failed: applied.length && v.stability < 250 ? 'unstable' : '' };
}
