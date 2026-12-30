/**
 * Energy packets. Every number is an integer in thousandths. Quantity is split exactly, so energy
 * never appears or disappears through rounding.
 */
export interface EnergyPacket {
  [custom: `${string}.${string}`]: number;
  quantity: number;
  /** Quantity by element. Sums to `quantity`. */
  composition: Record<string, number>;
  intensity: number;
  stability: number;
  temperature: number;
  frequency: number;
  /** Causal records that led to this energy, newest last. */
  causes: number[];
}

const QUALITIES = ['intensity', 'stability', 'temperature', 'frequency'] as const;


export const byCode = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
export const mergeCauses = (...lists: readonly number[][]): number[] =>
  [...new Set(lists.flat())].sort((a, b) => a - b);

export const empty = (): EnergyPacket => ({ quantity: 0, composition: {}, intensity: 0, stability: 0, temperature: 0, frequency: 0, causes: [] });

export const emitted = (quantity: number, element: string, cause: number): EnergyPacket =>
  ({ quantity, composition: { [element]: quantity }, intensity: 1000, stability: 1000, temperature: 0, frequency: 0, causes: [cause] });

/** Qualities mix in proportion to quantity, rounded down. BigInt keeps the products exact. */
export function mix(a: EnergyPacket, b: EnergyPacket): EnergyPacket {
  if (!b.quantity) return a;
  if (!a.quantity) return b;
  const quantity = a.quantity + b.quantity;
  const out: EnergyPacket = { ...empty(), quantity, causes: mergeCauses(a.causes, b.causes) };
  for (const k of [...new Set([...Object.keys(a.composition), ...Object.keys(b.composition)])].sort(byCode)) {
    out.composition[k] = (a.composition[k] ?? 0) + (b.composition[k] ?? 0);
  }
  for (const q of QUALITIES) out[q] = Number((BigInt(a[q]) * BigInt(a.quantity) + BigInt(b[q]) * BigInt(b.quantity)) / BigInt(quantity));
  for (const key of new Set([...Object.keys(a),...Object.keys(b)])) {
    if(!key.includes('.')) continue;
    const k=key as keyof Pick<EnergyPacket, `${string}.${string}`>;
    out[k]=Number((BigInt(a[k]??0)*BigInt(a.quantity)+BigInt(b[k]??0)*BigInt(b.quantity))/BigInt(quantity));
  }
  return out;
}

/** Takes up to `amount`, keeping the element mix. Returns [taken, rest]. */
export function split(p: EnergyPacket, amount: number): [EnergyPacket, EnergyPacket] {
  const take = Math.max(0, Math.min(amount, p.quantity));
  if (take === p.quantity) return [p, empty()];
  if (take === 0) return [empty(), p];
  const taken: Record<string, number> = {}, rest: Record<string, number> = {};
  const keys = Object.keys(p.composition).sort(byCode);
  let left = take;
  for (const k of keys) {
    taken[k] = Number((BigInt(p.composition[k]!) * BigInt(take)) / BigInt(p.quantity));
    left -= taken[k];
  }
  for (const k of keys) {
    const extra = Math.min(left, p.composition[k]! - taken[k]!);
    taken[k]! += extra; left -= extra;
    rest[k] = p.composition[k]! - taken[k]!;
  }
  return [{ ...p, quantity: take, composition: taken }, { ...p, quantity: p.quantity - take, composition: rest }];
}
