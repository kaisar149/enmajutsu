/**
 * Entities, regions, resources and local time. The global tick schedules everything and is never
 * scaled; a region only accumulates its own local time at its own rate. Numbers are thousandths.
 */
import defaults from '../model/definitions/world.json';

export interface Ref { id: string; version: number }
export interface Region { id: string; definition: Ref; parent?: string; properties: Record<string, number>; rate: number; local: number }
export interface Entity { id: string; definition: Ref; region: string; properties: Record<string, number> }
export interface Resource { unit: string; rule: 'created'; created: number; destroyed: number }
export interface Pending { id: string; region: string; due: number; seq: number }
export interface World {
  properties: Record<string, number>;
  regions: Record<string, Region>;
  entities: Record<string, Entity>;
  /** Resources other than energy, which keeps its conserved ledger in the simulation state. */
  resources: Record<string, Resource>;
  pending: Pending[];
  fired: (Pending & { tick: number })[];
  nextSeq: number;
}

export const createWorld = (): World => ({
  properties: {},
  regions: { 'region-1': { id: 'region-1', definition: { ...defaults.region }, properties: {}, rate: 1000, local: 0 } },
  entities: { 'entity-1': { id: 'entity-1', definition: { ...defaults.entity }, region: 'region-1', properties: {} } },
  resources: {}, pending: [], fired: [], nextSeq: 0,
});

/** Due after `delay` of the region's local time. A thousandth-tick is the unit of both. */
export function scheduleLocal(world: World, id: string, region: string, delay: number): void {
  world.pending.push({ id, region, due: world.regions[region]!.local + Math.max(0, delay), seq: world.nextSeq++ });
}

/** One global tick. Events due on the same tick fire by local due time, then region id, then order scheduled. */
export function advance(world: World, tick: number): void {
  for (const r of Object.values(world.regions)) r.local += r.rate;
  const ready = (p: Pending) => p.due <= world.regions[p.region]!.local;
  const due = world.pending.filter(ready).sort((a, b) => a.due - b.due || (a.region < b.region ? -1 : a.region > b.region ? 1 : 0) || a.seq - b.seq);
  world.pending = world.pending.filter((p) => !ready(p));
  world.fired.push(...due.map((p) => ({ ...p, tick })));
}

export interface Owned { scope: 'entity' | 'region' | 'world'; rate?: boolean }

export interface WorldChange { property: string; from: number; to: number }

/**
 * Stores what a release wrote on the target entity, its region, or the world, and returns every
 * change made. A property no law wrote keeps its value, so a rate lasts until replaced.
 */
export function apply(world: World, target: string, owned: Record<string, Owned>, values: Record<string, number | undefined>, written: ReadonlySet<string>): WorldChange[] {
  const entity = world.entities[target]!;
  const region = world.regions[entity.region]!;
  const changes: WorldChange[] = [];
  const set = (object: Record<string, number>, key: string, to: number, property: string, start = 0) => {
    const from = object[key] ?? start;
    object[key] = to;
    if (from !== to) changes.push({ property, from, to });
  };
  for (const [id, { scope, rate }] of Object.entries(owned)) {
    const value = values[id];
    if (value === undefined || !written.has(id)) continue;
    if (scope === 'entity') {
      // What happens to an entity adds up, and is accounted as a created resource.
      set(entity.properties, id, (entity.properties[id] ?? 0) + value, `${entity.id}.${id}`);
      const resource = (world.resources[id] ??= { unit: id, rule: 'created', created: 0, destroyed: 0 });
      set(resource as unknown as Record<string, number>, 'created', resource.created + value, `resource.${id}.created`);
    } else if (scope === 'region') set(region.properties, id, value, `${region.id}.${id}`);
    else set(world.properties, id, value, `world.${id}`);
    if (rate && scope === 'region') set(region as unknown as Record<string, number>, 'rate', value, `${region.id}.rate`);
  }
  return changes;
}
