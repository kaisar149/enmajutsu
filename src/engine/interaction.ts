/**
 * Reactions between elements, as data. Separate from laws (which constrain a release) and operations
 * (which belong to one rune). Policies:
 * - Order: higher priority first, then id. List order never matters.
 * - Resources are serialised: an earlier reaction takes reactants, later ones see what is left.
 * - A property may be written once per release; a second writer is rejected whole.
 * - Atomic: a reaction that fails a step changes nothing.
 */
import { programProblem, type Step } from '../model/program';
import { byCode, type EnergyPacket } from './sim/packet';
import { runProgram } from './sim/program';

export interface Reaction { id: string; version: number; name: string; priority: number; participants: string[]; product: string; steps: Step[] }
export interface Outcome { id: string; version: number; status: 'applied' | 'unavailable' | 'rejected'; reason: string; reacted: number; consumed: number; writes: Record<string, number> }

export const reactionProblem = (r: Reaction): string =>
  new Set(r.participants).size !== r.participants.length || r.participants.length < 2 ? 'needs at least two different participants'
    : r.participants.includes(r.product) ? 'cannot produce one of its own participants' : programProblem(r.steps, []);

export function react(reactions: Reaction[], input: EnergyPacket): { packet: EnergyPacket; outcomes: Outcome[]; consumed: number } {
  let packet = input, total = 0;
  const written = new Set<string>(), outcomes: Outcome[] = [];
  for (const r of [...reactions].sort((a, b) => b.priority - a.priority || byCode(a.id, b.id))) {
    if (!r.participants.some((p) => packet.composition[p])) continue;
    const skip = (status: 'unavailable' | 'rejected', reason: string) => outcomes.push({ id: r.id, version: r.version, status, reason, reacted: 0, consumed: 0, writes: {} });
    const each = Math.min(...r.participants.map((p) => packet.composition[p] ?? 0));
    const invalid = reactionProblem(r);
    if (invalid) { skip('rejected', invalid); continue; }
    if (!each) { skip('unavailable', `missing ${r.participants.filter((p) => !packet.composition[p]).join(', ')}`); continue; }
    const reacted = each * r.participants.length;
    const effect = runProgram(r.steps, { ...packet, quantity: reacted }, {});
    if (effect.failed) { skip('rejected', effect.failed); continue; }
    const clash = Object.keys(effect.writes).find((k) => written.has(k));
    if (clash) { skip('rejected', `write conflict on ${clash}`); continue; }
    Object.keys(effect.writes).forEach((k) => written.add(k));
    const composition = { ...packet.composition };
    for (const p of r.participants) { composition[p]! -= each; if (!composition[p]) delete composition[p]; }
    const made = reacted - effect.consumed;
    if (made) composition[r.product] = (composition[r.product] ?? 0) + made;
    packet = { ...packet, ...effect.writes, composition, quantity: packet.quantity - effect.consumed };
    total += effect.consumed;
    outcomes.push({ id: r.id, version: r.version, status: 'applied', reason: '', reacted, consumed: effect.consumed, writes: effect.writes });
  }
  return { packet, outcomes, consumed: total };
}
