import * as graph from '../engine/graph';
import type { MagicCircle, Shape } from '../engine/types';
import { registry, useStore } from '../state/store';
import { Icon } from './icons';

/** Commits on Enter or blur, so typing does not create an undo step per key. Escape restores. */
function NumberField({ label, value, min, max, unit, onCommit }: { label: string; value: number; min?: number; max?: number; unit?: string; onCommit: (v: number) => void }) {
  return (
    <label className="field">
      <span>{label}{unit ? ` (${unit})` : ''}</span>
      <input
        key={value}
        type="number"
        step="any"
        min={min}
        max={max}
        defaultValue={value}
        onBlur={(e) => {
          const next = e.currentTarget.value.trim() === '' ? NaN : Number(e.currentTarget.value);
          if (Number.isFinite(next) && next !== value) onCommit(next);
          // Put the stored (possibly clamped) value back if it did not change.
          e.currentTarget.value = String(value);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') e.currentTarget.value = String(value);
          if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur();
        }}
      />
    </label>
  );
}

const SHAPE_NAMES = { ring: 'Ring', spokes: 'Spokes', polygon: 'Polygon' } as const;
const summary = (s: Shape) => (s.kind === 'ring' ? `radius ${s.radius}` : s.kind === 'spokes' ? `${s.count} divisions` : `${s.sides} sides`);

function RunePanel({ circle, id }: { circle: MagicCircle; id: string }) {
  const { edit, duplicateSelected, deleteSelected, select } = useStore.getState();
  const rune = circle.runes.find((r) => r.id === id)!;
  const def = registry.get(rune.definitionId, rune.definitionVersion)!;
  const links = circle.connections.filter((c) => c.sourceNodeId === id || c.targetNodeId === id);
  return (
    <>
      <h2 className="name">{def.name}</h2>
      <p className="hint">{def.description} {rune.id}, definition v{rune.definitionVersion}.</p>
      {def.properties.map((p) => (
        <NumberField key={`${id}-${p.id}`} label={p.name} unit={p.unit} min={p.minimum} max={p.maximum}
          value={rune.configuration[p.id] as number}
          onCommit={(v) => edit((c) => graph.configureRune(c, registry, id, p.id, v))} />
      ))}
      <NumberField key={`${id}-x`} label="X" value={rune.position.x} onCommit={(x) => edit((c) => graph.moveRune(c, id, { x, y: rune.position.y }))} />
      <NumberField key={`${id}-y`} label="Y" value={rune.position.y} onCommit={(y) => edit((c) => graph.moveRune(c, id, { x: rune.position.x, y }))} />
      <NumberField key={`${id}-r`} label="Rotation" unit="°" value={rune.position.rotation} onCommit={(v) => edit((c) => graph.rotateRune(c, id, v))} />
      <label className="check">
        <input type="checkbox" checked={rune.enabled} onChange={(e) => edit((c) => graph.setRuneEnabled(c, id, e.target.checked))} />
        Enabled
      </label>
      <div className="row">
        <button className="btn" onClick={duplicateSelected}>Duplicate</button>
        <button className="btn danger" onClick={deleteSelected}>Delete</button>
      </div>
      {links.length > 0 && <h2 className="label">Connections</h2>}
      {links.map((l) => {
        const other = circle.runes.find((r) => r.id === (l.sourceNodeId === id ? l.targetNodeId : l.sourceNodeId))!;
        return (
          <button key={l.id} className="list-item" onClick={() => select({ kind: 'link', id: l.id })}>
            <span>{l.type} {l.sourceNodeId === id ? 'to' : 'from'} </span>{registry.get(other.definitionId, other.definitionVersion)!.name}
          </button>
        );
      })}
    </>
  );
}

function ShapePanel({ shape }: { shape: Shape }) {
  const { edit, deleteSelected } = useStore.getState();
  const fields = Object.entries(shape).filter((e): e is [string, number] => typeof e[1] === 'number');
  return (
    <>
      <h2 className="name">{SHAPE_NAMES[shape.kind]}</h2>
      <p className="hint">Decoration only. It never carries energy or signals.</p>
      {fields.map(([field, value]) => (
        <NumberField key={`${shape.id}-${field}`} label={field[0]!.toUpperCase() + field.slice(1)} value={value}
          onCommit={(v) => edit((c) => graph.setShapeValue(c, shape.id, field, v))} />
      ))}
      <div className="row"><button className="btn danger" onClick={deleteSelected}>Delete</button></div>
    </>
  );
}

function CirclePanel({ circle }: { circle: MagicCircle }) {
  const { edit, select, toggleLayer } = useStore.getState();
  const show = useStore((s) => s.show);
  return (
    <>
      <h2 className="label">Layers</h2>
      <label className="check"><input type="checkbox" checked={show.geometry} onChange={() => toggleLayer('geometry')} />Geometry</label>
      <label className="check"><input type="checkbox" checked={show.circuit} onChange={() => toggleLayer('circuit')} />Circuit</label>
      <h2 className="label">Geometry</h2>
      {circle.geometry.shapes.map((s) => (
        <button key={s.id} className="list-item" onClick={() => select({ kind: 'shape', id: s.id })}>
          {SHAPE_NAMES[s.kind]} <span>{summary(s)}</span>
        </button>
      ))}
      {(['ring', 'spokes', 'polygon'] as const).map((kind) => (
        <button key={kind} className="add-slot" onClick={() => {
          let id = '';
          edit((c) => { const added = graph.addShape(c, kind); id = added.shapeId; return added.circle; });
          select({ kind: 'shape', id });
        }}>+ {SHAPE_NAMES[kind]}</button>
      ))}
    </>
  );
}

export function Inspector() {
  const { circle, selection } = useStore();
  const { select, deleteSelected } = useStore.getState();
  let body = <CirclePanel circle={circle} />;
  if (selection?.kind === 'rune') body = <RunePanel circle={circle} id={selection.id} />;
  if (selection?.kind === 'shape') body = <ShapePanel shape={circle.geometry.shapes.find((s) => s.id === selection.id)!} />;
  if (selection?.kind === 'link') {
    const link = circle.connections.find((c) => c.id === selection.id)!;
    body = (
      <>
        <h2 className="name">{link.type[0]!.toUpperCase() + link.type.slice(1)} connection</h2>
        <p className="hint">{link.sourceNodeId} ({link.sourcePortId}) to {link.targetNodeId} ({link.targetPortId})</p>
        <div className="row"><button className="btn danger" onClick={deleteSelected}>Delete</button></div>
      </>
    );
  }
  return (
    <aside className="panel" aria-label="Inspector">
      {selection && (
        <button className="icon-btn close" aria-label="Back to circle" onClick={() => select(null)}><Icon name="close" /></button>
      )}
      {body}
    </aside>
  );
}
