import type { MagicCircle, Shape } from '../model/types';

type ShapeSpec = Shape extends infer S ? (S extends Shape ? Omit<S, 'id'> : never) : never;
export interface CircleTemplate { id: string; name: string; description: string; shapes: ShapeSpec[] }

const ring = (radius: number): ShapeSpec => ({ kind: 'ring', radius });
const spokes = (count: number, inner: number, outer: number, rotation = 0): ShapeSpec => ({ kind: 'spokes', count, inner, outer, rotation });
const polygon = (sides: number, radius: number, rotation = 0): ShapeSpec => ({ kind: 'polygon', sides, radius, rotation });

/** Geometry only (brief §4.2). Templates add no runes and no connections. */
export const TEMPLATES: readonly CircleTemplate[] = [
  { id: 'basic', name: 'Basic circle', description: 'One working ring inside a border.', shapes: [ring(240), ring(180)] },
  { id: 'elemental', name: 'Elemental circle', description: 'Five-fold star for the five elements.', shapes: [ring(260), ring(180), polygon(5, 180), spokes(5, 0, 180)] },
  { id: 'containment', name: 'Containment circle', description: 'Doubled border and a square seal.', shapes: [ring(280), ring(264), ring(180), polygon(4, 264), polygon(4, 264, 45)] },
  { id: 'circulation', name: 'Energy circulation circle', description: 'Two loops joined by eight channels.', shapes: [ring(240), ring(120), spokes(8, 120, 240)] },
  { id: 'multi-ring', name: 'Complex multi-ring circle', description: 'Four rings with twelve divisions.', shapes: [ring(320), ring(250), ring(180), ring(100), spokes(12, 250, 320), polygon(6, 180)] },
];

export function createCircle(templateId: string, name = 'Untitled circle'): MagicCircle {
  const template = TEMPLATES.find((t) => t.id === templateId);
  if (!template) throw new Error(`Unknown template ${templateId}`);
  return {
    id: 'circle-1',
    name,
    version: 1,
    geometry: { shapes: template.shapes.map((s, i) => ({ ...s, id: `shape-${i + 1}` }) as Shape) },
    runes: [],
    connections: [],
    groups: [],
    settings: { simulationSpeed: 1, containmentEnabled: false },
  };
}
