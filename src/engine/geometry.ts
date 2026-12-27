export interface Point { x: number; y: number }
export interface SnapSettings { rings: boolean; radial: boolean; grid: boolean; divisions: number; gridSize: number }

export const DEFAULT_SNAP: SnapSettings = { rings: true, radial: true, grid: false, divisions: 12, gridSize: 20 };
/** Half-width of the drawable area in circle units. */
export const BOUNDS = 500;

/** Rounded to 1e-6 so saved coordinates are stable and free of -0. */
export const round = (v: number): number => Math.round(v * 1e6) / 1e6 || 0;

export const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v));

/** Brief §4.1: theta_i = 2πi/n. Angle 0 is rotated to the top, then by `rotation` degrees. */
export function radialPoints(count: number, radius: number, rotation = 0, centre: Point = { x: 0, y: 0 }): Point[] {
  return Array.from({ length: count }, (_, i) => polar(radius, (360 * i) / count + rotation, centre));
}

/** Degrees clockwise from the top. */
export function polar(radius: number, degrees: number, centre: Point = { x: 0, y: 0 }): Point {
  const a = ((degrees - 90) * Math.PI) / 180;
  return { x: round(centre.x + radius * Math.cos(a)), y: round(centre.y + radius * Math.sin(a)) };
}

export function angleOf(p: Point): number {
  return round(((Math.atan2(p.y, p.x) * 180) / Math.PI + 90 + 360) % 360);
}

const nearest = (v: number, candidates: readonly number[]): number | undefined =>
  candidates.reduce<number | undefined>((best, c) => (best === undefined || Math.abs(c - v) < Math.abs(best - v) ? c : best), undefined);

/**
 * Ring snapping moves a point onto the nearest ring within `tolerance`; radial snapping rounds its
 * angle to the nearest division. Grid snapping applies only when neither polar snap is on.
 */
export function snap(p: Point, ringRadii: readonly number[], s: SnapSettings, tolerance = 30): Point {
  let out = p;
  if (s.rings || s.radial) {
    let r = Math.hypot(p.x, p.y);
    let a = angleOf(p);
    if (s.rings) {
      const ring = nearest(r, ringRadii);
      if (ring !== undefined && Math.abs(ring - r) <= tolerance) r = ring;
    }
    if (s.radial && s.divisions > 0) {
      const step = 360 / s.divisions;
      a = Math.round(a / step) * step;
    }
    out = polar(r, a);
  } else if (s.grid && s.gridSize > 0) {
    out = { x: Math.round(p.x / s.gridSize) * s.gridSize, y: Math.round(p.y / s.gridSize) * s.gridSize };
  }
  return { x: round(clamp(out.x, -BOUNDS, BOUNDS)), y: round(clamp(out.y, -BOUNDS, BOUNDS)) };
}
