import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { polar, radialPoints, snap, type Point } from '../engine/geometry';
import * as graph from '../engine/graph';
import type { RuneInstance, Shape } from '../model/types';
import { registry, selectedRunes, useStore } from '../state/store';
import { useSim } from '../state/sim';
import { portOffset, portPosition, RUNE_RADIUS } from './layout';

export interface View { x: number; y: number; zoom: number }
export const HOME_VIEW: View = { x: 0, y: 0, zoom: 1 };
export const zoomBy = (v: View, factor: number): View => ({ ...v, zoom: Math.min(4, Math.max(0.4, v.zoom * factor)) });
const HALF = 340;
export const DRAG_TYPE = 'application/x-enmajutsu-rune';

const activate = (action: () => void) => (e: ReactKeyboardEvent) => {
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); action(); }
};

const pathData = (points: Point[], closed: boolean) => `M${points.map((p) => `${p.x} ${p.y}`).join('L')}${closed ? 'Z' : ''}`;

function ShapeView({ shape }: { shape: Shape }) {
  if (shape.kind === 'path') return <path d={pathData(shape.points, shape.closed)} />;
  if (shape.kind === 'ring') return <circle r={shape.radius} />;
  if (shape.kind === 'polygon') {
    return <polygon points={radialPoints(shape.sides, shape.radius, shape.rotation).map((p) => `${p.x},${p.y}`).join(' ')} />;
  }
  const d = Array.from({ length: shape.count }, (_, i) => {
    const angle = (360 * i) / shape.count + shape.rotation;
    const a = polar(shape.inner, angle), b = polar(shape.outer, angle);
    return `M${a.x} ${a.y}L${b.x} ${b.y}`;
  }).join('');
  return <path d={d} />;
}

type Drag =
  | { kind: 'runes'; ids: string[]; start: Point; anchor: Point; delta: Point | null }
  | { kind: 'path'; id: string; start: Point; delta: Point | null }
  | { kind: 'marquee'; start: Point; end: Point }
  | { kind: 'pan'; start: Point; view: View };

export function CircleEditor({ view, setView }: { view: View; setView: (update: (v: View) => View) => void }) {
  const { circle, selection, pending, snap: snapping, show, tool } = useStore();
  const { select, edit, choosePort, cancelConnect, addRune, pickRune, selectRunes, setTool } = useStore.getState();
  const sim = useSim((s) => s.state);
  // Links with something in transit, and runes holding or producing energy, read from the snapshot.
  const flowing = new Set(sim.inFlight.map((m) => m.item.link));
  const svg = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [points, setPoints] = useState<Point[]>([]);
  const radii = graph.ringRadii(circle);
  const chosen = selectedRunes(selection);

  const toWorld = (clientX: number, clientY: number): Point => {
    const matrix = svg.current!.getScreenCTM()!.inverse();
    const p = new DOMPoint(clientX, clientY).matrixTransform(matrix);
    return { x: p.x, y: p.y };
  };
  const snapped = (e: { clientX: number; clientY: number }) => snap(toWorld(e.clientX, e.clientY), radii, snapping);

  // React registers wheel listeners as passive, so zoom needs a native one.
  useEffect(() => {
    const node = svg.current!;
    const wheel = (e: WheelEvent) => { e.preventDefault(); setView((v) => zoomBy(v, e.deltaY < 0 ? 1.1 : 1 / 1.1)); };
    node.addEventListener('wheel', wheel, { passive: false });
    return () => node.removeEventListener('wheel', wheel);
  }, [setView]);

  const finish = (list: Point[], closed = false) => {
    setPoints([]);
    setTool('select');
    if (list.length < 2) return;
    let id = '';
    edit((c) => { const added = graph.addPath(c, list, closed); id = added.shapeId; return added.circle; });
    select({ kind: 'shape', id });
  };

  useEffect(() => { if (tool === 'select') setPoints([]); }, [tool]);
  useEffect(() => {
    if (tool === 'select') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && !(e.target as Element).closest('input, select, button')) finish(points);
      if (e.key === 'Escape') { setPoints([]); setTool('select'); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // The layout being dragged, shown before it is committed as one undo step.
  const preview =
    drag?.kind === 'runes' && drag.delta ? graph.moveRunes(circle, drag.ids, drag.delta)
    : drag?.kind === 'path' && drag.delta ? graph.movePath(circle, drag.id, drag.delta)
    : circle;
  const runes = preview.runes;

  const onRuneDown = (e: ReactPointerEvent, rune: RuneInstance) => {
    if (e.button !== 0 || tool !== 'select') return;
    e.stopPropagation();
    if (e.shiftKey) { e.preventDefault(); pickRune(rune.id, true); return; }
    svg.current!.setPointerCapture(e.pointerId);
    if (!chosen.includes(rune.id)) pickRune(rune.id);
    const ids = selectedRunes(useStore.getState().selection);
    setDrag({ kind: 'runes', ids, start: toWorld(e.clientX, e.clientY), anchor: rune.position, delta: null });
  };

  const onMove = (e: ReactPointerEvent) => {
    if (!drag) return;
    const p = toWorld(e.clientX, e.clientY);
    if (drag.kind === 'runes') {
      // The grabbed rune snaps; the others keep their offsets from it.
      const to = snap({ x: drag.anchor.x + p.x - drag.start.x, y: drag.anchor.y + p.y - drag.start.y }, radii, snapping);
      setDrag({ ...drag, delta: { x: to.x - drag.anchor.x, y: to.y - drag.anchor.y } });
    } else if (drag.kind === 'path') {
      setDrag({ ...drag, delta: { x: p.x - drag.start.x, y: p.y - drag.start.y } });
    } else if (drag.kind === 'marquee') {
      setDrag({ ...drag, end: p });
    } else {
      const scale = svg.current!.getScreenCTM()!.a;
      setView(() => ({ ...drag.view, x: drag.view.x - (e.clientX - drag.start.x) / scale, y: drag.view.y - (e.clientY - drag.start.y) / scale }));
    }
  };

  const onUp = () => {
    if (drag?.kind === 'runes' && drag.delta) {
      const { ids, delta } = drag;
      edit((c) => graph.moveRunes(c, ids, delta));
    } else if (drag?.kind === 'path' && drag.delta) {
      const { id, delta } = drag;
      edit((c) => graph.movePath(c, id, delta));
    } else if (drag?.kind === 'marquee') {
      const { start, end } = drag;
      const inside = (v: number, a: number, b: number) => v >= Math.min(a, b) && v <= Math.max(a, b);
      selectRunes(circle.runes.filter((r) => inside(r.position.x, start.x, end.x) && inside(r.position.y, start.y, end.y)).map((r) => r.id));
    }
    setDrag(null);
  };

  /** Arrows move by one unit, or one grid step with Shift. Snapping is not applied. */
  const onRuneKey = (e: ReactKeyboardEvent, rune: RuneInstance) => {
    const delta: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const d = delta[e.key];
    if (d) {
      e.preventDefault();
      const step = e.shiftKey ? snapping.gridSize : 1;
      const ids = chosen.includes(rune.id) ? chosen : [rune.id];
      edit((c) => graph.moveRunes(c, ids, { x: d[0] * step, y: d[1] * step }));
    }
    activate(() => pickRune(rune.id, e.shiftKey))(e);
  };

  const size = (HALF * 2) / view.zoom;

  return (
    <svg
      ref={svg}
      className="canvas"
      viewBox={`${view.x - size / 2} ${view.y - size / 2} ${size} ${size}`}
      role="group"
      aria-label="Magic circle editor"
      // Commit a half-typed inspector field before a canvas click can change the selection and remove it.
      onPointerDownCapture={() => { if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur(); }}
      data-tool={tool}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        if (tool !== 'select') {
          const p = snapped(e);
          const first = points[0];
          if (tool === 'path' && first && points.length > 2 && Math.hypot(p.x - first.x, p.y - first.y) < 12) return finish(points, true);
          const last = points.at(-1);
          if (last && last.x === p.x && last.y === p.y) return;
          const next = [...points, p];
          if (tool === 'line' && next.length === 2) return finish(next);
          return setPoints(next);
        }
        svg.current!.setPointerCapture(e.pointerId);
        if (e.shiftKey) {
          const p = toWorld(e.clientX, e.clientY);
          return setDrag({ kind: 'marquee', start: p, end: p });
        }
        select(null);
        cancelConnect();
        setDrag({ kind: 'pan', start: { x: e.clientX, y: e.clientY }, view });
      }}
      onDoubleClick={() => { if (tool === 'path') finish(points); }}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={() => setDrag(null)}
      onDragOver={(e) => { if (e.dataTransfer.types.includes(DRAG_TYPE)) e.preventDefault(); }}
      onDrop={(e) => {
        const id = e.dataTransfer.getData(DRAG_TYPE);
        if (!id) return;
        e.preventDefault();
        addRune(id, snap(toWorld(e.clientX, e.clientY), radii, snapping));
      }}
    >
      {show.geometry && (
        <g className="geometry" data-testid="geometry">
          {preview.geometry.shapes.filter((shape) => !shape.hidden).map((shape) => (
            <g
              key={shape.id}
              className="shape"
              aria-current={(selection?.kind === 'shape' && selection.id === shape.id) || undefined}
              onPointerDown={(e) => {
                if (tool !== 'select' || e.button !== 0) return;
                e.stopPropagation();
                select({ kind: 'shape', id: shape.id });
                if (shape.kind !== 'path') return;
                svg.current!.setPointerCapture(e.pointerId);
                setDrag({ kind: 'path', id: shape.id, start: toWorld(e.clientX, e.clientY), delta: null });
              }}
            >
              <g className="hit"><ShapeView shape={shape} /></g>
              <g className="stroke"><ShapeView shape={shape} /></g>
            </g>
          ))}
        </g>
      )}

      {show.circuit && (
        <g>
          {circle.connections.map((link) => {
            const from = runes.find((r) => r.id === link.sourceNodeId)!;
            const to = runes.find((r) => r.id === link.targetNodeId)!;
            const fromDef = registry.get(from.definitionId, from.definitionVersion)!;
            const toDef = registry.get(to.definitionId, to.definitionVersion)!;
            const a = portPosition(from, fromDef, link.sourcePortId);
            const b = portPosition(to, toDef, link.targetPortId);
            // Bend slightly towards the centre so links read apart from the geometry.
            const c = { x: ((a.x + b.x) / 2) * 0.75, y: ((a.y + b.y) / 2) * 0.75 };
            const d = `M${a.x} ${a.y}Q${c.x} ${c.y} ${b.x} ${b.y}`;
            const mid = { x: a.x / 4 + c.x / 2 + b.x / 4, y: a.y / 4 + c.y / 2 + b.y / 4 };
            const angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
            const choose = () => select({ kind: 'link', id: link.id });
            return (
              <g
                key={link.id}
                data-flow={flowing.has(link.id) || undefined}
                style={{ ['--flow' as string]: -(sim.tick % 24) }}
                className={`link ${link.type}`}
                role="button"
                tabIndex={0}
                aria-label={`${link.type} link from ${fromDef.name} to ${toDef.name}`}
                aria-pressed={selection?.kind === 'link' && selection.id === link.id}
                onPointerDown={(e) => { if (tool !== 'select') return; e.stopPropagation(); choose(); }}
                onKeyDown={activate(choose)}
              >
                <path className="hit" d={d} />
                <path className="stroke" d={d} />
                <path className="arrow" d="M-5 -5L4 0L-5 5" transform={`translate(${mid.x} ${mid.y}) rotate(${angle})`} />
              </g>
            );
          })}

          {runes.map((rune) => {
            const def = registry.get(rune.definitionId, rune.definitionVersion)!;
            return (
              <g key={rune.id} transform={`translate(${rune.position.x} ${rune.position.y})`} style={{ ['--c' as string]: def.colour }}>
                <g
                  className="rune"
                  role="button"
                  tabIndex={0}
                  aria-label={`${def.name} ${rune.id}`}
                  aria-pressed={chosen.includes(rune.id)}
                  data-active={(sim.nodes[rune.id]?.held.quantity ?? 0) > 0 || circle.connections.some((l) => l.sourceNodeId === rune.id && flowing.has(l.id)) || undefined}
                  data-disabled={!rune.enabled || undefined}
                  onPointerDown={(e) => onRuneDown(e, rune)}
                  onKeyDown={(e) => onRuneKey(e, rune)}
                  onFocus={() => { if (!chosen.includes(rune.id)) pickRune(rune.id); }}
                >
                  <circle className="body" r={RUNE_RADIUS} />
                  <path className="glyph" d={def.glyph} transform={`rotate(${rune.position.rotation}) scale(1.7) translate(-8 -8)`} />
                  <text y={RUNE_RADIUS + 16}>{def.name}</text>
                  {(sim.nodes[rune.id]?.held.quantity ?? 0) >= 100 && <text className="held" y={-RUNE_RADIUS - 8}>{(sim.nodes[rune.id]!.held.quantity / 1000).toFixed(1)}</text>}
                </g>
                {def.ports.map((port) => {
                  const o = portOffset(def, port, rune.position.rotation);
                  const ref = { nodeId: rune.id, portId: port.id };
                  const isPending = pending?.nodeId === rune.id && pending.portId === port.id;
                  const valid = pending && !graph.connectionProblem(circle, registry, pending, ref);
                  return (
                    <g
                      key={port.id}
                      className={`port ${port.type} ${port.direction}`}
                      transform={`translate(${o.x} ${o.y})`}
                      role="button"
                      tabIndex={0}
                      aria-label={`${def.name} ${rune.id}: ${port.name}, ${port.type} ${port.direction}`}
                      aria-pressed={isPending}
                      data-target={valid || undefined}
                      onPointerDown={(e) => { if (tool !== 'select') return; e.stopPropagation(); if (e.button === 0) choosePort(ref); }}
                      onKeyDown={activate(() => choosePort(ref))}
                    >
                      <title>{`${port.name} (${port.type} ${port.direction})`}</title>
                      <circle className="hit" r={11} />
                      {port.type === 'signal'
                        ? <rect x={-5} y={-5} width={10} height={10} transform="rotate(45)" />
                        : port.type === 'structural'
                          ? <rect x={-6} y={-6} width={12} height={12} />
                          : <circle r={6} />}
                    </g>
                  );
                })}
              </g>
            );
          })}
        </g>
      )}

      {points.length > 0 && (
        <g className="draft" data-testid="draft">
          <path d={pathData(points, false)} />
          {points.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={4} />)}
        </g>
      )}
      {drag?.kind === 'marquee' && (
        <rect className="marquee" x={Math.min(drag.start.x, drag.end.x)} y={Math.min(drag.start.y, drag.end.y)}
          width={Math.abs(drag.end.x - drag.start.x)} height={Math.abs(drag.end.y - drag.start.y)} />
      )}
    </svg>
  );
}
