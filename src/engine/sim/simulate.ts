/**
 * The headless simulation (brief §11). `step` is pure: it reads one state and returns the next.
 * Numbered comments follow the pipeline of §11.5.
 */
import { advance, apply, createWorld, type World } from '../world';
import { react, type Outcome } from '../interaction';
import { evaluate, runProgram } from './program';
import { LIMITS, TICKS_PER_SECOND, type Plan, type PlanLink, type PlanNode } from './compile';
import { applyLaws } from '../laws/law';
import { byCode, empty, emitted, mergeCauses, mix, split, type EnergyPacket } from './packet';
import { schedule, type Scheduled } from './queue';

export type StabilityLevel = 'high' | 'moderate' | 'low' | 'critical';
export const stabilityLevel = (s: number): StabilityLevel => (s >= 750 ? 'high' : s >= 500 ? 'moderate' : s >= 250 ? 'low' : 'critical');

export type EventType = 'threshold-reached' | 'trigger-activated' | 'energy-released' | 'overload' | 'stability-failure' | 'limit-exceeded';
export interface SimEvent {
  /** What the laws produced. */
  note?: string; tick: number; type: EventType; runeId: string; quantity?: number; composition?: Record<string, number>; intensity?: number; temperature?: number; frequency?: number; cause: number }

export interface CausalRecord {
  id: number;
  tick: number;
  runeId: string;
  operationId: string;
  action: 'produced' | 'sent' | 'arrived' | 'transformed' | 'rejected' | 'released' | 'dissipated' | 'overflowed' | 'sensed' | 'stored' | 'event';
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
  triggerCause?: number;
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
  world: World;
  reactions: (Outcome & { tick: number; node: string })[];
  ledger: Ledger;
  halted: boolean;
}

export interface TickResult { state: SimState; events: SimEvent[]; records: CausalRecord[] }

export function createState(plan: Plan, seed = 1): SimState {
  const nodes: Record<string, NodeState> = {};
  for (const n of plan.nodes) nodes[n.id] = { held: empty(), inputs: {}, carry: 0, open: false, above: false, overloaded: false, failed: false };
  return {
    tick: 0, seed, rng: seed >>> 0, nextRecord: 1, nextSeq: 1, nodes, inFlight: [], events: [], linkCarry: {}, world: createWorld(), reactions: [],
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
  // Local clocks move first, so a rate changed this tick counts from the next one.
  advance(state.world, tick);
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
    const before = s.held;
    s.held = mix(s.held, { ...packet, causes: [cause] });
    // The arrival is the merge point. Keep the previous packet as a graph
    // parent instead of copying all ancestors along the next link.
    const arrival = records[cause - records[0]!.id]!;
    if(before.quantity && packet.quantity){
      arrival.causes=mergeCauses(arrival.causes,before.causes);
      s.held.causes=[cause];
    }
    const { changes } = arrival;
    changes.push({ property: 'quantity', from: before.quantity, to: s.held.quantity });
    // An empty rune has no stability to change from.
    if (before.quantity && before.stability !== s.held.stability) changes.push({ property: 'stability', from: before.stability, to: s.held.stability });
  };

  const arrivals = plan.reactions?.filter(r=>r.phase==='arrival') ?? [];
  function supplies(node:PlanNode,packet:EnergyPacket) {
    const supplied: Record<string, number[]> = {};
    for (const id of node.feeds) for (const [k, v] of Object.entries(byId.get(id)!.params)) (supplied[k] ??= []).push(v);
    for(const [key,value] of Object.entries({...plan.defaults,...state.world.properties,...state.world.entities['entity-1']!.properties,...state.world.regions['region-1']!.properties,...packet}))
      if(key.includes('.') && typeof value==='number') supplied[key]=[value];
    return supplied;
  }
  function storeReaction(packet: EnergyPacket, outcomes: Outcome[]) {
    const writes = Object.assign({}, ...outcomes.filter(o=>o.status==='applied').map(o=>o.writes));
    const changes = apply(state.world,'entity-1',plan.scopes??{},writes,new Set(Object.keys(writes)));
    for(const key of Object.keys(writes)) if(plan.scopes?.[key]) Reflect.deleteProperty(packet,key);
    return changes;
  }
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
      if (node.behaviour?.discharge && message.signal > 0) { s.open = true; s.triggerCause = message.cause; }
      continue;
    }
    let packet = message.energy;
    if(arrivals.length){
      const result=react(arrivals,packet,{domains:node.domains,laws:(plan.laws??[]).map(l=>l.name),supplied:supplies(node,packet),operations:plan.operations??{}});
      if(result.outcomes.length){
        state.reactions.push(...result.outcomes.map(o=>({...o,tick,node:node.id})));
        state.ledger.cost+=result.consumed;
        state.ledger.dissipated+=result.lost;
        const changes=storeReaction(result.packet,result.outcomes);
        for(const [k,value] of Object.entries(result.packet)) if(typeof value==='number' && packet[k as 'quantity']!==value)
          changes.push({property:k,from:packet[k as 'quantity']??0,to:value});
        const parent=record(node,result.lost?'dissipated':'transformed',{causes:packet.causes,cost:result.consumed+result.lost,changes,constraints:result.outcomes.map(o=>o.id+' '+o.status+' '+o.reason)});
        packet={...result.packet,causes:[parent]};
        if(!packet.quantity) continue;
      }
    }
    let cause: number;
    const b = node.behaviour;
    if (b?.steps) {
      const entity = state.world.entities['entity-1']!;
      const owned = {...state.world.properties,...state.world.regions[entity.region]!.properties,...entity.properties};
      const effect = runProgram(b.steps, packet, {...node.params,...owned});
      const stored = apply(state.world,entity.id,plan.scopes??{},effect.writes,new Set(Object.keys(effect.writes)));
      for(const key of Object.keys(effect.writes)) if(plan.scopes?.[key]) Reflect.deleteProperty(effect.writes,key);
      const changes = Object.entries(effect.writes).map(([property, to]) => ({ property, from: packet[property as 'intensity'] ?? 0, to }));
      changes.push(...stored);
      if (effect.consumed) changes.push({ property: 'quantity', from: packet.quantity, to: packet.quantity - effect.consumed });
      // A failed program changes nothing: the energy passes on as it arrived.
      cause = record(node, effect.failed ? 'rejected' : 'transformed', {
        cost: effect.consumed, causes: packet.causes, constraints: effect.failed ? [effect.failed] : effect.capped, changes,
      });
      state.ledger.cost += effect.consumed;
      packet = { ...split(packet, packet.quantity - effect.consumed)[0], ...(effect.consumed < packet.quantity ? effect.writes : {}) };
    } else {
      cause = record(node, 'arrived', { causes: packet.causes });
    }
    if (b?.capacity !== undefined) {
      const [kept, spill] = split(packet, Math.max(0, evaluate(b.capacity, node.params, s.held.quantity) - s.held.quantity));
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
    const rate = node.behaviour?.source;
    if (rate === undefined) continue;
    const s = state.nodes[node.id]!;
    const total = s.carry + evaluate(rate, node.params, s.held.quantity);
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
    const b = node.behaviour;
    if (b?.capacity !== undefined) return s.held.quantity < evaluate(b.capacity, node.params, s.held.quantity);
    // Without a signal link a discharge is an open channel; with one it waits to be triggered.
    if (b?.discharge) return s.open || !plan.links.some((l) => l.to === id && l.type === 'signal');
    if (!b?.steps || seen.has(id)) return false;
    seen.add(id);
    return outgoing(id, 'energy').some((l) => accepting(l.to, seen));
  };
  const willAccept = new Map(plan.nodes.map((n) => [n.id, accepting(n.id, new Set())]));
  const send = (link: PlanLink, message: Message, priority = 0) =>
    schedule(state.inFlight, { tick: tick + link.ticks, priority, seq: state.nextSeq++, item: message });

  for (const node of plan.nodes) {
    const s = state.nodes[node.id]!;
    if (node.behaviour?.discharge) continue;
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
    if (node.behaviour?.source !== undefined && node.behaviour.capacity === undefined && s.held.quantity) {
      state.ledger.dissipated += s.held.quantity;
      record(node, 'dissipated', { causes: s.held.causes, cost: s.held.quantity, changes: [{ property: 'quantity', from: s.held.quantity, to: 0 }] });
      s.held = empty();
    }
  }

  // Releases consume what has reached them.
  for (const node of plan.nodes) {
    const s = state.nodes[node.id]!;
    if (!node.behaviour?.discharge || !s.held.quantity) continue;
    const supplied=supplies(node,s.held);
    const reaction = react(plan.reactions?.filter(r=>r.phase!=='arrival') ?? [], s.held, {
      domains: node.domains, laws: (plan.laws ?? []).map((l) => l.name), supplied, operations: plan.operations ?? {},
    });
    if (reaction.outcomes.length) {
      state.reactions.push(...reaction.outcomes.map((o) => ({ ...o, tick: state.tick, node: node.id })));
      state.ledger.cost += reaction.consumed;
      const changes = (['quantity', 'intensity', 'stability', 'temperature', 'frequency'] as const)
        .map((property) => ({ property: property as string, from: s.held[property], to: reaction.packet[property] }));
      for (const element of new Set([...Object.keys(s.held.composition), ...Object.keys(reaction.packet.composition)])) {
        changes.push({ property: `composition.${element}`, from: s.held.composition[element] ?? 0, to: reaction.packet.composition[element] ?? 0 });
      }
      changes.push(...storeReaction(reaction.packet,reaction.outcomes));
      for(const [k,v] of Object.entries(reaction.packet)) if(k.includes('.') && typeof v==='number') changes.push({property:k,from:s.held[k as 'quantity']??0,to:v});
      const reactionId = record(node, 'transformed', { causes: s.held.causes, cost: reaction.consumed, changes: changes.filter((c) => c.from !== c.to), constraints: reaction.outcomes.map((o) => `${o.id}: ${o.status} ${o.reason}`.trim()) });
      s.held = { ...reaction.packet, causes: [reactionId] };
      if (reaction.lost) {
        state.ledger.dissipated += reaction.lost;
        const why = reaction.outcomes.filter((o) => o.status === 'rejected').map((o) => `${o.name} failed: ${o.reason}`).join(', ');
        const gone = record(node, 'dissipated', { causes: s.held.causes, cost: reaction.lost, constraints: [why] });
        if (s.open) emit(node, 'stability-failure', [gone], { note: why });
        s.held = empty();
        s.open = false;
        continue;
      }
    }
    const { composition } = s.held;
    let causes = s.open && s.triggerCause ? [...s.held.causes,s.triggerCause] : s.held.causes;
    const worldValues = {...state.world.properties,...state.world.entities['entity-1']!.properties,...state.world.regions['region-1']!.properties};
    const runtime = Object.fromEntries(Object.entries(worldValues).filter(([id])=>id.includes('.')));
    for(const [key,values] of Object.entries(supplied)) if(key.includes('.') && new Set(values).size===1 && !(key in runtime)) runtime[key]=values[0]!;
    const result = applyLaws(plan.laws ?? [], {...runtime,...s.held}, composition, node.domains);
    const level = stabilityLevel(result.v.stability);
    // Moderate stability leaks a tenth; low stability halves the intensity.
    const leak = level === 'moderate' && !result.failed ? Math.floor(result.v.quantity / 10) : 0;
    const distorted = level === 'low' && !result.failed;
    const quantity = result.v.quantity - leak;
    const intensity = distorted ? Math.floor(result.v.intensity / 2) : result.v.intensity;
    const spent = s.held.quantity - result.v.quantity;
    state.ledger.cost += spent;
    if (spent && !result.failed) causes = [record(node, 'transformed', { causes, cost: spent, laws: result.applied, changes: [{ property: 'quantity', from: s.held.quantity, to: result.v.quantity }] })];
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
      record(node, 'dissipated', { causes, cost: leak, constraints: ['leakage'], changes: [{ property: 'quantity', from: result.v.quantity, to: quantity }] });
    }
    const note = [...(leak ? [`leaked ${leak / 1000} E`] : []), ...(distorted ? ['distorted'] : []), ...reaction.outcomes.flatMap((o) => {
      const rule = plan.reactions!.find((r) => r.id === o.id)!;
      if (o.status === 'applied') return [rule.product ? `made ${rule.product}` : `${o.name} applied`];
      // Failures of authored interactions are worth seeing; an element simply being absent is not.
      return rule.domains && o.status === 'rejected' ? [`${o.name} rejected: ${o.reason}`] : [];
    }), ...result.made.map((m) => `made ${m}`), ...Object.entries(Object.assign({}, ...(plan.laws ?? []).map((l) => l.vocab)) as Record<string, number>)
      .filter(([id, start]) => result.written.has(id) && result.v[id as 'intensity'] !== start).map(([id]) => `${id} ${result.v[id as 'intensity'] / 1000}`)].join(', ');
    const changes = [{ property: 'quantity', from: quantity, to: 0 }, ...[
      { property: 'intensity', from: s.held.intensity, to: intensity }, { property: 'stability', from: s.held.stability, to: result.v.stability },
    ].filter((c) => c.from !== c.to)];
    const cause = record(node, 'released', { causes, cost: quantity, laws: result.applied, changes });
    const stored = apply(state.world, 'entity-1', plan.scopes ?? {}, result.v as Partial<Record<string, number>>, result.written);
    if (stored.length) record(node, 'stored', { causes: [cause], laws: result.applied, changes: stored });
    if (s.open) emit(node, 'energy-released', [cause], { quantity, composition, intensity, temperature: s.held.temperature, frequency: s.held.frequency, note });
    s.held = empty();
    s.open = false;
  }

  // Stores report their level.
  for (const node of plan.nodes) {
    const report = node.behaviour?.report;
    if (report === undefined) continue;
    const held = state.nodes[node.id]!.held;
    for (const link of outgoing(node.id, 'signal')) {
      const cause = record(node, 'sent', { causes: held.causes });
      send(link, { link: link.id, to: link.to, signal: evaluate(report, node.params, held.quantity), cause });
    }
  }

  // 7–8. Conditions and events.
  for (const node of plan.nodes) {
    const fire = node.behaviour?.fire;
    if (fire === undefined) continue;
    const s = state.nodes[node.id]!;
    const level = Object.keys(s.inputs).sort(byCode).reduce((sum, k) => sum + s.inputs[k]!, 0);
    const above = Object.keys(s.inputs).length > 0 && evaluate(fire, node.params, s.held.quantity, level) > 0;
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
    if (node.behaviour?.fire === undefined) continue;
    const id = state.nextRecord++;
    records.push({ id, tick: state.tick, runeId: node.id, operationId: node.operationId, action: 'sensed', changes: [], cost: 0, laws: [], constraints: ['test-trigger'], causes: [] });
    schedule(state.events, { tick: state.tick + 1, priority: 0, seq: state.nextSeq++, item: { type: 'trigger-activated', runeId: node.id, cause: id } });
  }
  return { state, events: [], records };
}
