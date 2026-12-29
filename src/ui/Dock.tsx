import { registry, useStore } from '../state/store';
import { SPEEDS, TICKS_PER_SECOND, useSim } from '../state/sim';
import type { SimEvent } from '../engine/sim/simulate';
import { Icon } from './icons';

/** What the latest release changed and cost, from its causal records. */
function LastRelease() {
  const records = useSim((s) => s.records);
  const last = [...records].reverse().find((r) => r.action === 'released' || (r.action === 'dissipated' && r.constraints.length));
  if (!last) return null;
  const shown = records.filter((r) => r.tick === last.tick && r.runeId === last.runeId && ['transformed', 'released', 'dissipated', 'stored'].includes(r.action));
  // Signals and clocks aside, values are thousandths.
  return (
    <details>
      <summary>Last release</summary>
      <ul aria-label="Last release">
        {shown.map((r) => <li key={r.id}>{r.action}{r.cost ? `, ${r.action === 'released' ? 'released' : 'used'} ${amount(r.cost)} E` : ''}
          {r.changes.map((c) => `, ${c.property} ${c.from / 1000} → ${c.to / 1000}`).join('')}
          {[...r.laws.map((l) => `law ${l}`), ...r.constraints].map((x) => `, ${x}`).join('')}</li>)}
      </ul>
    </details>
  );
}

const amount = (v: number) => (v / 1000).toFixed(1);

/** Simulation controls and event log. */
export function Dock({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  const circle = useStore((s) => s.circle);
  const saveState = useStore((s) => s.saveState);
  const { running, speed, state, log, error } = useSim();
  const { play, pause, advance, reset, trigger, setSpeed } = useSim.getState();
  const name = (e: SimEvent) => {
    const rune = circle.runes.find((r) => r.id === e.runeId);
    const def = rune && registry.get(rune.definitionId, rune.definitionVersion);
    return def ? `${def.name} ${e.runeId}` : e.runeId;
  };
  return (
    <section className="dock" aria-label="Simulation">
      <div className="dock-head">
        <button className="icon-btn" aria-expanded={open} aria-controls="event-log" aria-label="Event log" onClick={onToggle}>
          <Icon name={open ? 'down' : 'up'} />
        </button>
        <button className="tool-btn" disabled={running || !!error} onClick={play}>Play</button>
        <button className="tool-btn" disabled={!running} onClick={pause}>Pause</button>
        <button className="tool-btn" disabled={running || !!error} onClick={() => advance(1)}>Step</button>
        <button className="tool-btn" onClick={reset}>Reset</button>
        <button className="tool-btn" disabled={!!error} onClick={trigger}>Test trigger</button>
        <select aria-label="Speed" value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
          {SPEEDS.map((s) => <option key={s} value={s}>{s}×</option>)}
        </select>
        <span className="count tick">{(state.tick / TICKS_PER_SECOND).toFixed(2)} s</span>
        <span className="count">{circle.runes.length} runes · {circle.connections.length} connections</span>
        <span className="spacer" />
        <span className="unsaved">{saveState === 'saved' ? 'Saved in this browser' : 'Autosave is off: use Save to keep your work.'}</span>
      </div>
      <div id="event-log" className="log" role="log" aria-label="Events" hidden={!open}>
        {error && <p role="status">{error}</p>}
        {!log.length && !error && <p className="hint">No events yet. Connect some runes, then press Play.</p>}
        <LastRelease />
        {[...log].reverse().map((e) => (
          <div key={e.cause} className="event">
            <span>{(e.tick / TICKS_PER_SECOND).toFixed(2)} s</span>
            <span>{e.type}</span>
            <span>{name(e)}{e.quantity !== undefined && `, ${amount(e.quantity)} E`}{e.intensity !== undefined && e.intensity !== 1000 && `, intensity ${e.intensity / 1000}`}{e.temperature ? `, temperature ${e.temperature / 1000} K` : ''}{e.frequency ? `, frequency ${e.frequency / 1000} Hz` : ''}{e.note && `, ${e.note}`}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
