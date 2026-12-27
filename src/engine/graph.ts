/**
 * Pure editing operations on a circle. Each returns a new circle, or the same object when nothing
 * changes. Causal records (brief §15.4) describe simulation state changes and start in Phase 3.
 */
import { angleOf, BOUNDS, clamp, polar, round, type Point } from './geometry';
import { nextId } from './ids';
import { isStorage } from '../model/schema';
import type { RuneRegistry } from './registry';
import type { CircuitConnection, MagicCircle, PortDefinition, PropertyValue, RuneInstance, Shape } from '../model/types';

export interface PortRef { nodeId: string; portId: string }
export type ConnectResult = { ok: true; circle: MagicCircle } | { ok: false; reason: string };

const place = (p: Point) => ({ x: round(clamp(p.x, -BOUNDS, BOUNDS)), y: round(clamp(p.y, -BOUNDS, BOUNDS)) });

export function addRune(circle: MagicCircle, registry: RuneRegistry, definitionId: string, at: Point): { circle: MagicCircle; runeId: string } {
  const def = registry.get(definitionId);
  if (!def) throw new Error(`Unknown rune ${definitionId}`);
  const rune: RuneInstance = {
    id: nextId('rune', circle.runes),
    definitionId,
    definitionVersion: def.version,
    position: { ...place(at), rotation: 0 },
    configuration: Object.fromEntries(def.properties.map((p) => [p.id, p.defaultValue])),
    enabled: true,
  };
  return { circle: { ...circle, runes: [...circle.runes, rune] }, runeId: rune.id };
}

function updateRune(circle: MagicCircle, id: string, change: (r: RuneInstance) => RuneInstance): MagicCircle {
  let changed = false;
  const runes = circle.runes.map((r) => {
    if (r.id !== id) return r;
    const next = change(r);
    changed ||= next !== r;
    return next;
  });
  return changed ? { ...circle, runes } : circle;
}

export function moveRune(circle: MagicCircle, id: string, to: Point): MagicCircle {
  return updateRune(circle, id, (r) => {
    const p = place(to);
    return p.x === r.position.x && p.y === r.position.y ? r : { ...r, position: { ...r.position, ...p } };
  });
}

export function rotateRune(circle: MagicCircle, id: string, degrees: number): MagicCircle {
  if (!Number.isFinite(degrees)) return circle;
  const rotation = round(((degrees % 360) + 360) % 360);
  return updateRune(circle, id, (r) => (r.position.rotation === rotation ? r : { ...r, position: { ...r.position, rotation } }));
}

export function setRuneEnabled(circle: MagicCircle, id: string, enabled: boolean): MagicCircle {
  return updateRune(circle, id, (r) => (r.enabled === enabled ? r : { ...r, enabled }));
}

/** Rejects unknown properties and wrong storage types; clamps numbers to the declared range. */
export function configureRune(circle: MagicCircle, registry: RuneRegistry, id: string, propertyId: string, value: PropertyValue): MagicCircle {
  return updateRune(circle, id, (r) => {
    const prop = registry.get(r.definitionId, r.definitionVersion)?.properties.find((p) => p.id === propertyId);
    if (!prop || !prop.mutable || !isStorage(prop.type, value)) return r;
    const next = typeof value === 'number' ? clamp(value, prop.minimum ?? -Infinity, prop.maximum ?? Infinity) : value;
    return JSON.stringify(r.configuration[propertyId]) === JSON.stringify(next) ? r : { ...r, configuration: { ...r.configuration, [propertyId]: next } };
  });
}

export function removeRune(circle: MagicCircle, id: string): MagicCircle {
  if (!circle.runes.some((r) => r.id === id)) return circle;
  return {
    ...circle,
    groups: circle.groups.map((x) => ({ ...x, runeIds: x.runeIds.filter((m) => m !== id) })).filter((x) => x.runeIds.length > 1),
    runes: circle.runes.filter((r) => r.id !== id),
    connections: circle.connections.filter((c) => c.sourceNodeId !== id && c.targetNodeId !== id),
  };
}

/** Copies configuration and rotation, not connections. */
export function duplicateRune(circle: MagicCircle, id: string, offset: Point = { x: 40, y: 40 }): { circle: MagicCircle; runeId: string } | undefined {
  const source = circle.runes.find((r) => r.id === id);
  if (!source) return undefined;
  const copy: RuneInstance = {
    ...structuredClone(source),
    id: nextId('rune', circle.runes),
    position: { ...place({ x: source.position.x + offset.x, y: source.position.y + offset.y }), rotation: source.position.rotation },
  };
  return { circle: { ...circle, runes: [...circle.runes, copy] }, runeId: copy.id };
}

export function findPort(circle: MagicCircle, registry: RuneRegistry, ref: PortRef): PortDefinition | undefined {
  const rune = circle.runes.find((r) => r.id === ref.nodeId);
  if (!rune) return undefined;
  return registry.get(rune.definitionId, rune.definitionVersion)?.ports.find((p) => p.id === ref.portId);
}

/**
 * Why `source` cannot feed `target`, or undefined when it can. Element filtering
 * (acceptedElements) needs energy packets and is checked from Phase 3. Cycles are allowed (§11.7).
 */
export function connectionProblem(circle: MagicCircle, registry: RuneRegistry, source: PortRef, target: PortRef): string | undefined {
  const from = findPort(circle, registry, source);
  const to = findPort(circle, registry, target);
  if (!from || !to) return 'That port no longer exists.';
  if (from.direction !== 'output' || to.direction !== 'input') return 'Connect an output to an input.';
  if (source.nodeId === target.nodeId) return 'A rune cannot connect to itself.';
  if (from.type !== to.type) return `${from.type === 'energy' ? 'An' : 'A'} ${from.type} output cannot feed ${to.type === 'energy' ? 'an' : 'a'} ${to.type} input.`;
  if (from.semantic && to.semantic && from.semantic !== to.semantic) {
    const words = (s: string) => s.replace(/-/g, ' ');
    return `${words(from.semantic)} cannot feed ${words(to.semantic)} without a conversion.`.replace(/^./, (c) => c.toUpperCase());
  }
  const exists = circle.connections.some(
    (c) => c.sourceNodeId === source.nodeId && c.sourcePortId === source.portId && c.targetNodeId === target.nodeId && c.targetPortId === target.portId,
  );
  return exists ? 'Those ports are already connected.' : undefined;
}

export function connect(circle: MagicCircle, registry: RuneRegistry, source: PortRef, target: PortRef): ConnectResult {
  const reason = connectionProblem(circle, registry, source, target);
  if (reason) return { ok: false, reason };
  const connection: CircuitConnection = {
    id: nextId('link', circle.connections),
    sourceNodeId: source.nodeId,
    sourcePortId: source.portId,
    targetNodeId: target.nodeId,
    targetPortId: target.portId,
    type: findPort(circle, registry, source)!.type,
    enabled: true,
  };
  return { ok: true, circle: { ...circle, connections: [...circle.connections, connection] } };
}

export function disconnect(circle: MagicCircle, connectionId: string): MagicCircle {
  const connections = circle.connections.filter((c) => c.id !== connectionId);
  return connections.length === circle.connections.length ? circle : { ...circle, connections };
}

export type ShapeKind = Exclude<Shape['kind'], 'path'>;

export function addShape(circle: MagicCircle, kind: ShapeKind): { circle: MagicCircle; shapeId: string } {
  const id = nextId('shape', circle.geometry.shapes);
  const shape: Shape =
    kind === 'ring' ? { id, kind, radius: 140 }
    : kind === 'spokes' ? { id, kind, count: 8, inner: 100, outer: 200, rotation: 0 }
    : { id, kind, sides: 6, radius: 200, rotation: 0 };
  return { circle: { ...circle, geometry: { shapes: [...circle.geometry.shapes, shape] } }, shapeId: id };
}

const LIMITS: Record<string, [number, number]> = {
  radius: [10, BOUNDS], inner: [0, BOUNDS], outer: [0, BOUNDS], count: [1, 72], sides: [3, 24], rotation: [0, 360],
};

/** Updates one numeric field of a shape, clamped to sane limits. */
export function setShapeValue(circle: MagicCircle, shapeId: string, field: string, value: number): MagicCircle {
  const limit = LIMITS[field];
  if (!limit || !Number.isFinite(value)) return circle;
  let changed = false;
  const shapes = circle.geometry.shapes.map((s) => {
    if (s.id !== shapeId || s.kind === 'path' || !(field in s)) return s;
    const next = clamp(field === 'count' || field === 'sides' ? Math.round(value) : value, ...limit);
    if ((s as unknown as Record<string, number>)[field] === next) return s;
    changed = true;
    return { ...s, [field]: next } as Shape;
  });
  return changed ? { ...circle, geometry: { shapes } } : circle;
}

export function removeShape(circle: MagicCircle, shapeId: string): MagicCircle {
  const shapes = circle.geometry.shapes.filter((s) => s.id !== shapeId);
  return shapes.length === circle.geometry.shapes.length ? circle : { ...circle, geometry: { shapes } };
}

export function addPath(circle: MagicCircle, points: Point[], closed = false): { circle: MagicCircle; shapeId: string } {
  const id = nextId('shape', circle.geometry.shapes);
  const shape: Shape = { id, kind: 'path', points: points.map(place), closed: closed && points.length > 2 };
  return { circle: { ...circle, geometry: { shapes: [...circle.geometry.shapes, shape] } }, shapeId: id };
}

function updateShape(circle: MagicCircle, id: string, change: (s: Shape) => Shape): MagicCircle {
  let changed = false;
  const shapes = circle.geometry.shapes.map((s) => {
    if (s.id !== id) return s;
    const next = change(s);
    changed ||= next !== s;
    return next;
  });
  return changed ? { ...circle, geometry: { shapes } } : circle;
}

/** Limits a shared offset so every point stays in bounds and the layout keeps its form. */
function fit(points: readonly Point[], d: Point): Point {
  const axis = (values: number[], delta: number) => clamp(delta, -BOUNDS - Math.min(...values), BOUNDS - Math.max(...values));
  return { x: axis(points.map((p) => p.x), d.x), y: axis(points.map((p) => p.y), d.y) };
}

const centroid = (points: readonly Point[]): Point => ({
  x: points.reduce((sum, p) => sum + p.x, 0) / points.length,
  y: points.reduce((sum, p) => sum + p.y, 0) / points.length,
});

function turn(p: Point, about: Point, degrees: number): Point {
  const a = (degrees * Math.PI) / 180;
  const x = p.x - about.x, y = p.y - about.y;
  return place({ x: about.x + x * Math.cos(a) - y * Math.sin(a), y: about.y + x * Math.sin(a) + y * Math.cos(a) });
}

export function setPathPoint(circle: MagicCircle, id: string, index: number, to: Point): MagicCircle {
  return updateShape(circle, id, (s) => {
    if (s.kind !== 'path' || !s.points[index]) return s;
    const p = place(to), old = s.points[index];
    return p.x === old.x && p.y === old.y ? s : { ...s, points: s.points.map((q, i) => (i === index ? p : q)) };
  });
}

export function movePath(circle: MagicCircle, id: string, delta: Point): MagicCircle {
  return updateShape(circle, id, (s) => {
    if (s.kind !== 'path') return s;
    const d = fit(s.points, delta);
    return d.x || d.y ? { ...s, points: s.points.map((p) => place({ x: p.x + d.x, y: p.y + d.y })) } : s;
  });
}

export function rotatePath(circle: MagicCircle, id: string, degrees: number): MagicCircle {
  return updateShape(circle, id, (s) => {
    if (s.kind !== 'path') return s;
    const c = centroid(s.points);
    return { ...s, points: s.points.map((p) => turn(p, c, degrees)) };
  });
}

export function setShapeHidden(circle: MagicCircle, id: string, hidden: boolean): MagicCircle {
  return updateShape(circle, id, (s) => (!!s.hidden === hidden ? s : { ...s, hidden }));
}

/** Moves a shape one layer forward (+1) or back (-1). Later shapes draw on top. */
export function reorderShape(circle: MagicCircle, id: string, step: 1 | -1): MagicCircle {
  const shapes = [...circle.geometry.shapes];
  const from = shapes.findIndex((s) => s.id === id), to = from + step;
  if (from < 0 || to < 0 || to >= shapes.length) return circle;
  [shapes[from], shapes[to]] = [shapes[to]!, shapes[from]!];
  return { ...circle, geometry: { shapes } };
}

const picked = (circle: MagicCircle, ids: readonly string[]) => circle.runes.filter((r) => ids.includes(r.id));

function placeRunes(circle: MagicCircle, to: Map<string, Point>): MagicCircle {
  return [...to].reduce((c, [id, p]) => moveRune(c, id, p), circle);
}

export function moveRunes(circle: MagicCircle, ids: readonly string[], delta: Point): MagicCircle {
  const runes = picked(circle, ids);
  if (!runes.length) return circle;
  const d = fit(runes.map((r) => r.position), delta);
  return placeRunes(circle, new Map(runes.map((r) => [r.id, { x: r.position.x + d.x, y: r.position.y + d.y }])));
}

/** Turns runes about their shared centre. */
export function rotateRunes(circle: MagicCircle, ids: readonly string[], degrees: number): MagicCircle {
  const runes = picked(circle, ids);
  if (!runes.length) return circle;
  const c = centroid(runes.map((r) => r.position));
  return runes.reduce((out, r) => rotateRune(moveRune(out, r.id, turn(r.position, c, degrees)), r.id, r.position.rotation + degrees), circle);
}

export function removeRunes(circle: MagicCircle, ids: readonly string[]): MagicCircle {
  return ids.reduce(removeRune, circle);
}

/** Copies runes together with the connections and groups that lie wholly inside the selection. */
export function duplicateRunes(circle: MagicCircle, ids: readonly string[], offset: Point = { x: 40, y: 40 }): { circle: MagicCircle; runeIds: string[] } {
  const sources = picked(circle, ids);
  if (!sources.length) return { circle, runeIds: [] };
  const d = fit(sources.map((r) => r.position), offset);
  const map = new Map<string, string>();
  let out = circle;
  for (const source of sources) {
    const copy = duplicateRune(out, source.id, d)!;
    out = copy.circle;
    map.set(source.id, copy.runeId);
  }
  for (const link of circle.connections) {
    const sourceNodeId = map.get(link.sourceNodeId), targetNodeId = map.get(link.targetNodeId);
    if (sourceNodeId && targetNodeId) {
      out = { ...out, connections: [...out.connections, { ...structuredClone(link), id: nextId('link', out.connections), sourceNodeId, targetNodeId }] };
    }
  }
  for (const group of circle.groups) {
    if (group.runeIds.every((id) => map.has(id))) out = groupRunes(out, group.runeIds.map((id) => map.get(id)!));
  }
  return { circle: out, runeIds: [...map.values()] };
}

/** The given runes plus everything grouped with any of them. */
export function withGroups(circle: MagicCircle, ids: readonly string[]): string[] {
  const all = new Set(ids);
  for (const g of circle.groups) if (g.runeIds.some((id) => all.has(id))) g.runeIds.forEach((id) => all.add(id));
  return circle.runes.filter((r) => all.has(r.id)).map((r) => r.id);
}

export function ungroupRunes(circle: MagicCircle, ids: readonly string[]): MagicCircle {
  const groups = circle.groups.filter((g) => !g.runeIds.some((id) => ids.includes(id)));
  return groups.length === circle.groups.length ? circle : { ...circle, groups };
}

export function groupRunes(circle: MagicCircle, ids: readonly string[]): MagicCircle {
  const members = withGroups(circle, ids);
  if (members.length < 2) return circle;
  if (circle.groups.some((g) => g.runeIds.length === members.length && members.every((id) => g.runeIds.includes(id)))) return circle;
  const id = nextId('group', circle.groups);
  return { ...circle, groups: [...ungroupRunes(circle, members).groups, { id, runeIds: members }] };
}

/** Spaces runes evenly around the circle's centre, at their average distance from it. */
export function distributeAround(circle: MagicCircle, ids: readonly string[]): MagicCircle {
  const runes = picked(circle, ids);
  if (runes.length < 2) return circle;
  const radius = runes.reduce((sum, r) => sum + Math.hypot(r.position.x, r.position.y), 0) / runes.length;
  const sorted = [...runes].sort((a, b) => angleOf(a.position) - angleOf(b.position));
  const start = angleOf(sorted[0]!.position);
  return placeRunes(circle, new Map(sorted.map((r, i) => [r.id, polar(radius, start + (360 * i) / sorted.length)])));
}

/** Equal spacing between the two outermost runes, along the wider axis. */
export function distributeInLine(circle: MagicCircle, ids: readonly string[]): MagicCircle {
  const runes = picked(circle, ids);
  if (runes.length < 3) return circle;
  const span = (k: 'x' | 'y') => Math.max(...runes.map((r) => r.position[k])) - Math.min(...runes.map((r) => r.position[k]));
  const axis = span('x') >= span('y') ? 'x' : 'y';
  const sorted = [...runes].sort((a, b) => a.position[axis] - b.position[axis]);
  const first = sorted[0]!.position[axis], gap = (sorted.at(-1)!.position[axis] - first) / (sorted.length - 1);
  return placeRunes(circle, new Map(sorted.map((r, i) => [r.id, { x: r.position.x, y: r.position.y, [axis]: first + gap * i }])));
}

export const ringRadii = (circle: MagicCircle): number[] =>
  circle.geometry.shapes.flatMap((s) => (s.kind === 'ring' ? [s.radius] : []));
