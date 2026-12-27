/**
 * Pure editing operations on a circle. Each returns a new circle, or the same object when nothing
 * changes. Causal records (brief §15.4) describe simulation state changes and start in Phase 3.
 */
import { BOUNDS, clamp, round, type Point } from './geometry';
import { nextId } from './ids';
import type { RuneRegistry } from './registry';
import type { CircuitConnection, MagicCircle, PortDefinition, RuneInstance, Shape } from './types';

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

/** Rejects unknown properties and wrong types; clamps numbers to the declared range. */
export function configureRune(circle: MagicCircle, registry: RuneRegistry, id: string, propertyId: string, value: number | boolean): MagicCircle {
  return updateRune(circle, id, (r) => {
    const prop = registry.get(r.definitionId, r.definitionVersion)?.properties.find((p) => p.id === propertyId);
    if (!prop || !prop.mutable || typeof value !== prop.type) return r;
    let next = value;
    if (typeof next === 'number') {
      if (!Number.isFinite(next)) return r;
      next = clamp(next, prop.minimum ?? -Infinity, prop.maximum ?? Infinity);
    }
    return r.configuration[propertyId] === next ? r : { ...r, configuration: { ...r.configuration, [propertyId]: next } };
  });
}

export function removeRune(circle: MagicCircle, id: string): MagicCircle {
  if (!circle.runes.some((r) => r.id === id)) return circle;
  return {
    ...circle,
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
  if (from.type !== to.type) return `A ${from.type} output cannot feed a ${to.type} input.`;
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

export type ShapeKind = Shape['kind'];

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
    if (s.id !== shapeId || !(field in s)) return s;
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

export const ringRadii = (circle: MagicCircle): number[] =>
  circle.geometry.shapes.flatMap((s) => (s.kind === 'ring' ? [s.radius] : []));
