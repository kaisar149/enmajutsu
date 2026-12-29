import { useState, type CSSProperties, type DragEvent } from 'react';
import { registry, useStore } from '../state/store';
import { DRAG_TYPE } from '../render2d/CircleEditor';
import { freeSlot } from '../render2d/layout';
import type { RuneDefinition } from '../model/types';
import { useCategoryOrder } from './useCategoryOrder';

const TIP_HEIGHT = 90;
const CATEGORY_TYPE = 'application/x-enmajutsu-category';

export function Library() {
  const addRune = useStore((s) => s.addRune);
  useStore((s) => s.catalogRevision);
  const runes = registry.list();
  const [categories, move] = useCategoryOrder([...new Set(runes.map((r) => r.category))]);
  const [dragged, setDragged] = useState<string | null>(null);
  const [drop, setDrop] = useState<{ category: string; after: boolean } | null>(null);
  const [said, setSaid] = useState('');
  const place = (category: string, index: number) => {
    move(category, index);
    setSaid(`${category} moved to position ${Math.max(0, Math.min(categories.length - 1, index)) + 1} of ${categories.length}.`);
  };
  const endDrag = () => { setDragged(null); setDrop(null); };
  const isAfter = (e: DragEvent) => { const box = e.currentTarget.getBoundingClientRect(); return e.clientY > box.top + box.height / 2; };
  const [tip, setTip] = useState<{ def: RuneDefinition; left: number; top: number } | null>(null);
  // Beside the panel, so it never covers the other icons.
  const show = (def: RuneDefinition, tile: HTMLElement) => {
    const panel = tile.closest('.panel')!.getBoundingClientRect();
    setTip({ def, left: panel.right + 8, top: Math.min(tile.getBoundingClientRect().top, window.innerHeight - TIP_HEIGHT) });
  };
  const hide = () => setTip(null);
  return (
    <>
      {categories.map((category) => (
        <section
          key={category}
          className="group category"
          data-drop={drop?.category === category ? (drop.after ? 'after' : 'before') : undefined}
          onDragOver={(e) => {
            if (!e.dataTransfer.types.includes(CATEGORY_TYPE)) return;
            e.preventDefault();
            setDrop(category === dragged ? null : { category, after: isAfter(e) });
          }}
          onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDrop(null); }}
          onDrop={(e) => {
            const moved = e.dataTransfer.getData(CATEGORY_TYPE);
            if (!moved) return;
            e.preventDefault();
            if (moved !== category) place(moved, categories.filter((c) => c !== moved).indexOf(category) + (isAfter(e) ? 1 : 0));
            endDrag();
          }}
        >
          <h2 className="label">
            <button
              className="category-head"
              aria-label={`Move ${category}`}
              draggable
              title="Drag to reorder, or press the up and down arrows"
              onDragStart={(e) => { hide(); setDragged(category); e.dataTransfer.setData(CATEGORY_TYPE, category); e.dataTransfer.effectAllowed = 'move'; }}
              onDragEnd={endDrag}
              onKeyDown={(e) => {
                if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
                e.preventDefault();
                const head = e.currentTarget;
                place(category, categories.indexOf(category) + (e.key === 'ArrowUp' ? -1 : 1));
                requestAnimationFrame(() => head.focus());
              }}
            >
              {category}
            </button>
          </h2>
          <div className="tiles">
            {runes.filter((r) => r.category === category).map((def) => (
              <button
                key={def.id}
                className="tile"
                style={{ '--c': def.colour } as CSSProperties}
                aria-label={def.name}
                aria-describedby={tip?.def.id === def.id ? 'rune-tip' : undefined}
                draggable
                onDragStart={(e) => { hide(); e.dataTransfer.setData(DRAG_TYPE, def.id); }}
                onPointerEnter={(e) => show(def, e.currentTarget)}
                onPointerLeave={hide}
                onFocus={(e) => show(def, e.currentTarget)}
                onBlur={hide}
                onKeyDown={(e) => { if (e.key === 'Escape') hide(); }}
                onClick={() => addRune(def.id, freeSlot(useStore.getState().circle))}
              >
                <svg viewBox="0 0 16 16" aria-hidden="true"><path d={def.glyph} /></svg>
              </button>
            ))}
          </div>
        </section>
      ))}
      <p className="hint">Click to add, or drag onto the circle. Drag a heading to reorder.</p>
      <p className="visually-hidden" role="status">{said}</p>
      {tip && <div id="rune-tip" role="tooltip" className="tooltip" style={{ left: tip.left, top: tip.top }}><b>{tip.def.name}</b><span>{tip.def.description}</span></div>}
    </>
  );
}
