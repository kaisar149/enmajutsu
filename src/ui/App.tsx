import { useCallback, useEffect, useState } from 'react';
import { rotateRune } from '../engine/graph';
import { TEMPLATES } from '../engine/templates';
import { useStore } from '../state/store';
import { CircleEditor, HOME_VIEW, zoomBy, type View } from './CircleEditor';
import { Icon } from './icons';
import { Inspector } from './Inspector';
import { Library } from './Library';

declare global {
  interface Window {
    ui: { apply: (next?: { theme?: string; accent?: string }) => void; current: () => { theme: string; accent: string } };
  }
}

const ACCENTS = [
  ['Sand', '#e8caa4'], ['Amber', '#e5b567'], ['Coral', '#e58f72'], ['Rose', '#e39aa6'],
  ['Sage', '#a9c8a0'], ['Teal', '#8dd0c4'], ['Sky', '#8fb8e6'], ['Lavender', '#bba9e6'],
] as const;

function Appearance() {
  const [current, setCurrent] = useState(() => window.ui.current());
  const apply = (next: { theme?: string; accent?: string }) => { window.ui.apply(next); setCurrent(window.ui.current()); };
  return (
    <div className="row appearance">
      <div className="segmented" role="group" aria-label="Theme">
        {['dark', 'light', 'system'].map((t) => (
          <button key={t} aria-pressed={current.theme === t} onClick={() => apply({ theme: t })}>{t[0]!.toUpperCase() + t.slice(1)}</button>
        ))}
      </div>
      <div className="swatches" role="group" aria-label="Accent colour">
        {ACCENTS.map(([name, hex]) => (
          <button key={hex} className="swatch" aria-label={name} title={name} aria-pressed={current.accent === hex}
            style={{ background: hex }} onClick={() => apply({ accent: hex })} />
        ))}
      </div>
    </div>
  );
}

function useShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as Element;
      // Text fields keep their own undo, delete and letters.
      if (target.closest('input:not([type="checkbox"]), textarea, select')) return;
      const s = useStore.getState();
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      if (mod && key === 'z') { e.preventDefault(); if (e.shiftKey) s.redo(); else s.undo(); }
      else if (mod && key === 'y') { e.preventDefault(); s.redo(); }
      else if (mod && key === 'd') { e.preventDefault(); s.duplicateSelected(); }
      else if (!mod && (e.key === 'Delete' || e.key === 'Backspace')) { e.preventDefault(); s.deleteSelected(); }
      else if (!mod && key === 'r' && s.selection?.kind === 'rune') {
        const id = s.selection.id;
        const rune = s.circle.runes.find((r) => r.id === id);
        if (rune) s.edit((c) => rotateRune(c, id, rune.position.rotation + (e.shiftKey ? -15 : 15)));
      } else if (e.key === 'Escape') { s.cancelConnect(); s.select(null); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

function Toast() {
  const toast = useStore((s) => s.toast);
  const { undo, dismissToast } = useStore.getState();
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(dismissToast, 5000);
    return () => window.clearTimeout(timer);
  }, [toast, dismissToast]);
  return (
    <div role="status">
      {toast && (
        <div className="toast">
          {toast.message}
          {toast.undo && <button onClick={undo}>Undo</button>}
        </div>
      )}
    </div>
  );
}

export function App() {
  const { circle, past, future, snap, pending } = useStore();
  const { edit, undo, redo, newCircle, setSnap } = useStore.getState();
  const [view, setViewState] = useState<View>(HOME_VIEW);
  const setView = useCallback((update: (v: View) => View) => setViewState(update), []);
  useShortcuts();

  const rename = (value: string) => {
    const name = value.trim();
    if (name) edit((c) => (c.name === name ? c : { ...c, name }));
  };

  return (
    <div className="app">
      <header className="menubar"><span className="brand">enMajutsu</span><span className="spacer" /><Appearance /></header>
      <div className="toolbar">
        <input
          key={circle.name}
          className="title-input"
          aria-label="Circle name"
          defaultValue={circle.name}
          onBlur={(e) => { rename(e.currentTarget.value); e.currentTarget.value = useStore.getState().circle.name; }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') e.currentTarget.value = circle.name;
            if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur();
          }}
        />
        <select aria-label="New circle from template" value="" onChange={(e) => newCircle(e.target.value)}>
          <option value="" disabled>New from template…</option>
          {TEMPLATES.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
        <button className="icon-btn" aria-label="Undo" title="Undo (Ctrl+Z)" disabled={!past.length} onClick={undo}><Icon name="undo" /></button>
        <button className="icon-btn" aria-label="Redo" title="Redo (Ctrl+Shift+Z)" disabled={!future.length} onClick={redo}><Icon name="redo" /></button>
        <span className="spacer" />
        <span className="label">Snap</span>
        {(['rings', 'radial', 'grid'] as const).map((k) => (
          <button key={k} className="tool-btn toggle" aria-pressed={snap[k]} onClick={() => setSnap({ [k]: !snap[k] })}>
            {k[0]!.toUpperCase() + k.slice(1)}
          </button>
        ))}
        <select aria-label="Radial divisions" value={snap.divisions} onChange={(e) => setSnap({ divisions: Number(e.target.value) })}>
          {[4, 5, 6, 8, 10, 12, 16, 24, 36].map((n) => <option key={n} value={n}>÷{n}</option>)}
        </select>
        <button className="icon-btn" aria-label="Zoom out" onClick={() => setView((v) => zoomBy(v, 1 / 1.2))}><Icon name="minus" /></button>
        <button className="icon-btn" aria-label="Zoom in" onClick={() => setView((v) => zoomBy(v, 1.2))}><Icon name="plus" /></button>
        <button className="icon-btn" aria-label="Fit circle" onClick={() => setView(() => HOME_VIEW)}><Icon name="fit" /></button>
      </div>
      <div className="workspace">
        <Library />
        <main className="stage"><CircleEditor view={view} setView={setView} /></main>
        <Inspector />
      </div>
      <footer className="statusbar">
        <span>{circle.runes.length} runes · {circle.connections.length} connections</span>
        <span>{pending ? 'Now choose a matching input port. Escape cancels.' : 'To connect: choose an output port, then an input port.'}</span>
        <span>Not saved: reloading clears the circle.</span>
      </footer>
      <Toast />
    </div>
  );
}
