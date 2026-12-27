import { useStore } from '../state/store';
import { Icon } from './icons';

const CONTROLS = ['Play', 'Pause', 'Step', 'Reset'] as const;

/** Simulation controls and event log. The controls stay disabled until the engine is connected (stage 5). */
export function Dock({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  const circle = useStore((s) => s.circle);
  const saveState = useStore((s) => s.saveState);
  return (
    <section className="dock" aria-label="Simulation">
      <div className="dock-head">
        <button className="icon-btn" aria-expanded={open} aria-controls="event-log" aria-label="Event log" onClick={onToggle}>
          <Icon name={open ? 'down' : 'up'} />
        </button>
        {CONTROLS.map((c) => <button key={c} className="tool-btn" disabled title="Simulation is not built yet">{c}</button>)}
        <span className="count">{circle.runes.length} runes · {circle.connections.length} connections</span>
        <span className="spacer" />
        <span className="unsaved">{saveState === 'saved' ? 'Saved in this browser' : 'Autosave is off: use Save to keep your work.'}</span>
      </div>
      <div id="event-log" className="log" hidden={!open}>
        <p className="hint">No events yet. Simulation arrives in a later stage; for now, place runes and connect them.</p>
      </div>
    </section>
  );
}
