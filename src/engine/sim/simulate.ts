/**
 * The headless simulation (brief §11). `step` is pure: it reads one state and returns the next.
 * Numbered comments follow the pipeline of §11.5.
 */
import { LIMITS, TICKS_PER_SECOND, UNIT, type Plan, type PlanLink, type PlanNode } from './compile';
import { applyLaws } from '../laws/law';
import { byCode, empty, emitted, mergeCauses, mix, split, type EnergyPacket } from './packet';
import { schedule, type Scheduled } from './queue';

export type StabilityLevel = 'high' | 'moderate' | 'low' | 'critical';
export const stabilityLevel = (s: number): StabilityLevel => (s >= 750 ? 'high' : s >= 500 ? 'moderate' : s >= 250 ? 'low' : 'critical');

export type EventType = 'threshold-reached' | 'trigger-activated' | 'energy-released' | 'overload' | 'stability-failure' | 'limit-exceeded';
export interface SimEvent {
  /** What the laws produced. */
  note?: string; tick: number; type: EventType; runeId: string; quantity?: number; composition?: Record<string, number>; intensity?: number; cause: number }

export interface CausalRecord {
  id: number;
  tick: number;
  runeId: string;
  operationId: string;
  action: 'produced' | 'sent' | 'arrived' | 'amplified' | 'released' | 'dissipated' | 'overflowed' | 'sensed' | 'event';
  changes: { property: string; from: number; to: number }[];
  /** Energy consumed, in thousandths. */
  cost: number;
  /** Filled once laws exist. */
  laws: string[];
  constraints: string[];
  causes: number[];
  event?: EventType;
}

export interface NodeState {
  held: EnergyPacket;
  /** Latest signal per incoming link. */
  inputs: Record<string, number>;
  /** Production remainder, so a rate is exact over each second. */
  carry: number;
  open: boolean;
  above: boolean;
  overloaded: boolean;
  failed: boolean;
}

type Message =
  | { link: string; to: string; energy: EnergyPacket }
  | { link: string; to: string; signal: number; cause: number };
type Pending = { type: 'threshold-reached' | 'trigger-activated'; runeId: string; cause: number };

export interface Ledger { produced: number; released: number; cost: number; overflow: number; dissipated: number }

export interface SimState {
  tick: number;
  seed: number;
  rng: number;
  nextRecord: number;
  nextSeq: number;
  nodes: Record<string, NodeState>;
  inFlight: Scheduled<Message>[];
  events: Scheduled<Pending>[];
  linkCarry: Record<string, number>;
  ledger: Ledger;
  halted: boolean;
}

export interface TickResult { state: SimState; events: SimEvent[]; records: CausalRecord[] }

export function createState(plan: Plan, seed = 1): SimState {
  const nodes: Record<string, NodeState> = {};
  for (const n of plan.nodes) nodes[n.id] = { held: empty(), inputs: {}, carry: 0, open: false, above: false, overloaded: false, failed: false };
  return {
    tick: 0, seed, rng: seed >>> 0, nextRecord: 1, nextSeq: 1, nodes, inFlight: [], events: [], linkCarry: {},
    ledger: { produced: 0, released: 0, cost: 0, overflow: 0, dissipated: 0 }, halted: false,
  };
}

/** Energy held or travelling. produced = released + cost + overflow + dissipated + this. */
export const energyInSystem = (s: SimState): number =>
  Object.values(s.nodes).reduce((sum, n) => sum + n.held.quantity, 0)
  + s.inFlight.reduce((sum, m) => sum + ('energy' in m.item ? m.item.energy.quantity : 0), 0);

export function step(plan: Plan, previous: SimState): TickResult {
  if (previous.halted) return { state: previous, events: [], records: [] };
  // 1. A private copy of the last committed state; `previous` is never touched.
  const state = structuredClone(previous);
  const tick = ++state.tick;
  const events: SimEvent[] = [];
  const records: CausalRecord[] = [];
  const byId = new Map(plan.nodes.map((n) => [n.id, n]));
  const outgoing = (id: string, type: PlanLink['type']) => plan.links.filter((l) => l.from === id && l.type === type);

  const record = (node: PlanNode, action: CausalRecord['action'], extra: Partial<CausalRecord> = {}): number => {
    const id = state.nextRecord++;
    records.push({ id, tick, runeId: node.id, operationId: node.operationId, action, changes: [], cost: 0, laws: [], constraints: [], causes: [], ...extra });
    return id;
  };
  const emit = (node: PlanNode, type: EventType, causes: number[], extra: Partial<SimEvent> = {}) => {
    const cause = record(node, 'event', { causes, event: type });
    events.push({ tick, type, runeId: node.id, cause, ...extra });
    return cause;
  };
  const hold = (node: PlanNode, packet: EnergyPacket, cause: number) => {
    const s = state.nodes[node.id]!;
    const before = s.held.quantity;
    s.held = mix(s.held, { ...packet, causes: [cause] });
    records[cause - records[0]!.id]!.changes.push({ property: 'quantity', from: before, to: s.held.quantity });
  };

  // Deliveries due now. Transformations (5) and storage limits (6) apply on arrival.
  while (state.inFlight[0] && state.inFlight[0].tick <= tick) {
    const message = state.inFlight.shift()!.item;
    const node = byId.get(message.to)!;
    const s = state.nodes[node.id]!;
    if ('signal' in message) {
      if (s.inputs[message.link] !== message.signal) {
        record(node, 'sensed', { causes: [message.cause], changes: [{ property: 'signal', from: s.inputs[message.link] ?? 0, to: message.signal }] });
      }
      s.inputs[message.link] = message.signal;
      if (node.behaviour?.kind === 'release' && message.signal > 0) s.open = true;
      continue;
    }
    let packet = message.energy;
    let cause: number;
    const b = node.behaviour;
    if (b?.kind === 'amplify') {
      const extraGain = Math.max(0, node.value - UNIT);
      const fraction = Math.min(UNIT, Math.floor((extraGain * b.costPerGain) / UNIT));
      const cost = Number((BigInt(packet.quantity) * BigInt(fraction)) / BigInt(UNIT));
      const wanted = Math.floor((packet.intensity * node.value) / UNIT);
      const intensity = Math.min(LIMITS.intensity, wanted);
      const stability = Math.max(0, packet.stability - Math.floor((extraGain * b.stabilityPerGain) / UNIT));
      cause = record(node, 'amplified', {
        cost, causes: packet.causes, constraints: wanted > intensity ? ['intensity-cap'] : [],
        changes: [{ property: 'intensity', from: packet.intensity, to: intensity }, { property: 'stability', from: packet.stability, to: stability }],
      });
      state.ledger.cost += cost;
      packet = { ...split(packet, packet.quantity - cost)[0], intensity, stability };
    } else {
      cause = record(node, 'arrived', { causes: packet.causes });
    }
    if (b?.kind === 'store') {
      const [kept, spill] = split(packet, Math.max(0, node.value - s.held.quantity));
      hold(node, kept, cause);
      if (spill.quantity) {
        state.ledger.overflow += spill.quantity;
        const lost = record(node, 'overflowed', { causes: [cause], cost: spill.quantity, constraints: ['capacity'] });
        if (!s.overloaded) emit(node, 'overload', [lost], { quantity: spill.quantity });
      }
      s.overloaded = spill.quantity > 0;
    } else {
      hold(node, packet, cause);
    }
  }

  // 2. Sources.
  for (const node of plan.nodes) {
    if (node.behaviour?.kind !== 'emit') continue;
    const s = state.nodes[node.id]!;
    const total = s.carry + node.value;
    const quantity = Math.floor(total / TICKS_PER_SECOND);
    s.carry = total % TICKS_PER_SECOND;
    if (!quantity) continue;
    state.ledger.produced += quantity;
    const cause = record(node, 'produced');
    hold(node, emitted(quantity, node.element, cause), cause);
  }

  // 3–4. Transfers. Who can accept is decided before anything moves, so node order cannot matter.
  const accepting = (id: string, seen: Set<string>): boolean => {
    const node = byId.get(id)!;
    const s = state.nodes[id]!;
    switch (node.behaviour?.kind) {
      case 'store': return s.held.quantity < node.value;
      // Without a signal link a release is an open channel; with one it waits to be triggered.
      case 'release': return s.open || !plan.links.some((l) => l.to === id && l.type === 'signal');
      case 'amplify': {
        if (seen.has(id)) return false;
        seen.add(id);
        return outgoing(id, 'energy').some((l) => accepting(l.to, seen));
      }
      default: return false;
    }
  };
  const willAccept = new Map(plan.nodes.map((n) => [n.id, accepting(n.id, new Set())]));
  const send = (link: PlanLink, message: Message, priority = 0) =>
    schedule(state.inFlight, { tick: tick + link.ticks, priority, seq: state.nextSeq++, item: message });

  for (const node of plan.nodes) {
    const s = state.nodes[node.id]!;
    const kind = node.behaviour?.kind;
    if (kind === 'release') continue;
    const targets = outgoing(node.id, 'energy').filter((l) => willAccept.get(l.to));
    if (targets.length && s.held.quantity) {
      const share = Math.floor(s.held.quantity / targets.length);
      const spare = s.held.quantity % targets.length;
      targets.forEach((link, i) => {
        let allowed = share + (i < spare ? 1 : 0);
        const constraints: string[] = [];
        if (link.flow !== undefined) {
          const total = (state.linkCarry[link.id] ?? 0) + link.flow;
          state.linkCarry[link.id] = total % TICKS_PER_SECOND;
          const limit = Math.floor(total / TICKS_PER_SECOND);
          if (limit < allowed) { allowed = limit; constraints.push('flow-rate'); }
        }
        const [packet, rest] = split(s.held, allowed);
        if (!packet.quantity) return;
        const cause = record(node, 'sent', {
          causes: s.held.causes, constraints, changes: [{ property: 'quantity', from: s.held.quantity, to: rest.quantity }],
        });
        s.held = rest;
        send(link, { link: link.id, to: link.to, energy: { ...packet, causes: [cause] } });
      });
    }
    // A source cannot keep what nothing will take.
    if (kind === 'emit' && s.held.quantity) {
      state.ledger.dissipated += s.held.quantity;
      record(node, 'dissipated', { causes: s.held.causes, cost: s.held.quantity, changes: [{ property: 'quantity', from: s.held.quantity, to: 0 }] });
      s.held = empty();
    }
  }

  // Releases consume what has reached them.
  for (const node of plan.nodes) {
    const s = state.nodes[node.id]!;
    if (node.behaviour?.kind !== 'release' || !s.held.quantity) continue;
    const { composition, causes } = s.held;
    const result = applyLaws(plan.laws ?? [], s.held, composition, node.domains);
    const level = stabilityLevel(result.v.stability);
    // Moderate stability leaks a tenth; low stability halves the intensity.
    const leak = level === 'moderate' && !result.failed ? Math.floor(result.v.quantity / 10) : 0;
    const distorted = level === 'low' && !result.failed;
    const quantity = result.v.quantity - leak;
    const intensity = distorted ? Math.floor(result.v.intensity / 2) : result.v.intensity;
    state.ledger.cost += s.held.quantity - result.v.quantity;
    if (result.failed) {
      state.ledger.dissipated += quantity;
      const lost = record(node, 'dissipated', { causes, cost: s.held.quantity, laws: result.applied, constraints: [result.failed] });
      if (s.open) emit(node, 'stability-failure', [lost]);
      s.held = empty();
      s.open = false;
      continue;
    }
    state.ledger.released += quantity;
    if (leak) {
      state.ledger.dissipated += leak;
      record(node, 'dissipated', { causes, cost: leak, constraints: ['leakage'] });
    }
    const note = [...(leak ? [`leaked ${leak / 1000} E`] : []), ...(distorted ? ['distorted'] : []), ...result.made.map((m) => `made ${m}`), ...Object.entries(Object.assign({}, ...(plan.laws ?? []).map((l) => l.vocab)) as Record<string, number>)
      .filter(([id, start]) => result.v[id as 'intensity'] !== start).map(([id]) => `${id} ${result.v[id as 'intensity'] / 1000}`)].join(', ');
    const cause = record(node, 'released', { causes, cost: quantity, laws: result.applied, changes: [{ property: 'quantity', from: quantity, to: 0 }] });
    if (s.open) emit(node, 'energy-released', [cause], { quantity, composition, intensity, note });
    s.held = empty();
    s.open = false;
  }

  // Stores report their level.
  for (const node of plan.nodes) {
    if (node.behaviour?.kind !== 'store') continue;
    const held = state.nodes[node.id]!.held;
    for (const link of outgoing(node.id, 'signal')) {
      const cause = record(node, 'sent', { causes: held.causes });
      send(link, { link: link.id, to: link.to, signal: held.quantity, cause });
    }
  }

  // 7–8. Conditions and events.
  for (const node of plan.nodes) {
    if (node.behaviour?.kind !== 'threshold') continue;
    const s = state.nodes[node.id]!;
    const level = Object.keys(s.inputs).sort(byCode).reduce((sum, k) => sum + s.inputs[k]!, 0);
    const above = Object.keys(s.inputs).length > 0 && level >= node.value;
    if (above !== s.above) {
      const causes = mergeCauses(records.filter((r) => r.runeId === node.id && r.action === 'sensed').map((r) => r.id));
      const cause = record(node, 'sensed', { causes, changes: [{ property: 'above-threshold', from: Number(s.above), to: Number(above) }] });
      if (above) schedule(state.events, { tick, priority: 1, seq: state.nextSeq++, item: { type: 'threshold-reached', runeId: node.id, cause } });
      s.above = above;
    }
  }

  // 9. Resolve due events. The limit stops a runaway chain; the rest waits for the next tick.
  let resolved = 0;
  while (state.events[0] && state.events[0].tick <= tick) {
    if (resolved++ >= LIMITS.eventsPerTick) {
      emit(byId.get(state.events[0].item.runeId)!, 'limit-exceeded', [state.events[0].item.cause]);
      break;
    }
    const pending = state.events.shift()!.item;
    const node = byId.get(pending.runeId)!;
    const cause = emit(node, pending.type, [pending.cause]);
    if (pending.type === 'threshold-reached') {
      schedule(state.events, { tick, priority: 0, seq: state.nextSeq++, item: { type: 'trigger-activated', runeId: node.id, cause } });
    } else {
      for (const link of outgoing(node.id, 'signal')) send(link, { link: link.id, to: link.to, signal: 1, cause });
    }
  }

  // 10. Constraints.
  for (const node of plan.nodes) {
    const s = state.nodes[node.id]!;
    const critical = s.held.quantity > 0 && stabilityLevel(s.held.stability) === 'critical';
    if (critical && !s.failed) emit(node, 'stability-failure', s.held.causes);
    s.failed = critical;
  }
  if (state.inFlight.length > LIMITS.inFlight && plan.nodes[0]) {
    emit(plan.nodes[0], 'limit-exceeded', []);
    state.halted = true;
  }

  // 11–13. The returned state is the commit and the render snapshot.
  return { state, events, records };
}

export function run(plan: Plan, ticks: number, seed = 1): { state: SimState; events: SimEvent[]; records: CausalRecord[] } {
  let state = createState(plan, seed);
  const events: SimEvent[] = [], records: CausalRecord[] = [];
  for (let i = 0; i < ticks; i++) {
    const result = step(plan, state);
    state = result.state;
    events.push(...result.events);
    records.push(...result.records);
  }
  return { state, events, records };
}

/** A hand-fired trigger, for testing: every trigger rune pulses as if its condition had been met. */
export function testTrigger(plan: Plan, previous: SimState): TickResult {
  const state = structuredClone(previous);
  const records: CausalRecord[] = [];
  for (const node of plan.nodes) {
    if (node.behaviour?.kind !== 'threshold') continue;
    const id = state.nextRecord++;
    records.push({ id, tick: state.tick, runeId: node.id, operationId: node.operationId, action: 'sensed', changes: [], cost: 0, laws: [], constraints: ['test-trigger'], causes: [] });
    schedule(state.events, { tick: state.tick + 1, priority: 0, seq: state.nextSeq++, item: { type: 'trigger-activated', runeId: node.id, cause: id } });
  }
  return { state, events: [], records };
}
