/**
 * Domain identity and lifecycle (roadmap 8.1). A draft is editable and unknown to the registries.
 * Activating it registers an immutable version. Deprecation is a mark beside a version, never a
 * change to it.
 */
import { parseLaw } from './laws/law';
import { lawVocabulary } from './laws/vocab';
import { definitionPackage, ref } from '../model/definitionSchema';
import { fail, id, list, object, oneOf, text, version } from '../model/schema';
import type { DefinitionPackage, DomainDefinition, Ref } from '../model/types';
import { resolveDependencies, type DependencyManifest } from './dependencies';
import { diagnostic, fromError, type Diagnostic } from './diagnostics';
import { buildProperties, type DraftProperty } from './propertyDraft';
import { buildOperations, type DraftOperation } from './operationDraft';
import { canonical, type Catalog } from './registry';

export const DEFAULT_COLOUR = '#8dd0c4';
/** Written by the Expression lab, so the workshop does not version it. */
const MANAGED = 'user';
const KINDS = ['domains', 'properties', 'operations', 'runes'] as const;
import { buildInteractions, type DraftInteraction } from './interactionDraft';

export const isBuiltIn = (catalog: Catalog, domainId: string): boolean =>
  catalog.builtInDefinitions().domains.some((d) => d.id === domainId);
export const isEditable = (catalog: Catalog, domainId: string): boolean =>
  domainId !== MANAGED && !isBuiltIn(catalog, domainId);

export const slugId = (name: string): string =>
  name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);

export const newDomain = (): DomainDefinition => ({
  id: '', version: 1, name: '', description: '', properties: [], operations: [], laws: [],
  compatibleDomains: [], interactions: [], tags: [], author: '', colour: DEFAULT_COLOUR,
});

export const nextVersion = (catalog: Catalog, latest: DomainDefinition): DomainDefinition =>
  ({ ...structuredClone(latest), version: Math.max(...catalog.domains.versions(latest.id)) + 1 });

/** Every problem that stops a draft from being activated. Changes nothing. */
export function draftProblems(
  catalog: Catalog, draft: DomainDefinition, own: readonly DraftProperty[] = [], ops: readonly DraftOperation[] = [], ix: readonly DraftInteraction[] = [],
): Diagnostic[] {
  const problems: Diagnostic[] = [];
  const add = (field: string, explanation: string, remediation: string) =>
    problems.push(diagnostic(`domain.${field}`, field, explanation, remediation));
  if (!draft.name.trim()) add('name', 'The domain has no name.', 'Give it a name.');
  try { id(draft.id, 'id'); } catch { add('id', 'The id is missing or has characters that are not allowed.', 'Use lower case letters, digits, dot, underscore or hyphen.'); }
  if (!isEditable(catalog, draft.id)) add('id', `The id ${draft.id} is reserved by enMajutsu.`, 'Choose another id.');
  else {
    const expected = Math.max(0, ...catalog.domains.versions(draft.id)) + 1;
    if (draft.version !== expected) {
      if (draft.version === 1) add('id', `A domain with the id ${draft.id} already exists.`, 'Choose another id, or make a new version of that domain.');
      else add('version', `Version ${draft.version} is out of date; the next version is ${expected}.`, 'Delete this draft and make a new version.');
    }
  }
  const built = buildDraft(catalog, draft, own, ops, ix);
  problems.push(...built.problems);
  if (problems.length) return problems;
  const trial = catalog.fork().loadDetailed(built.pack);
  return trial.ok ? [] : trial.diagnostics;
}

/** The package a draft would publish, and what is wrong with its parts. */
export function buildDraft(catalog: Catalog, draft: DomainDefinition, own: readonly DraftProperty[], ops: readonly DraftOperation[], ix: readonly DraftInteraction[] = []) {
  const properties = buildProperties(catalog, draft, own);
  const ownIds = Object.fromEntries(Object.entries(properties.outcome).map(([k, v]) => [k, v.id]));
  const operations = buildOperations(catalog, properties.domain, ops, properties.fresh, ownIds);
  const interactions = buildInteractions(catalog, operations.domain, ix, properties.fresh, ownIds, operations.operations);
  return {
    problems: [...properties.problems, ...operations.problems, ...interactions.problems],
    pack: {
      domains: [interactions.domain], properties: properties.fresh, operations: operations.operations, runes: operations.runes,
      ...(interactions.fresh.length ? { interactions: interactions.fresh } : {}),
    },
  };
}

export function activate(
  catalog: Catalog, draft: DomainDefinition, own: readonly DraftProperty[] = [], ops: readonly DraftOperation[] = [], ix: readonly DraftInteraction[] = [],
): Diagnostic[] {
  const problems = draftProblems(catalog, draft, own, ops, ix);
  if (problems.length) return problems;
  const loaded = catalog.loadDetailed(buildDraft(catalog, draft, own, ops, ix).pack);
  return loaded.ok ? [] : loaded.diagnostics;
}

export interface DomainPackage extends DependencyManifest {
  definitions: DefinitionPackage;
  /** The author's laws that concern these domains, as written. */
  laws?: string[];
}

const key = (r: Ref) => `${r.id}@${r.version}`;

/** One domain version with every custom definition it needs, and the built-ins it expects. */
export function exportDomain(catalog: Catalog, domainId: string, domainVersion: number, laws: readonly string[] = []): DomainPackage {
  const custom = catalog.customDefinitions(), builtIn = catalog.builtInDefinitions();
  const root = custom.domains.find((d) => d.id === domainId && d.version === domainVersion)
    ?? fail(domainId, 'only domains you made or imported can be exported');
  const chosen = { domains: new Set([key(root)]), properties: new Set<string>(), operations: new Set<string>(), runes: new Set<string>() };
  const interactions = new Set<string>();
  const needs: DependencyManifest['dependencies'] = { domains: [], properties: [], operations: [], runes: [] };
  const want = (kind: (typeof KINDS)[number], r: Ref) => {
    if (custom[kind].some((d) => key(d) === key(r))) chosen[kind].add(key(r));
    else if (builtIn[kind].some((d) => key(d) === key(r)) && !needs[kind].some((d) => key(d) === key(r))) needs[kind].push({ id: r.id, version: r.version });
  };
  const wantDomain = (name: string) => {
    if (name === domainId) return;
    const found = catalog.domains.get(name);
    if (found) want('domains', found);
  };
  custom.properties.filter((p) => p.domain === domainId).forEach((p) => want('properties', p));
  custom.operations.filter((o) => o.domain === domainId).forEach((o) => want('operations', o));
  const total = () => KINDS.reduce((n, k) => n + chosen[k].size + needs[k].length, interactions.size);
  let before = -1;
  while (before !== total()) {
    before = total();
    for (const r of custom.runes) {
      if (r.operations.some((o) => chosen.operations.has(key(o)))) chosen.runes.add(key(r));
      if (!chosen.runes.has(key(r))) continue;
      r.properties.forEach((p) => want('properties', p));
      r.operations.forEach((o) => want('operations', o));
    }
    for (const o of custom.operations.filter((x) => chosen.operations.has(key(x)))) {
      [...o.requiredProperties, ...o.modifiedProperties].forEach((p) => want('properties', p));
      wantDomain(o.domain);
    }
    custom.properties.filter((p) => chosen.properties.has(key(p))).forEach((p) => wantDomain(p.domain));
    for (const d of custom.domains.filter((x) => chosen.domains.has(key(x)))) {
      d.properties.forEach((p) => want('properties', p));
      d.operations.forEach((o) => want('operations', o));
      d.compatibleDomains.forEach(wantDomain);
      d.interactions.forEach((i) => wantDomain(i.withDomain));
      for (const x of d.interactions) {
        const found = custom.interactions?.find((i) => i.id === x.id && i.version === x.version);
        if (!found) continue;
        interactions.add(key(found));
        found.requires?.forEach((p) => want('properties', p));
        found.operations?.forEach((o) => want('operations', o));
      }
    }
  }
  const pick = <T extends Ref>(all: T[], kind: (typeof KINDS)[number]) => all.filter((d) => chosen[kind].has(key(d)));
  const required = new Set((custom.interactions ?? []).filter((i) => interactions.has(key(i))).flatMap((i) => i.laws ?? []));
  const vocab = lawVocabulary(catalog);
  const associated = [...new Set(laws)].filter((source) => {
    try { const law = parseLaw(source, vocab); return law.domains.includes(domainId) || required.has(law.name); } catch { return false; }
  });
  return {
    ...(associated.length ? { laws: associated } : {}),
    format: 'enmajutsu-package', version: 1, id: `${domainId}@${domainVersion}`, dependencies: needs,
    definitions: {
      domains: pick(custom.domains, 'domains'), properties: pick(custom.properties, 'properties'),
      operations: pick(custom.operations, 'operations'), runes: pick(custom.runes, 'runes'),
      ...(interactions.size ? { interactions: custom.interactions!.filter((i) => interactions.has(key(i))) } : {}),
    },
  };
}

const packageShape = object({
  format: oneOf('enmajutsu-package'), version, id: (v, p) => { if (typeof v !== 'string') fail(p, 'expected text'); },
  dependencies: object({ domains: list(ref), properties: list(ref), operations: list(ref), runes: list(ref) }),
  definitions: definitionPackage,
}, { laws: list(text) });

/** References the package neither carries nor declares. Installed definitions must not fill them in silently. */
function undeclared(pack: DomainPackage): string[] {
  const d = pack.definitions;
  const has = (kind: (typeof KINDS)[number], r: Ref) => [...d[kind], ...pack.dependencies[kind]].some((x) => key(x) === key(r));
  const domain = (id: string) => [...d.domains, ...pack.dependencies.domains].some((x) => x.id === id);
  const out = new Set<string>();
  const need = (kind: 'properties' | 'operations', r: Ref) => { if (!has(kind, r)) out.add(`${kind} ${key(r)}`); };
  const needDomain = (id: string) => { if (!domain(id)) out.add(`domain ${id}`); };
  for (const x of d.domains) {
    x.properties.forEach((r) => need('properties', r));
    x.operations.forEach((r) => need('operations', r));
    x.compatibleDomains.forEach(needDomain);
    for (const i of x.interactions) {
      needDomain(i.withDomain);
      if (i.version !== undefined && !d.interactions?.some((y) => y.id === i.id && y.version === i.version)) out.add(`interaction ${i.id}@${i.version}`);
    }
  }
  for (const r of d.runes) { r.properties.forEach((p) => need('properties', p)); r.operations.forEach((o) => need('operations', o)); }
  for (const o of d.operations) [...o.requiredProperties, ...o.modifiedProperties].forEach((p) => need('properties', p));
  for (const i of d.interactions ?? []) {
    i.domains?.forEach(needDomain);
    i.requires?.forEach((p) => need('properties', p));
    i.operations?.forEach((o) => need('operations', o));
  }
  return [...out];
}

/** Every definition that shares an id and version with an installed one but says something else. */
function conflicting(catalog: Catalog, pack: DefinitionPackage): string[] {
  const custom = catalog.customDefinitions(), builtIn = catalog.builtInDefinitions();
  return ([...KINDS, 'interactions'] as const).flatMap((kind) => (pack[kind] ?? []).flatMap((d) => {
    const installed = [...builtIn[kind] ?? [], ...custom[kind] ?? []].find((x) => key(x) === key(d));
    return installed && canonical(installed) !== canonical(d) ? [`${key(d)}`] : [];
  }));
}

type Imported = { ok: true; domains: DomainDefinition[]; laws: string[] } | { ok: false; diagnostics: Diagnostic[] };

/** Registers a domain package. Either all of it is accepted or the registries are untouched. */
export function importDomains(catalog: Catalog, source: string): Imported {
  const refuse = (...diagnostics: Diagnostic[]): Imported => ({ ok: false, diagnostics });
  let pack: DomainPackage;
  try {
    const data: unknown = JSON.parse(source);
    packageShape(data, '');
    pack = data as DomainPackage;
    if (pack.version !== 1) return refuse(diagnostic('package.version_unsupported', 'version', 'This package was made by a newer enMajutsu.', 'Update the app, then import it again.'));
  } catch (error) {
    return refuse(error instanceof SyntaxError
      ? diagnostic('package.invalid_json', 'package', 'The file is not valid JSON.', 'Choose a complete domain package.')
      : fromError(error, 'package'));
  }
  const missing = resolveDependencies(pack, catalog);
  if (missing.length) return refuse(...missing);
  const builtIn = catalog.builtInDefinitions();
  for (const kind of KINDS) {
    const clash = pack.definitions[kind].find((d) => builtIn[kind].some((b) => b.id === d.id));
    if (clash) return refuse(diagnostic('package.reserved_id', `definitions.${kind}`, `The package redefines the built-in ${clash.id}.`, 'Give that definition another id.', clash));
  }
  const clashes = conflicting(catalog, pack.definitions);
  if (clashes.length) return refuse(diagnostic('package.version_conflict', 'definitions', `Installed definitions differ from the package's: ${[...new Set(clashes)].join(', ')}.`, 'Ask the author to publish them as a new version. Nothing was imported.'));
  const gaps = undeclared(pack);
  if (gaps.length) return refuse(diagnostic('package.undeclared_dependency', 'dependencies', `The package uses ${gaps.join(', ')} without carrying or declaring it.`, 'Export the package again.'));
  // Try everything on a copy first, so a bad law cannot leave the definitions behind.
  const trial = catalog.fork();
  const tried = trial.loadDetailed(pack.definitions);
  if (!tried.ok) return refuse(...tried.diagnostics);
  const laws = pack.laws ?? [];
  try {
    const vocab = lawVocabulary(trial);
    laws.forEach((source) => parseLaw(source, vocab));
  } catch (error) {
    return refuse(diagnostic('package.invalid_law', 'laws', `A law in the package cannot be read. ${(error as Error).message}`, 'Ask the author to correct it and export again.'));
  }
  const loaded = catalog.loadDetailed(pack.definitions);
  return loaded.ok ? { ok: true, domains: pack.definitions.domains, laws } : refuse(...loaded.diagnostics);
}
