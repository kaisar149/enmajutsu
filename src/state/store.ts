import { create } from 'zustand';
import { DEFAULT_SNAP, type SnapSettings } from '../engine/geometry';
import * as graph from '../engine/graph';
import { RuneRegistry } from '../engine/registry';
import { BUILT_IN_RUNES } from '../engine/runes';
import { createCircle } from '../engine/templates';
import type { MagicCircle } from '../engine/types';

export const registry = new RuneRegistry(BUILT_IN_RUNES);
const HISTORY_LIMIT = 200;

export type Selection = { kind: 'rune' | 'link' | 'shape'; id: string } | null;
export interface Toast { id: number; message: string; undo: boolean }

interface State {
  circle: MagicCircle;
  past: MagicCircle[];
  future: MagicCircle[];
  selection: Selection;
  pending: graph.PortRef | null;
  snap: SnapSettings;
  show: { geometry: boolean; circuit: boolean };
  toast: Toast | null;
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
  notify: (message: string, undo?: boolean) => void;
  dismissToast: () => void;
}

/** Drops a selection or pending port that no longer exists (after undo, redo or delete). */
function prune(circle: MagicCircle, selection: Selection, pending: graph.PortRef | null) {
  const lists = { rune: circle.runes, link: circle.connections, shape: circle.geometry.shapes };
  return {
    selection: selection && lists[selection.kind].some((x) => x.id === selection.id) ? selection : null,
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
    const { selection } = get();
    if (selection?.kind !== 'rune') return;
    let runeId = selection.id;
    get().edit((c) => {
      const copy = graph.duplicateRune(c, selection.id);
      if (!copy) return c;
      runeId = copy.runeId;
      return copy.circle;
    });
    set({ selection: { kind: 'rune', id: runeId } });
  },
  deleteSelected: () => {
    const { selection, edit, notify } = get();
    if (!selection) return;
    const remove = { rune: graph.removeRune, link: graph.disconnect, shape: graph.removeShape }[selection.kind];
    const label = { rune: 'Rune', link: 'Connection', shape: 'Shape' }[selection.kind];
    if (edit((c) => remove(c, selection.id))) notify(`${label} deleted`, true);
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
  notify: (message, undo = false) => set({ toast: { id: (get().toast?.id ?? 0) + 1, message, undo } }),
  dismissToast: () => set({ toast: null }),
}));
