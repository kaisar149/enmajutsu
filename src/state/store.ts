import { create } from 'zustand';
import { DEFAULT_SNAP, type SnapSettings } from '../engine/geometry';
import * as graph from '../engine/graph';
import { createCatalog } from '../engine/builtins';
import { createCircle } from '../engine/templates';
import type { MagicCircle } from '../model/types';

export const catalog = createCatalog();
export const registry = catalog.runes;
const HISTORY_LIMIT = 200;

export type Selection = { kind: 'rune' | 'link' | 'shape'; id: string } | { kind: 'runes'; ids: string[] } | null;
export type Tool = 'select' | 'line' | 'path';

export const selectedRunes = (s: Selection): string[] => (s?.kind === 'rune' ? [s.id] : s?.kind === 'runes' ? s.ids : []);
const runeSelection = (ids: string[]): Selection => (ids.length > 1 ? { kind: 'runes', ids } : ids.length ? { kind: 'rune', id: ids[0]! } : null);
/** `restore` undoes something outside the circle's own history. */
export interface Toast { id: number; message: string; undo: boolean; restore?: () => void }

interface State {
  circle: MagicCircle;
  past: MagicCircle[];
  future: MagicCircle[];
  selection: Selection;
  pending: graph.PortRef | null;
  snap: SnapSettings;
  show: { geometry: boolean; circuit: boolean };
  toast: Toast | null;
  tool: Tool;
  saveState: 'saved' | 'off';
  /** Bumped when definitions are loaded, so lists built from the registries redraw. */
  catalogRevision: number;
  setSaveState: (saveState: 'saved' | 'off') => void;
  catalogChanged: () => void;
  setTool: (tool: Tool) => void;
  /** Selects a rune with its group. `toggle` adds or removes it from the current selection. */
  pickRune: (id: string, toggle?: boolean) => void;
  selectRunes: (ids: string[]) => void;
  /** Records one undo step. Returning the same circle records nothing. */
  edit: (change: (c: MagicCircle) => MagicCircle) => boolean;
  undo: () => void;
  redo: () => void;
  select: (s: Selection) => void;
  addRune: (definitionId: string, at: { x: number; y: number }) => void;
  duplicateSelected: () => void;
  deleteSelected: () => void;
  choosePort: (port: graph.PortRef) => void;
  cancelConnect: () => void;
  newCircle: (templateId: string) => void;
  setSnap: (s: Partial<SnapSettings>) => void;
  toggleLayer: (layer: 'geometry' | 'circuit') => void;
  notify: (message: string, undo?: boolean, restore?: () => void) => void;
  dismissToast: () => void;
}

/** Drops a selection or pending port that no longer exists (after undo, redo or delete). */
function prune(circle: MagicCircle, selection: Selection, pending: graph.PortRef | null) {
  const lists = { rune: circle.runes, link: circle.connections, shape: circle.geometry.shapes };
  const keep = selection?.kind === 'runes'
    ? runeSelection(selection.ids.filter((id) => circle.runes.some((r) => r.id === id)))
    : selection && lists[selection.kind].some((x) => x.id === selection.id) ? selection : null;
  return {
    selection: keep,
    pending: pending && circle.runes.some((r) => r.id === pending.nodeId) ? pending : null,
  };
}

export const useStore = create<State>()((set, get) => ({
  circle: createCircle('basic'),
  past: [],
  future: [],
  selection: null,
  pending: null,
  snap: DEFAULT_SNAP,
  show: { geometry: true, circuit: true },
  toast: null,

  edit: (change) => {
    const { circle, past, selection, pending } = get();
    const next = change(circle);
    if (next === circle) return false;
    set({ circle: next, past: [...past, circle].slice(-HISTORY_LIMIT), future: [], toast: null, ...prune(next, selection, pending) });
    return true;
  },
  undo: () => {
    const { circle, past, future, selection, pending } = get();
    const previous = past.at(-1);
    if (!previous) return;
    set({ circle: previous, past: past.slice(0, -1), future: [circle, ...future], toast: null, ...prune(previous, selection, pending) });
  },
  redo: () => {
    const { circle, past, future, selection, pending } = get();
    const [next, ...rest] = future;
    if (!next) return;
    set({ circle: next, past: [...past, circle], future: rest, toast: null, ...prune(next, selection, pending) });
  },
  select: (selection) => set({ selection }),
  tool: 'select',
  saveState: 'off',
  catalogRevision: 0,
  setSaveState: (saveState) => { if (get().saveState !== saveState) set({ saveState }); },
  catalogChanged: () => set({ catalogRevision: get().catalogRevision + 1 }),
  setTool: (tool) => set({ tool, pending: null }),
  selectRunes: (ids) => set({ selection: runeSelection(graph.withGroups(get().circle, ids)) }),
  pickRune: (id, toggle = false) => {
    const { circle, selection, selectRunes } = get();
    const current = selectedRunes(selection);
    const unit = graph.withGroups(circle, [id]);
    if (toggle) selectRunes(current.includes(id) ? current.filter((x) => !unit.includes(x)) : [...current, ...unit]);
    else selectRunes(unit);
  },
  addRune: (definitionId, at) => {
    let runeId = '';
    get().edit((c) => {
      const added = graph.addRune(c, registry, definitionId, at);
      runeId = added.runeId;
      return added.circle;
    });
    set({ selection: { kind: 'rune', id: runeId }, show: { ...get().show, circuit: true } });
  },
  duplicateSelected: () => {
    const ids = selectedRunes(get().selection);
    if (!ids.length) return;
    let made = ids;
    get().edit((c) => {
      const copy = graph.duplicateRunes(c, ids);
      made = copy.runeIds;
      return copy.circle;
    });
    set({ selection: runeSelection(made) });
  },
  deleteSelected: () => {
    const { selection, edit, notify } = get();
    if (!selection) return;
    if (selection.kind === 'link') {
      if (edit((c) => graph.disconnect(c, selection.id))) notify('Connection deleted', true);
    } else if (selection.kind === 'shape') {
      if (edit((c) => graph.removeShape(c, selection.id))) notify('Shape deleted', true);
    } else {
      const ids = selectedRunes(selection);
      if (edit((c) => graph.removeRunes(c, ids))) notify(ids.length > 1 ? `${ids.length} runes deleted` : 'Rune deleted', true);
    }
  },
  choosePort: (port) => {
    const { pending, circle, notify } = get();
    const clicked = graph.findPort(circle, registry, port);
    if (!clicked) return;
    if (pending && pending.nodeId === port.nodeId && pending.portId === port.portId) return set({ pending: null });
    if (clicked.direction === 'output') return set({ pending: port });
    if (!pending) return notify('Pick an output port first.');
    const result = graph.connect(circle, registry, pending, port);
    if (!result.ok) return notify(result.reason);
    get().edit(() => result.circle);
    set({ pending: null });
  },
  cancelConnect: () => set({ pending: null }),
  newCircle: (templateId) => {
    const { circle, edit, notify } = get();
    const next = createCircle(templateId, circle.name);
    edit(() => next);
    set({ selection: null, pending: null });
    notify('New circle from template', true);
  },
  setSnap: (s) => set({ snap: { ...get().snap, ...s } }),
  toggleLayer: (layer) => set({ show: { ...get().show, [layer]: !get().show[layer] } }),
  notify: (message, undo = false, restore) => set({ toast: { id: (get().toast?.id ?? 0) + 1, message, undo, restore } }),
  dismissToast: () => set({ toast: null }),
}));
