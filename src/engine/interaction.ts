/**
 * Interactions between domains and reactions between elements, as data. Separate from laws (which constrain a release) and operations
 * (which belong to one rune). Policies:
 * - Order: higher priority first, then id. List order never matters.
 * - Resources are serialised: an earlier reaction takes reactants, later ones see what is left.
 * - A property may be written once per release; a second writer is rejected whole.
 * - Atomic: a failed interaction changes nothing, unless it declares that failure loses the energy.
 */
import { programProblem, type Step } from '../model/program';
import type { Ref } from '../model/types';
import { byCode, empty, split, type EnergyPacket } from './sim/packet';
import { runProgram } from './sim/program';

export interface Reaction {
  id: string; version: number; name: string; priority: number;
  /** Elements that must all be present. They turn into `product`. */
  participants: string[]; product: string; steps: Step[];
  /** Domains that must all be at the release, through its rune or one feeding it. */
  domains?: string[];
  /** Rune properties the steps read, each supplied by a rune at or before the release. */
  requires?: Ref[];
  /** Names of laws that must be switched on. */
  laws?: string[];
  /** Published operations run, in this order, before `steps`. */
  operations?: Ref[];
  phase?: 'arrival' | 'release';
  onFail?: 'pass' | 'dissipate';
  /** On a second write of a value: refuse the whole interaction, or give up only that write. */
  onConflict?: 'reject' | 'yield';
}
export interface Outcome { id: string; version: number; name: string; status: 'applied' | 'unavailable' | 'rejected'; reason: string; reacted: number; consumed: number; writes: Record<string, number> }

/** What the release can offer an interaction. */
export interface Context {
  domains: readonly string[];
  /** Laws switched on, by name. */
  laws: readonly string[];
  /** Setting values, in thousandths, of each property among the feeding runes. */
  supplied: Record<string, number[]>;
  /** Programs of referenced operations, by `id@version`. */
  operations: Record<string, Step[]>;
}
export const NO_CONTEXT: Context = { domains: [], laws: [], supplied: {}, operations: {} };

export function reactionProblem(r: Reaction): string {
  const domains = r.domains ?? [];
  if (new Set(r.participants).size !== r.participants.length || new Set(domains).size !== domains.length) return 'lists a participant twice';
  if (domains.length === 1) return 'needs at least two different domains';
  if (r.participants.length === 1 || (!r.participants.length && !domains.length)) return 'needs at least two different participants';
  if (!r.participants.length !== !r.product) return 'needs a product exactly when elements take part';
  if (r.participants.includes(r.product)) return 'cannot produce one of its own participants';
  return programProblem(r.steps, (r.requires ?? []).map((p) => p.id));
}

export function react(reactions: Reaction[], input: EnergyPacket, context: Context = NO_CONTEXT): { packet: EnergyPacket; outcomes: Outcome[]; consumed: number; lost: number } {
  let packet = input, total = 0, lost = 0;
  const written = new Set<string>(), outcomes: Outcome[] = [];
  for (const r of [...reactions].sort((a, b) => b.priority - a.priority || byCode(a.id, b.id))) {
    const elements = r.participants, domains = r.domains ?? [];
    // Stay silent about rules this energy has nothing to do with.
    if (!packet.quantity || (elements.length && !elements.some((p) => packet.composition[p])) || (domains.length && !domains.some((d) => context.domains.includes(d)))) continue;
    const skip = (status: 'unavailable' | 'rejected', reason: string) => outcomes.push({ id: r.id, version: r.version, name: r.name, status, reason, reacted: 0, consumed: 0, writes: {} });
    const invalid = reactionProblem(r);
    if (invalid) { skip('rejected', invalid); continue; }
    const absent = [...domains.filter((d) => !context.domains.includes(d)), ...elements.filter((p) => !packet.composition[p])];
    if (absent.length) { skip('unavailable', `missing ${absent.join(', ')}`); continue; }
    const off = (r.laws ?? []).find((l) => !context.laws.includes(l));
    if (off) { skip('unavailable', `law ${off} is not switched on`); continue; }
    const params: Record<string, number> = {};
    let gap = '';
    for (const { id } of r.requires ?? []) {
      const found = [...new Set(context.supplied[id] ?? [])];
      if (found.length === 1) params[id] = found[0]!;
      else gap ||= found.length ? `runes disagree about ${id}` : `no rune supplies ${id}`;
    }
    const programs = (r.operations ?? []).map((o) => context.operations[`${o.id}@${o.version}`]);
    if (programs.some((p) => !p)) gap ||= 'a referenced operation is not available';
    if (gap) { skip('unavailable', gap); continue; }

    const each = elements.length ? Math.min(...elements.map((p) => packet.composition[p]!)) : 0;
    const reacted = elements.length ? each * elements.length : packet.quantity;
    let working = { ...packet, quantity: reacted }, consumed = 0, failed = '';
    const writes: Record<string, number> = {};
    for (const steps of [...programs as Step[][], r.steps]) {
      const effect = runProgram(steps, working, params);
      if (effect.failed) { failed = effect.failed; break; }
      consumed += effect.consumed;
      working = { ...working, ...effect.writes, quantity: working.quantity - effect.consumed };
      Object.assign(writes, effect.writes);
    }
    if (failed) {
      skip('rejected', failed);
      if (r.onFail === 'dissipate') { lost = packet.quantity; packet = { ...empty(), causes: packet.causes }; }
      continue;
    }
    const clashes = Object.keys(writes).filter((k) => written.has(k));
    if (clashes.length && r.onConflict !== 'yield') { skip('rejected', `write conflict on ${clashes[0]}`); continue; }
    for (const k of clashes) delete writes[k];
    Object.keys(writes).forEach((k) => written.add(k));

    let composition = { ...packet.composition };
    if (elements.length) {
      for (const p of elements) { composition[p]! -= each; if (!composition[p]) delete composition[p]; }
      const made = reacted - consumed;
      if (made) composition[r.product] = (composition[r.product] ?? 0) + made;
    } else {
      composition = split(packet, packet.quantity - consumed)[0].composition;
    }
    packet = { ...packet, ...writes, composition, quantity: packet.quantity - consumed };
    total += consumed;
    const reason = clashes.length ? `gave up ${clashes.join(', ')}` : '';
    outcomes.push({ id: r.id, version: r.version, name: r.name, status: 'applied', reason, reacted, consumed, writes });
  }
  return { packet, outcomes, consumed: total, lost };
}
