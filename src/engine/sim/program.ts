import { PROGRAM_LIMITS, READABLE, type Expr, type Step } from '../../model/program';

export interface Effect { writes: Record<string, number>; consumed: number; capped: string[]; failed: string }

/** Atomic: a failed program returns no writes and consumes nothing. */
export function runProgram(steps: Step[], packet: Record<(typeof READABLE)[number], number>, params: Record<string, number>): Effect {
  const vars = new Map<string, number>(Object.entries(params));
  for(const [k,v] of Object.entries(packet)) if(k.includes('.') && typeof v==='number') vars.set(k,v);
  for (const k of READABLE) vars.set(k, packet[k]);
  const writes: Effect['writes'] = {}, capped: string[] = [];
  let consumed = 0;
  const fail = (failed: string): Effect => ({ writes: {}, consumed: 0, capped: [], failed });
  const value = (e: Expr): number => {
    if (typeof e === 'number') return Math.round(e * 1000);
    if (typeof e === 'string') { const v = vars.get(e); if (v === undefined) throw new Error(`no value for ${e}`); return v; }
    const [op, x, y, z] = e;
    // A conversion changes what a number means, not the number.
    if (op === 'as') return value(y!);
    if (op === 'if') return value(x!) ? value(y!) : value(z!);
    const a = value(x!);
    if (op === 'not') return a ? 0 : 1000;
    if (op === 'abs') return Math.abs(a);
    const b = value(y!);
    // clamp(value, low, high)
    if (op === 'clamp') { const high = value(z!); if (b > high) throw new Error('clamp range is reversed'); return Math.min(high, Math.max(b, a)); }
    if (op === 'and') return a && b ? 1000 : 0;
    if (op === 'or') return a || b ? 1000 : 0;
    let r: number;
    // BigInt keeps products and quotients exact.
    if (op === '*') r = Number((BigInt(a) * BigInt(b)) / 1000n);
    else if (op === '/') { if (!b) throw new Error('division by zero'); r = Number((BigInt(a) * 1000n) / BigInt(b)); }
    else if (op === '+') r = a + b;
    else if (op === '-') r = a - b;
    else if (op === 'min') r = Math.min(a, b);
    else if (op === 'max') r = Math.max(a, b);
    else r = (op === '<' ? a < b : op === '<=' ? a <= b : op === '>' ? a > b : op === '>=' ? a >= b : a === b) ? 1000 : 0;
    if (Math.abs(r) > PROGRAM_LIMITS.magnitude) throw new Error('value out of range');
    return r;
  };
  try {
    for (const s of steps) {
      if ('let' in s) vars.set(s.let, value(s.value));
      else if ('require' in s) { if (!value(s.require)) return fail(s.reason); }
      else if ('consume' in s) {
        consumed += Math.max(0, value(s.consume));
        if (consumed > packet.quantity) return fail('not enough energy');
      } else {
        const wanted = value(s.value);
        const max = s.write === 'stability' ? 1000 : 1e12;
        const next = Math.max(0, Math.min(max, wanted));
        if (wanted > max) capped.push(`${s.write}-cap`);
        writes[s.write] = next;
        vars.set(s.write, next);
      }
    }
  } catch (e) {
    return fail((e as Error).message);
  }
  return { writes, consumed, capped, failed: '' };
}

/** One expression over a rune's settings. A failing expression is worth nothing. */
export const evaluate = (e: Expr, params: Record<string, number>, quantity: number, signal = 0): number =>
  runProgram([{ write: 'temperature', value: e }], { quantity, intensity: 0, stability: 0, temperature: 0, frequency: 0 }, { ...params, signal }).writes.temperature ?? 0;
