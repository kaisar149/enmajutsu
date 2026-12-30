/** Turns a circle into the fixed plan the simulation runs. Ordering never depends on edit history. */
import type { Behaviour, MagicCircle } from '../../model/types';
import type { Catalog } from '../registry';
import type { Reaction } from '../interaction';
import type { Owned } from '../world';
import type { Law } from '../laws/law';
import type { Step } from '../../model/program';
import { byCode } from './packet';

export const TICKS_PER_SECOND = 60;
export const UNIT = 1000;

export interface PlanNode {
  id: string;
  operationId: string;
  behaviour: Behaviour | undefined;
  element: string;
  /** Numeric settings of the rune, in thousandths, for programs. */
  params: Record<string, number>;
  /** Domains of this rune and of everything that feeds it. */
  domains: string[];
  /** This rune and every rune that feeds it. */
  feeds: string[];
}
export interface PlanLink {
  id: string;
  from: string;
  to: string;
  type: 'energy' | 'signal';
  /** Thousandths of E per second; undefined is unlimited. */
  flow: number | undefined;
  /** Ticks in transit. At least one, so no loop can run within a single tick. */
  ticks: number;
}
export interface Plan { defaults?: Record<string,number>; nodes: PlanNode[]; links: PlanLink[]; laws?: Law[]; reactions?: Reaction[]; operations?: Record<string, Step[]>; scopes?: Record<string, Owned> }

export const LIMITS = { nodes: 500, links: 2000, inFlight: 20000, eventsPerTick: 1000, delayTicks: 3600, intensity: 1e12 } as const;

export function compile(circle: MagicCircle, catalog: Catalog): Plan {
  if (circle.runes.length > LIMITS.nodes || circle.connections.length > LIMITS.links) {
    throw new Error(`A circuit may have at most ${LIMITS.nodes} runes and ${LIMITS.links} connections.`);
  }
  const nodes = circle.runes.filter((r) => r.enabled).map((r): PlanNode => {
    const def = catalog.runes.get(r.definitionId, r.definitionVersion);
    if (!def) throw new Error(`Unknown rune ${r.definitionId}@${r.definitionVersion}`);
    const op = def.operations.map((o) => catalog.operations.get(o.id, o.version)!).find((o) => o.behaviour);
    const b = op?.behaviour;
    return {
      id: r.id,
      operationId: op?.id ?? '',
      behaviour: b,
      params: Object.fromEntries(Object.entries(r.configuration).flatMap(([k, v]) => (typeof v === 'number' ? [[k, Math.round(v * UNIT)]] : []))),
      domains: [...new Set(def.operations.map((o) => catalog.operations.get(o.id, o.version)!.domain))],
      feeds: [r.id],
      element: def.ports.find((p) => p.type === 'energy' && p.direction === 'output')?.acceptedElements?.[0] ?? 'raw',
    };
  }).sort((a, b) => byCode(a.id, b.id));

  const present = new Set(nodes.map((n) => n.id));
  const links: PlanLink[] = [];
  for (const c of circle.connections) {
    if (!c.enabled || c.type === 'structural' || !present.has(c.sourceNodeId) || !present.has(c.targetNodeId)) continue;
    const { flowRate, delay = 0 } = c.configuration ?? {};
    links.push({
      id: c.id, from: c.sourceNodeId, to: c.targetNodeId, type: c.type,
      flow: flowRate === undefined ? undefined : Math.max(0, Math.round(flowRate * UNIT)),
      ticks: 1 + Math.max(0, Math.min(LIMITS.delayTicks, Math.round(delay * TICKS_PER_SECOND))),
    });
  }
  const byId = new Map(nodes.map((n) => [n.id, n]));
  for (let changed = true; changed;) {
    changed = false;
    for (const l of links) {
      const from = byId.get(l.from)!, to = byId.get(l.to)!;
      for (const x of from.feeds) if (!to.feeds.includes(x)) { to.feeds.push(x); changed = true; }
      for (const d of from.domains) if (!to.domains.includes(d)) { to.domains.push(d); changed = true; }
    }
  }
  nodes.forEach((n) => { n.domains.sort(byCode); n.feeds.sort(byCode); });
  return { nodes, links: links.sort((a, b) => byCode(a.id, b.id)) };
}
