import type { PortDefinition, RuneDefinition, RuneInstance } from '../engine/types';
import { radialPoints, type Point } from '../engine/geometry';
import type { MagicCircle } from '../engine/types';
import { ringRadii } from '../engine/graph';

/** Screen layout only: where ports are drawn. Has no bearing on behaviour. */
export const RUNE_RADIUS = 24;
const PORT_DISTANCE = 34;

/** Inputs fan out on the left, outputs on the right, turning with the rune. */
export function portOffset(def: RuneDefinition, port: PortDefinition, rotation: number): Point {
  const peers = def.ports.filter((p) => p.direction === port.direction);
  const spread = (peers.indexOf(port) - (peers.length - 1) / 2) * 40;
  const degrees = (port.direction === 'input' ? 180 + -spread : spread) + rotation;
  const a = (degrees * Math.PI) / 180;
  return { x: PORT_DISTANCE * Math.cos(a), y: PORT_DISTANCE * Math.sin(a) };
}

export function portPosition(rune: RuneInstance, def: RuneDefinition, portId: string): Point {
  const port = def.ports.find((p) => p.id === portId);
  const o = port ? portOffset(def, port, rune.position.rotation) : { x: 0, y: 0 };
  return { x: rune.position.x + o.x, y: rune.position.y + o.y };
}

/** First unoccupied slot on a working ring, for adding a rune without a pointer. */
export function freeSlot(circle: MagicCircle): Point {
  const radii = ringRadii(circle).sort((a, b) => a - b);
  const preferred = radii.length > 1 ? radii[radii.length - 2]! : radii[0] ?? 180;
  for (const radius of [preferred, preferred * 0.55, preferred * 1.4]) {
    const slot = radialPoints(8, radius).find((p) => circle.runes.every((r) => Math.hypot(r.position.x - p.x, r.position.y - p.y) > 70));
    if (slot) return slot;
  }
  return { x: 0, y: 0 };
}
