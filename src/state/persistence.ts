/** Local autosave and project files. The engine does the format; this does the browser. */
import { createCatalog } from '../engine/builtins';
import { createProject, loadProject, serialiseProject, type Project } from '../engine/project';
import { useLaws } from './laws';
import { catalog, useStore } from './store';

export const AUTOSAVE_KEY = 'enmajutsu.project';
const MAX_FILE = 5_000_000;

const current = () => {
  const { circle } = useStore.getState();
  return serialiseProject(createProject([circle], catalog, { id: 'project-1', name: circle.name },
    { world: { profile: useLaws.getState().profile }, laws: useLaws.getState().entries }));
};

/** Checks the whole file against a scratch catalog first, so a bad file changes nothing. */
function read(source: string) {
  const scratch = createCatalog();
  scratch.load(catalog.customDefinitions());
  const checked = loadProject(source, scratch);
  if (!checked.ok) return checked;
  if (checked.project.circles.length !== 1) return { ok: false as const, reason: 'This version opens projects with exactly one circle.' };
  return loadProject(source, catalog);
}

/** Takes the file's laws. With `keep`, laws only this browser has stay in the list, switched off. */
function restoreLaws({ world, laws }: Project, keep = false): void {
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
  const stopLaws = useLaws.subscribe(save);
  const stopStore = useStore.subscribe((s, previous) => {
    if (s.circle !== previous.circle || s.catalogRevision !== previous.catalogRevision) save();
  });
  return () => { stopLaws(); stopStore(); };
}

export function saveToFile(): void {
  const name = useStore.getState().circle.name.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'project';
  const url = URL.createObjectURL(new Blob([current()], { type: 'application/json' }));
  const link = Object.assign(document.createElement('a'), { href: url, download: `${name}.enmajutsu.json` });
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function openFile(file: File): Promise<void> {
  const { notify, edit } = useStore.getState();
  if (file.size > MAX_FILE) return notify('That file is too large to be a project.');
  const result = read(await file.text());
  if (!result.ok) return notify(`Could not open ${file.name}. ${result.reason}`);
  useStore.getState().catalogChanged();
  edit(() => result.project.circles[0]!);
  useStore.setState({ selection: null, pending: null });
  restoreLaws(result.project, true);
  notify(`Opened ${file.name}`, true);
}
