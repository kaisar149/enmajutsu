import * as graph from '../engine/graph';
import type { MagicCircle, PropertyDefinition, PropertyValue, Shape, Vector3 } from '../model/types';
import { registry, selectedRunes, useStore } from '../state/store';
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

/** One editor per storage type; the meaning of the value comes from its definition. */
function PropertyField({ property: p, value, onCommit }: { property: PropertyDefinition; value: PropertyValue; onCommit: (v: PropertyValue) => void }) {
  if (p.type === 'number') return <NumberField label={p.name} unit={p.unit} min={p.minimum} max={p.maximum} value={value as number} onCommit={onCommit} />;
  if (p.type === 'boolean') {
    return <label className="check"><input type="checkbox" checked={value as boolean} disabled={!p.mutable} onChange={(e) => onCommit(e.target.checked)} />{p.name}</label>;
  }
  if (p.type === 'string') {
    return (
      <label className="field"><span>{p.name}</span>
        <input key={value as string} defaultValue={value as string} readOnly={!p.mutable}
          onBlur={(e) => onCommit(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
      </label>
    );
  }
  const v = value as Vector3;
  return <>{(['x', 'y', 'z'] as const).map((k) => <NumberField key={k} label={`${p.name} ${k.toUpperCase()}`} value={v[k]} onCommit={(n) => onCommit({ ...v, [k]: n })} />)}</>;
}

const SHAPE_NAMES = { ring: 'Ring', spokes: 'Spokes', polygon: 'Polygon', path: 'Path' } as const;
const summary = (s: Shape) => (s.kind === 'ring' ? `radius ${s.radius}` : s.kind === 'spokes' ? `${s.count} divisions` : s.kind === 'polygon' ? `${s.sides} sides` : `${s.points.length} points`);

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
        <PropertyField key={`${id}-${p.id}`} property={p} value={rune.configuration[p.id]!}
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
      {shape.kind === 'path' && shape.points.map((p, i) => (['x', 'y'] as const).map((k) => (
        <NumberField key={`${shape.id}-${i}-${k}`} label={`Point ${i + 1} ${k.toUpperCase()}`} value={p[k]}
          onCommit={(v) => edit((c) => graph.setPathPoint(c, shape.id, i, { ...p, [k]: v }))} />
      )))}
      {shape.kind === 'path' && (
        <div className="row">
          <button className="btn" onClick={() => edit((c) => graph.rotatePath(c, shape.id, -15))}>Rotate left</button>
          <button className="btn" onClick={() => edit((c) => graph.rotatePath(c, shape.id, 15))}>Rotate right</button>
        </div>
      )}
      <label className="check"><input type="checkbox" checked={!shape.hidden} onChange={(e) => edit((c) => graph.setShapeHidden(c, shape.id, !e.target.checked))} />Visible</label>
      <div className="row">
        <button className="btn" onClick={() => edit((c) => graph.reorderShape(c, shape.id, 1))}>Bring forward</button>
        <button className="btn" onClick={() => edit((c) => graph.reorderShape(c, shape.id, -1))}>Send back</button>
      </div>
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
      <p className="hint">Select a rune or shape on the circle to edit it.</p>
      <h2 className="label">Layers</h2>
      <label className="check"><input type="checkbox" checked={show.geometry} onChange={() => toggleLayer('geometry')} />Geometry</label>
      <label className="check"><input type="checkbox" checked={show.circuit} onChange={() => toggleLayer('circuit')} />Circuit</label>
      <h2 className="label">Geometry</h2>
      {circle.geometry.shapes.map((s) => (
        <button key={s.id} className="list-item" onClick={() => select({ kind: 'shape', id: s.id })}>
          {SHAPE_NAMES[s.kind]} <span>{summary(s)}{s.hidden ? ', hidden' : ''}</span>
        </button>
      ))}
      {([['Line', [{ x: -100, y: 0 }, { x: 100, y: 0 }]], ['Path', [{ x: -100, y: 60 }, { x: 0, y: -80 }, { x: 100, y: 60 }]]] as const).map(([label, pts]) => (
        <button key={label} className="add-slot" onClick={() => {
          let id = '';
          edit((c) => { const added = graph.addPath(c, [...pts]); id = added.shapeId; return added.circle; });
          select({ kind: 'shape', id });
        }}>+ {label}</button>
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

function ManyPanel({ circle, ids }: { circle: MagicCircle; ids: string[] }) {
  const { edit, duplicateSelected, deleteSelected } = useStore.getState();
  const grouped = circle.groups.some((g) => g.runeIds.some((id) => ids.includes(id)));
  const action = (label: string, change: (c: MagicCircle) => MagicCircle, disabled = false) => (
    <button className="btn" disabled={disabled} onClick={() => edit(change)}>{label}</button>
  );
  return (
    <>
      <h2 className="name">{ids.length} runes</h2>
      <div className="row wrap">
        {action('Group', (c) => graph.groupRunes(c, ids))}
        {action('Ungroup', (c) => graph.ungroupRunes(c, ids), !grouped)}
      </div>
      <h2 className="label">Arrange</h2>
      <div className="row wrap">
        {action('Space around circle', (c) => graph.distributeAround(c, ids))}
        {action('Space in a line', (c) => graph.distributeInLine(c, ids), ids.length < 3)}
        {action('Rotate left', (c) => graph.rotateRunes(c, ids, -15))}
        {action('Rotate right', (c) => graph.rotateRunes(c, ids, 15))}
      </div>
      <div className="row">
        <button className="btn" onClick={duplicateSelected}>Duplicate</button>
        <button className="btn danger" onClick={deleteSelected}>Delete</button>
      </div>
    </>
  );
}

export function Inspector() {
  const { circle, selection } = useStore();
  const { select, deleteSelected } = useStore.getState();
  let body = <CirclePanel circle={circle} />;
  if (selection?.kind === 'runes') body = <ManyPanel circle={circle} ids={selectedRunes(selection)} />;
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
    <>
      {selection && (
        <button className="icon-btn close" aria-label="Back to circle" onClick={() => select(null)}><Icon name="close" /></button>
      )}
      {body}
    </>
  );
}
