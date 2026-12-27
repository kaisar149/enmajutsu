import { registry, useStore } from '../state/store';
import { DRAG_TYPE } from '../render2d/CircleEditor';
import { freeSlot } from '../render2d/layout';

export function Library() {
  const addRune = useStore((s) => s.addRune);
  useStore((s) => s.catalogRevision);
  const runes = registry.list();
  const categories = [...new Set(runes.map((r) => r.category))];
  return (
    <>
      {categories.map((category) => (
        <section key={category} className="group">
          <h2 className="label">{category}</h2>
          {runes.filter((r) => r.category === category).map((def) => (
            <button
              key={def.id}
              className="list-item"
              draggable
              onDragStart={(e) => e.dataTransfer.setData(DRAG_TYPE, def.id)}
              onClick={() => addRune(def.id, freeSlot(useStore.getState().circle))}
            >
              <b><i className="dot" style={{ ['--c' as string]: def.colour }} />{def.name}</b>
              <span>{def.description}</span>
            </button>
          ))}
        </section>
      ))}
      <p className="hint">Click to add, or drag onto the circle.</p>
    </>
  );
}
