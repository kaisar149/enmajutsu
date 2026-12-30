/** Local autosave and project files. The engine does the format; this does the browser. */
import { createProject, loadProjectDetailed, type Project } from '../engine/project';
import { create } from 'zustand';
import type { Experiment } from '../engine/project';
import { useRules } from './rules';
import { useLaws } from './laws';
import { catalog, useStore } from './store';

export const useLab = create<{ runs: Experiment[] }>(() => ({ runs: [] }));
export const AUTOSAVE_KEY = 'enmajutsu.project';
const MAX_FILE = 5_000_000;

export const snapshot = () => {
  const { circle } = useStore.getState();
  return createProject([circle], catalog, { id: 'project-1', name: circle.name },
    { world: { profile: useLaws.getState().profile }, laws: useLaws.getState().entries, rules: useRules.getState().rules });
};

const current = () => JSON.stringify({...snapshot(),experiments:useLab.getState().runs});
const failure = (reason: string, remediation: string) => ({ ok: false as const, reason: `${reason} ${remediation}` });

/** Checks the whole file against a copy of the catalog first, so a bad file changes nothing. */
function read(source: string) {
  const checked = loadProjectDetailed(source, catalog.fork());
  if (!checked.ok) return failure(checked.reason, checked.diagnostics[0]!.remediation);
  if (checked.project.circles.length !== 1) return failure('This version opens projects with exactly one circle.', 'Split the file into one project per circle.');
  const loaded = loadProjectDetailed(source, catalog);
  return loaded.ok ? loaded : failure(loaded.reason, loaded.diagnostics[0]!.remediation);
}

/** Takes the file's laws. With `keep`, laws only this browser has stay in the list, switched off. */
function restoreLaws({ world, laws, rules, experiments }: Project, keep = false): void {
  useLab.setState({runs: experiments});
  useRules.setState({ rules });
  if (world.profile === undefined) return;
  const extra = keep ? useLaws.getState().entries.filter((e) => !laws.some((l) => l.text === e.text)).map((e) => ({ ...e, on: false })) : [];
  useLaws.setState({ profile: world.profile, entries: [...laws, ...extra] });
}

/** Where a save that cannot be read is set aside, so autosave can carry on without losing it. */
export const UNREADABLE_KEY = `${AUTOSAVE_KEY}.unreadable`;

/** Restores the last session, then saves every change. */
export function startAutosave(): () => void {
  const { setSaveState, notify } = useStore.getState();
  try {
    const stored = localStorage.getItem(AUTOSAVE_KEY);
    if (stored !== null) {
      const result = read(stored);
      if (!result.ok) {
        // Throws if there is no room for a copy, which leaves the original alone and autosave off.
        localStorage.setItem(UNREADABLE_KEY, stored);
        notify(`Your last project could not be opened, so a copy was set aside in this browser. ${result.reason}`);
      } else {
        useStore.setState({ circle: result.project.circles[0]!, past: [], future: [], selection: null });
        useStore.getState().catalogChanged();
        restoreLaws(result.project);
      }
    }
  } catch {
    setSaveState('off');
    return () => {};
  }
  const save = () => {
    try { localStorage.setItem(AUTOSAVE_KEY, current()); setSaveState('saved'); } catch { setSaveState('off'); }
  };
  save();
  const stopLab = useLab.subscribe(save);
  const stopLaws = useLaws.subscribe(save);
  const stopStore = useStore.subscribe((s, previous) => {
    if (s.circle !== previous.circle || s.catalogRevision !== previous.catalogRevision) save();
  });
  return () => { stopLab(); stopLaws(); stopStore(); };
}

export function saveToFile(): void {
  const name = useStore.getState().circle.name.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'project';
  const url = URL.createObjectURL(new Blob([current()], { type: 'application/json' }));
  const link = Object.assign(document.createElement('a'), { href: url, download: `${name}.enmajutsu.json` });
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function openFile(file: File): Promise<void> {
  const { notify } = useStore.getState();
  if (file.size > MAX_FILE) return notify('That file is too large to be a project.');
  const result = read(await file.text());
  if (!result.ok) return notify(`Could not open ${file.name}. ${result.reason}`);
  useStore.getState().catalogChanged();
  useStore.setState({circle: result.project.circles[0]!,past:[],future:[]});
  useStore.setState({ selection: null, pending: null });
  restoreLaws(result.project, true);
  notify(`Opened ${file.name}`);
}
