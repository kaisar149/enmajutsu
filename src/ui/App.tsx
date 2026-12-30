import { lazy, Suspense, useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { groupRunes, rotateRune, rotateRunes, ungroupRunes } from '../engine/graph';
import { TEMPLATES } from '../engine/templates';
import { openFile, saveToFile } from '../state/persistence';
import { selectedRunes, useStore } from '../state/store';
import { CircleEditor, HOME_VIEW, zoomBy, type View } from '../render2d/CircleEditor';
import { Icon } from './icons';
import { Inspector } from './Inspector';
import { Library } from './Library';
import { CanvasHint } from './CanvasHint';
import { Dock } from './Dock';
import { useClock } from './useClock';
import { Domains } from './Domains';
import { Laws } from './Laws';
import { Lab } from './Lab';
import { EmptySection, SECTIONS, type Section } from './sections';
import { SidePanel } from './SidePanel';
import { usePreference } from './usePreference';

// Three.js is large, so it loads only when a 3D view is first opened.
const Scene3D = lazy(() => import('../render3d/Scene3D'));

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

function FileActions() {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="row">
      <button className="tool-btn menu" onClick={() => input.current!.click()}>Open</button>
      <button className="tool-btn menu" onClick={saveToFile}>Save</button>
      <input ref={input} type="file" accept=".json,application/json" hidden aria-label="Open project file"
        onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; if (file) void openFile(file); }} />
    </div>
  );
}

function useShortcuts(active: boolean) {
  useEffect(() => {
    if (!active) return;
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
      else if (mod && key === 'a') { e.preventDefault(); s.selectRunes(s.circle.runes.map((r) => r.id)); }
      else if (mod && key === 'g') {
        e.preventDefault();
        const ids = selectedRunes(s.selection);
        s.edit((c) => (e.shiftKey ? ungroupRunes(c, ids) : groupRunes(c, ids)));
      }
      else if (!mod && key === 'r' && s.selection?.kind === 'runes') {
        const ids = s.selection.ids;
        s.edit((c) => rotateRunes(c, ids, e.shiftKey ? -15 : 15));
      }
      else if (!mod && (e.key === 'Delete' || e.key === 'Backspace')) { e.preventDefault(); s.deleteSelected(); }
      else if (!mod && key === 'r' && s.selection?.kind === 'rune') {
        const id = s.selection.id;
        const rune = s.circle.runes.find((r) => r.id === id);
        if (rune) s.edit((c) => rotateRune(c, id, rune.position.rotation + (e.shiftKey ? -15 : 15)));
      } else if (e.key === 'Escape') { s.cancelConnect(); s.select(null); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active]);
}

function Toast() {
  const toast = useStore((s) => s.toast);
  const { undo, dismissToast } = useStore.getState();
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(dismissToast, toast.undo || toast.restore ? 5000 : 9000);
    return () => window.clearTimeout(timer);
  }, [toast, dismissToast]);
  return (
    <div role="status">
      {toast && (
        <div className="toast">
          {toast.message}
          {(toast.undo || toast.restore) && <button onClick={() => { if (toast.restore) { toast.restore(); dismissToast(); } else undo(); }}>Undo</button>}
        </div>
      )}
    </div>
  );
}

/** Below this width two pinned panels would squeeze the circle, so they auto-hide unless pinned. */
const WIDE = '(min-width: 1100px)';
function useWide() {
  return useSyncExternalStore(
    (changed) => { const m = window.matchMedia(WIDE); m.addEventListener('change', changed); return () => m.removeEventListener('change', changed); },
    () => window.matchMedia(WIDE).matches,
  );
}

export function App() {
  const { circle, past, future, snap, tool } = useStore();
  const { edit, undo, redo, newCircle, setSnap, setTool } = useStore.getState();
  const [view, setViewState] = useState<View>(HOME_VIEW);
  const setView = useCallback((update: (v: View) => View) => setViewState(update), []);
  const [section, setSection] = useState<Section>('Circle');
  const wide = useWide();
  const [libraryPin, setLibraryPin] = usePreference('layout.library');
  const [inspectorPin, setInspectorPin] = usePreference('layout.inspector');
  const [dock, setDock] = usePreference('layout.dock');
  useShortcuts(section === 'Circle');
  useClock();
  const [mode, setMode] = useState<'2D' | '3D' | 'Split'>('2D');
  const panels = {
    left: { pinned: libraryPin ?? wide, onPin: setLibraryPin },
    right: { pinned: inspectorPin ?? wide, onPin: setInspectorPin },
  };
  const go = (next: Section) => { setTool('select'); setSection(next); };

  const rename = (value: string) => {
    const name = value.trim();
    if (name) edit((c) => (c.name === name ? c : { ...c, name }));
  };

  return (
    <div className="app">
      <header className="menubar"><span className="brand">enMajutsu</span><FileActions /><span className="spacer" /><Appearance /></header>
      {section === 'Lab' ? <Lab back={()=>go('Circle')} /> : section === 'Domains' ? <Domains panels={panels} /> : section === 'Laws' ? <Laws panels={panels} /> : section !== 'Circle' ? <EmptySection section={section} onGo={() => go('Circle')} /> : (
        <div className="workspace">
          <SidePanel side="left" label="Rune library" {...panels.left}><Library /></SidePanel>
          <main className="centre">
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
            <div className="segmented" role="group" aria-label="Tool">
              {(['select', 'line', 'path'] as const).map((t) => (
                <button key={t} aria-pressed={tool === t} onClick={() => setTool(t)}>{t[0]!.toUpperCase() + t.slice(1)}</button>
              ))}
            </div>
            <span className="spacer" />
            <details className="snap" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false; }}
              onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); e.currentTarget.open = false; e.currentTarget.querySelector('summary')!.focus(); } }}>
              <summary className="tool-btn">Snap</summary>
              <div className="menu-list">
                {(['rings', 'radial', 'grid'] as const).map((k) => (
                  <label key={k} className="check"><input type="checkbox" checked={snap[k]} onChange={() => setSnap({ [k]: !snap[k] })} />{k[0]!.toUpperCase() + k.slice(1)}</label>
                ))}
                <label className="check">Divisions
                  <select aria-label="Radial divisions" value={snap.divisions} onChange={(e) => setSnap({ divisions: Number(e.target.value) })}>
                    {[4, 5, 6, 8, 10, 12, 16, 24, 36].map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                </label>
              </div>
            </details>
          </div>
            <div className="stage" data-mode={mode}>
              <div className="pane" hidden={mode === '3D'}>
              <CircleEditor view={view} setView={setView} />
              <CanvasHint />
              <div className="zoom" role="group" aria-label="Zoom">
                <button className="icon-btn" aria-label="Zoom out" onClick={() => setView((v) => zoomBy(v, 1 / 1.2))}><Icon name="minus" /></button>
                <button className="icon-btn" aria-label="Zoom in" onClick={() => setView((v) => zoomBy(v, 1.2))}><Icon name="plus" /></button>
                <button className="icon-btn" aria-label="Fit circle" onClick={() => setView(() => HOME_VIEW)}><Icon name="fit" /></button>
              </div>
              </div>
              {mode !== '2D' && <div className="pane"><Suspense fallback={<p className="hint">Loading 3D…</p>}><Scene3D /></Suspense></div>}
              <div className="segmented view-mode" role="group" aria-label="View">
                {(['2D', '3D', 'Split'] as const).map((m) => <button key={m} aria-pressed={mode === m} onClick={() => setMode(m)}>{m}</button>)}
              </div>
            </div>
            <Dock open={dock ?? true} onToggle={() => setDock(!(dock ?? true))} />
          </main>
          <SidePanel side="right" label="Inspector" {...panels.right}><Inspector /></SidePanel>
        </div>
      )}
      <nav className="tabbar" aria-label="Workshops">
        {SECTIONS.map((s) => <button key={s} className="tab" aria-current={section === s || undefined} onClick={() => go(s)}>{s}</button>)}
      </nav>
      <Toast />
    </div>
  );
}
