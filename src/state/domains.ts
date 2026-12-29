/** Drafts and deprecation marks. They belong to this browser, not to a project file. */
import { create } from 'zustand';
import { activate, draftProblems, exportDomain, importDomains, newDomain, nextVersion, slugId } from '../engine/domainLife';
import type { Diagnostic } from '../engine/diagnostics';
import { isRecord } from '../model/schema';
import { blankOperation, toDraftOperation, type DraftOperation } from '../engine/operationDraft';
import type { Expr } from '../model/program';
import { blankProperty, toDraftProperty, type DraftProperty } from '../engine/propertyDraft';
import type { DomainDefinition } from '../model/types';
import { catalog, useStore } from './store';
import { useRules } from './rules';
import { useLaws } from './laws';
import { blankInteraction, toDraftInteraction, type DraftInteraction } from '../engine/interactionDraft';

export const DOMAINS_KEY = 'enmajutsu.domains';
const MAX_FILE = 5_000_000;

/** `def.properties` holds only reused properties; `own` holds the ones this domain defines. */
export interface Draft { key: string; state: 'draft' | 'validated' | 'invalid'; def: DomainDefinition; own?: DraftProperty[]; ops?: DraftOperation[]; ix?: DraftInteraction[] }
interface Library { drafts: Draft[]; deprecated: string[] }
interface State extends Library {
  /** Diagnostics from the last check of each draft. Not saved. */
  problems: Record<string, Diagnostic[]>;
}

export const useDomains = create<State>()(() => ({ drafts: [], deprecated: [], problems: {} }));

const isProperty = (p: unknown): boolean => isRecord(p) && typeof p.mutable === 'boolean'
  && ['key', 'name', 'type', 'semantic', 'unit', 'scope', 'description', 'defaultText', 'minText', 'maxText'].every((k) => typeof p[k] === 'string');

const isExpr = (e: unknown): e is Expr => typeof e === 'number' || typeof e === 'string' || (Array.isArray(e) && typeof e[0] === 'string' && e.slice(1).every(isExpr));
const rows = (x: unknown, check: (r: Record<string, unknown>) => boolean) => Array.isArray(x) && x.every((r) => isRecord(r) && check(r));
const isOperation = (o: unknown): boolean => isRecord(o) && ['key', 'name', 'description'].every((k) => typeof o[k] === 'string')
  && rows(o.inputs, (r) => typeof r.name === 'string' && typeof r.source === 'string')
  && rows(o.values, (r) => typeof r.name === 'string' && isExpr(r.expr))
  && rows(o.conditions, (r) => typeof r.reason === 'string' && isExpr(r.expr))
  && rows(o.outputs, (r) => typeof r.target === 'string' && isExpr(r.expr))
  && [o.cost, o.stabilityCost].every((e) => e === undefined || isExpr(e));

const strings = (x: unknown) => Array.isArray(x) && x.every((s) => typeof s === 'string');
const isInteraction = (i: unknown): boolean => isOperation(i) && isRecord(i) && typeof i.priority === 'number' && typeof i.product === 'string'
  && [i.domains, i.elements, i.laws, i.operations].every(strings);

const isDraft = (x: unknown): x is Draft => {
  if (!isRecord(x) || typeof x.key !== 'string' || !['draft', 'validated', 'invalid'].includes(x.state as string) || !isRecord(x.def)) return false;
  const d = x.def;
  if (x.ops !== undefined && !(Array.isArray(x.ops) && x.ops.every(isOperation))) return false;
  if (x.ix !== undefined && !(Array.isArray(x.ix) && x.ix.every(isInteraction))) return false;
  if (x.own !== undefined && !(Array.isArray(x.own) && x.own.every(isProperty))) return false;
  return ['id', 'name', 'description', 'author'].every((k) => typeof d[k] === 'string') && Number.isInteger(d.version)
    && ['properties', 'operations', 'laws', 'compatibleDomains', 'interactions', 'tags'].every((k) => Array.isArray(d[k]));
};

/** Restores drafts, then saves every change. An unreadable save is set aside, not overwritten. */
export function startDomainLibrary(): void {
  try {
    const stored = localStorage.getItem(DOMAINS_KEY);
    if (stored !== null) {
      let data: unknown;
      try { data = JSON.parse(stored); } catch { data = null; }
      if (isRecord(data) && Array.isArray(data.drafts) && data.drafts.every(isDraft) && Array.isArray(data.deprecated)) {
        useDomains.setState({ drafts: data.drafts, deprecated: data.deprecated.filter((x) => typeof x === 'string') });
      } else {
        localStorage.setItem(`${DOMAINS_KEY}.unreadable`, stored);
        useStore.getState().notify('Your domain drafts could not be read, so a copy was set aside in this browser.');
      }
    }
  } catch { return; }
  useDomains.subscribe(({ drafts, deprecated }) => {
    try { localStorage.setItem(DOMAINS_KEY, JSON.stringify({ drafts, deprecated })); }
    catch { useStore.getState().notify('Domain drafts could not be saved in this browser.'); }
  });
}

const freshKey = () => {
  const used = new Set(useDomains.getState().drafts.map((d) => d.key));
  let n = 1;
  while (used.has(`draft-${n}`)) n++;
  return `draft-${n}`;
};
const add = (def: DomainDefinition, own: DraftProperty[] = [], ops: DraftOperation[] = [], ix: DraftInteraction[] = []): string => {
  const key = freshKey();
  useDomains.setState((s) => ({ drafts: [...s.drafts, { key, state: 'draft', def, own, ops, ix }] }));
  return key;
};
const find = (key: string) => useDomains.getState().drafts.find((d) => d.key === key);
const update = (key: string, patch: Partial<Draft>, problems: Diagnostic[] = []) => useDomains.setState((s) => ({
  drafts: s.drafts.map((d) => (d.key === key ? { ...d, ...patch } : d)), problems: { ...s.problems, [key]: problems },
}));

export const createDraft = (): string => add(newDomain());

/** Opens the existing draft of this domain if there is one. */
export function newVersionDraft(domainId: string): string {
  const open = useDomains.getState().drafts.find((d) => d.def.id === domainId && d.def.version > 1);
  if (open) return open.key;
  const def = nextVersion(catalog, catalog.domains.get(domainId)!);
  const mine = def.properties.flatMap((r) => {
    const p = catalog.properties.get(r.id, r.version);
    return p?.domain === domainId ? [p] : [];
  });
  const own = mine.map((p, i) => toDraftProperty(p, `p${i + 1}`));
  const sourceOf = (id: string) => {
    const found = own.find((p) => p.publishedId === id);
    return found ? `own:${found.key}` : `use:${id}`;
  };
  // Operations the editor did not write stay as references, untouched.
  const ops = def.operations.flatMap((r, i) => {
    const op = catalog.operations.get(r.id, r.version);
    const draft = op && toDraftOperation(op, `o${i + 1}`, sourceOf);
    return draft ? [{ ...draft, description: catalog.runes.get(r.id)?.description ?? '' }] : [];
  });
  const published = def.interactions.flatMap((x) => (x.version === undefined ? [] : catalog.interactions.get(x.id, x.version) ?? []));
  const ix = [...new Map(published.map((p) => [p.id, p])).values()].flatMap((p, i) => {
    const draft = toDraftInteraction(p, domainId, `i${i + 1}`, sourceOf);
    return draft ? [draft] : [];
  });
  return add({
    ...def,
    interactions: def.interactions.filter((x) => !ix.some((d) => d.publishedId === x.id)),
    properties: def.properties.filter((r) => !mine.some((p) => p.id === r.id)),
    operations: def.operations.filter((r) => !ops.some((o) => o.publishedId === r.id)),
  }, own, ops, ix);
}

export function addOperation(key: string): void {
  const ops = find(key)?.ops ?? [];
  let n = 1;
  while (ops.some((o) => o.key === `o${n}`)) n++;
  update(key, { state: 'draft', ops: [...ops, blankOperation(`o${n}`)] });
}

export function setOperation(key: string, next: DraftOperation): void {
  update(key, { state: 'draft', ops: (find(key)?.ops ?? []).map((o) => (o.key === next.key ? next : o)) });
}

export function removeOperation(key: string, operationKey: string): void {
  const removed = find(key)?.ops?.find((o) => o.key === operationKey);
  if (!removed) return;
  update(key, { state: 'draft', ops: find(key)!.ops!.filter((o) => o.key !== operationKey) });
  useStore.getState().notify('Operation removed', false, () => {
    const now = find(key)?.ops;
    if (now) update(key, { state: 'draft', ops: [...now, now.some((o) => o.key === operationKey) ? { ...removed, key: `o${Date.now()}` } : removed] });
  });
}

export function addInteraction(key: string): void {
  const ix = find(key)?.ix ?? [];
  let n = 1;
  while (ix.some((i) => i.key === `i${n}`)) n++;
  update(key, { state: 'draft', ix: [...ix, blankInteraction(`i${n}`)] });
}

export function setInteraction(key: string, next: DraftInteraction): void {
  update(key, { state: 'draft', ix: (find(key)?.ix ?? []).map((i) => (i.key === next.key ? next : i)) });
}

export function removeInteraction(key: string, interactionKey: string): void {
  const removed = find(key)?.ix?.find((i) => i.key === interactionKey);
  if (!removed) return;
  update(key, { state: 'draft', ix: find(key)!.ix!.filter((i) => i.key !== interactionKey) });
  useStore.getState().notify('Interaction removed', false, () => {
    const now = find(key)?.ix;
    if (now) update(key, { state: 'draft', ix: [...now, now.some((i) => i.key === interactionKey) ? { ...removed, key: `i${Date.now()}` } : removed] });
  });
}

export function addProperty(key: string): void {
  const own = find(key)?.own ?? [];
  let n = 1;
  while (own.some((p) => p.key === `p${n}`)) n++;
  update(key, { state: 'draft', own: [...own, blankProperty(`p${n}`)] });
}

export function editProperty(key: string, propertyKey: string, patch: Partial<DraftProperty>): void {
  const own = find(key)?.own ?? [];
  update(key, { state: 'draft', own: own.map((p) => (p.key === propertyKey ? { ...p, ...patch } : p)) });
}

export function removeProperty(key: string, propertyKey: string): void {
  const own = find(key)?.own ?? [];
  const index = own.findIndex((p) => p.key === propertyKey);
  if (index < 0) return;
  update(key, { state: 'draft', own: own.filter((p) => p.key !== propertyKey) });
  useStore.getState().notify('Property removed', false, () => {
    const now = find(key)?.own;
    if (!now) return;
    const back = { ...own[index]!, key: now.some((p) => p.key === propertyKey) ? `p${Date.now()}` : propertyKey };
    update(key, { state: 'draft', own: [...now.slice(0, index), back, ...now.slice(index)] });
  });
}

/** Any edit sends a checked draft back to Draft. A new domain's id follows its name until changed. */
export function editDraft(key: string, patch: Partial<DomainDefinition>): void {
  const draft = find(key);
  if (!draft) return;
  const follows = draft.def.version === 1 && patch.name !== undefined && draft.def.id === slugId(draft.def.name);
  update(key, { state: 'draft', def: { ...draft.def, ...patch, ...(follows ? { id: slugId(patch.name!) } : {}) } });
}

export function validateDraft(key: string): void {
  const draft = find(key);
  if (!draft) return;
  const problems = draftProblems(catalog, draft.def, draft.own, draft.ops, draft.ix);
  update(key, { state: problems.length ? 'invalid' : 'validated' }, problems);
}

/** Returns the published version, or nothing if the draft did not pass. */
export function activateDraft(key: string): DomainDefinition | undefined {
  const draft = find(key);
  if (!draft) return;
  const problems = activate(catalog, draft.def, draft.own, draft.ops, draft.ix);
  if (problems.length) { update(key, { state: 'invalid' }, problems); return; }
  useDomains.setState((s) => ({ drafts: s.drafts.filter((d) => d.key !== key) }));
  // Activating is the one explicit upgrade: the open project moves to this version's interactions.
  const made = catalog.domains.get(draft.def.id, draft.def.version)!;
  const mine = new Set(made.interactions.map((x) => x.id).concat(draft.def.interactions.map((x) => x.id)));
  useRules.setState(({ rules }) => ({ rules: { ...rules, interactions: rules.interactions?.filter((p) => !mine.has(p.id) && !p.id.startsWith(`${made.id}.`)) } }));
  useStore.getState().catalogChanged();
  useStore.getState().notify(`Activated ${draft.def.name}, version ${draft.def.version}`);
  return draft.def;
}

export function deleteDraft(key: string): void {
  const draft = find(key);
  if (!draft) return;
  useDomains.setState((s) => ({ drafts: s.drafts.filter((d) => d.key !== key) }));
  // The key may have been reused by the time Undo is pressed.
  useStore.getState().notify('Draft deleted', false, () => {
    useDomains.setState((s) => ({ drafts: [...s.drafts, find(draft.key) ? { ...draft, key: freshKey() } : draft] }));
  });
}

export function setDeprecated(def: DomainDefinition, deprecated: boolean): void {
  const mark = `${def.id}@${def.version}`;
  useDomains.setState((s) => ({ deprecated: deprecated ? [...s.deprecated, mark] : s.deprecated.filter((x) => x !== mark) }));
}

export function downloadDomain(def: DomainDefinition): void {
  const text = `${JSON.stringify(exportDomain(catalog, def.id, def.version, useLaws.getState().entries.map((e) => e.text)), null, 2)}\n`;
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  Object.assign(document.createElement('a'), { href: url, download: `${def.id}-v${def.version}.enmajutsu-domain.json` }).click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Returns the id of the first domain imported. */
export async function importDomainFile(file: File): Promise<string | undefined> {
  const { notify, catalogChanged } = useStore.getState();
  if (file.size > MAX_FILE) { notify('That file is too large to be a domain package.'); return; }
  const result = importDomains(catalog, await file.text());
  if (!result.ok) {
    const [first] = result.diagnostics;
    notify(`Could not import ${file.name}. ${first!.explanation} ${first!.remediation}`);
    return;
  }
  catalogChanged();
  // Imported laws arrive switched off and never replace one already here.
  const { entries } = useLaws.getState();
  const fresh = [...new Set(result.laws)].filter((text) => !entries.some((e) => e.text === text));
  if (fresh.length) useLaws.setState({ entries: [...entries, ...fresh.map((text) => ({ text, on: false }))] });
  notify(`Imported ${file.name}${fresh.length ? `. Added ${fresh.length} ${fresh.length === 1 ? 'law' : 'laws'}, switched off; review in Laws.` : ''}`);
  return result.domains[0]?.id;
}
