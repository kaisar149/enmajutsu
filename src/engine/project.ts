/** The versioned project file (brief §18): validation, migration, save and load. */
import { definitionPackage, ref } from '../model/definitionSchema';
import { bool, fail, id, isRecord, isStorage, list, num, object, oneOf, text, version, SchemaError, type Check } from '../model/schema';
import type { DefinitionPackage, MagicCircle, Ref } from '../model/types';
import { parseLaw } from './laws/law';
import { lawVocabulary } from './laws/vocab';
import { BOUNDS } from './geometry';
import { connectionProblem } from './graph';
import type { Catalog } from './registry';

export const PROJECT_FORMAT = 'enmajutsu-project';
export const PROJECT_VERSION = 2;

export interface Project {
  format: typeof PROJECT_FORMAT;
  version: number;
  id: string;
  name: string;
  /** Every definition version the circles depend on. */
  uses: { domains: Ref[]; properties: Ref[]; operations: Ref[]; runes: Ref[] };
  /** Custom definitions, carried with the project. Built-ins are only referenced. */
  definitions: DefinitionPackage;
  circles: MagicCircle[];
  /** No profile means the file predates laws. */
  world: { profile?: string };
  laws: { text: string; on: boolean }[];
  // Experiments and discoveries gain schemas with their stages.
  experiments: never[];
  discoveries: never[];
}

/** `from` n turns a version n file into version n + 1. Add one whenever the format changes. */
export type Migration = (data: Record<string, unknown>) => Record<string, unknown>;
export const MIGRATIONS: Readonly<Record<number, Migration>> = {
  // Version 2 stores the world profile and laws. Version 1 had neither.
  1: (d) => ({ ...d, world: {}, laws: [] }),
};

export function migrate(data: unknown, migrations = MIGRATIONS, target = PROJECT_VERSION): Record<string, unknown> {
  if (!isRecord(data) || data.format !== PROJECT_FORMAT) return fail('', 'not an enMajutsu project');
  version(data.version, 'version');
  let out = structuredClone(data);
  if ((out.version as number) > target) fail('version', 'made by a newer enMajutsu than this one');
  for (let v = out.version as number; v < target; v++) {
    const step = migrations[v] ?? fail('version', `no migration from version ${v}`);
    out = { ...step(out), version: v + 1 };
  }
  return out;
}

const coordinate: Check = (v, p) => { num(v, p); if (Math.abs(v as number) > BOUNDS) fail(p, 'outside the drawing area'); };
const point = object({ x: coordinate, y: coordinate });
const between = (min: number, max: number, whole = false): Check => (v, p) => {
  num(v, p);
  if ((v as number) < min || (v as number) > max || (whole && !Number.isInteger(v))) fail(p, `expected ${whole ? 'a whole number' : 'a number'} from ${min} to ${max}`);
};
const radius = between(0, BOUNDS);
const SHAPES: Record<string, Record<string, Check>> = {
  ring: { radius },
  spokes: { count: between(1, 72, true), inner: radius, outer: radius, rotation: between(0, 360) },
  polygon: { sides: between(3, 24, true), radius, rotation: between(0, 360) },
  path: { points: list(point), closed: bool },
};
const shape: Check = (v, p) => {
  const kind = isRecord(v) && typeof v.kind === 'string' && Object.hasOwn(SHAPES, v.kind) ? v.kind : fail(p, 'unknown shape');
  object({ id, kind: text, ...SHAPES[kind] }, { hidden: bool })(v, p);
};
const anyRecord: Check = (v, p) => { if (!isRecord(v)) fail(p, 'expected an object'); };
const portType = oneOf('energy', 'signal', 'structural');
const circle = object({
  id, name: text, version,
  geometry: object({ shapes: list(shape) }),
  runes: list(object({
    id, definitionId: id, definitionVersion: version,
    position: object({ x: coordinate, y: coordinate, rotation: between(0, 360) }),
    configuration: anyRecord, enabled: bool,
  })),
  connections: list(object(
    { id, sourceNodeId: id, sourcePortId: id, targetNodeId: id, targetPortId: id, type: portType, enabled: bool },
    { configuration: object({}, { flowRate: num, delay: num }) },
  )),
  groups: list(object({ id, runeIds: list(id) })),
  settings: object({ simulationSpeed: num, containmentEnabled: bool }),
});
const none: Check = (v, p) => { if (!Array.isArray(v) || v.length) fail(p, 'not supported by this version'); };
const project = object({
  format: oneOf(PROJECT_FORMAT), version, id, name: text,
  uses: object({ domains: list(ref), properties: list(ref), operations: list(ref), runes: list(ref) }),
  definitions: definitionPackage,
  circles: list(circle),
  world: object({}, { profile: text }), laws: list(object({ text, on: bool })), experiments: none, discoveries: none,
});

const unique = (items: readonly { id: string }[], where: string) => {
  if (new Set(items.map((x) => x.id)).size !== items.length) fail(where, 'ids are repeated');
};

/** Checks what a schema cannot: that everything referred to exists and fits. */
function checkCircle(c: MagicCircle, catalog: Catalog): void {
  unique(c.geometry.shapes, 'shapes'); unique(c.runes, 'runes'); unique(c.connections, 'connections'); unique(c.groups, 'groups');
  for (const r of c.runes) {
    const def = catalog.runes.get(r.definitionId, r.definitionVersion) ?? fail(r.id, `needs ${r.definitionId}@${r.definitionVersion}, which is not available`);
    if (Object.keys(r.configuration).length !== def.properties.length) fail(r.id, 'settings do not match its definition');
    for (const p of def.properties) {
      const v = r.configuration[p.id];
      const inRange = typeof v !== 'number' || (v >= (p.minimum ?? -Infinity) && v <= (p.maximum ?? Infinity));
      if (!Object.hasOwn(r.configuration, p.id) || !isStorage(p.type, v) || !inRange) fail(`${r.id}.${p.id}`, 'missing, mistyped or out of range');
    }
  }
  let built: MagicCircle = { ...c, connections: [] };
  for (const link of c.connections) {
    const source = { nodeId: link.sourceNodeId, portId: link.sourcePortId };
    const problem = connectionProblem(built, catalog.runes, source, { nodeId: link.targetNodeId, portId: link.targetPortId });
    if (problem) fail(link.id, problem);
    built = { ...built, connections: [...built.connections, link] };
  }
  for (const g of c.groups) if (g.runeIds.some((x) => !c.runes.some((r) => r.id === x))) fail(g.id, 'groups a rune that does not exist');
}

function usedBy(circles: readonly MagicCircle[], catalog: Catalog): Project['uses'] {
  const found = { domains: new Map<string, Ref>(), properties: new Map<string, Ref>(), operations: new Map<string, Ref>(), runes: new Map<string, Ref>() };
  const note = (kind: keyof typeof found, { id, version }: Ref) => found[kind].set(`${id}@${version}`, { id, version });
  const domain = (name: string) => { const d = catalog.domains.get(name); if (d) note('domains', d); };
  for (const r of circles.flatMap((c) => c.runes)) {
    const def = catalog.runes.get(r.definitionId, r.definitionVersion)!;
    note('runes', def);
    for (const p of def.properties) { note('properties', p); domain(p.domain); }
    for (const o of def.operations) { note('operations', o); domain(catalog.operations.get(o.id, o.version)!.domain); }
  }
  const sorted = (m: Map<string, Ref>) => [...m.keys()].sort().map((k) => m.get(k)!);
  return { domains: sorted(found.domains), properties: sorted(found.properties), operations: sorted(found.operations), runes: sorted(found.runes) };
}

export function createProject(circles: MagicCircle[], catalog: Catalog, meta: { id: string; name: string }, rules: Pick<Project, 'world' | 'laws'> = { world: {}, laws: [] }): Project {
  return {
    format: PROJECT_FORMAT, version: PROJECT_VERSION, id: meta.id, name: meta.name,
    uses: usedBy(circles, catalog), definitions: catalog.customDefinitions(),
    circles, ...rules, experiments: [], discoveries: [],
  };
}

export const serialiseProject = (p: Project): string => `${JSON.stringify(p, null, 2)}\n`;

export type LoadResult = { ok: true; project: Project } | { ok: false; reason: string };

// A half-written law may be saved switched off; an enabled one must parse.
const parseLawSafely = (catalog: Catalog) => (l: { text: string; on: boolean }) => { if (l.on) parseLaw(l.text, lawVocabulary(catalog)); };

/**
 * Reads a project file and registers its definitions in `catalog`. Pass a scratch catalog to
 * check a file without side effects.
 */
export function loadProject(source: string, catalog: Catalog): LoadResult {
  try {
    const data = migrate(JSON.parse(source));
    project(data, '');
    const p = data as unknown as Project;
    catalog.load(p.definitions);
    for (const kind of ['domains', 'properties', 'operations', 'runes'] as const) {
      for (const u of p.uses[kind]) if (!catalog[kind].get(u.id, u.version)) fail('uses', `needs ${kind} ${u.id}@${u.version}, which is not available`);
    }
    p.laws.forEach(parseLawSafely(catalog));
    p.circles.forEach((c) => checkCircle(c, catalog));
    return { ok: true, project: p };
  } catch (e) {
    if (e instanceof SchemaError) return { ok: false, reason: e.message };
    if (e instanceof SyntaxError) return { ok: false, reason: 'The file is not valid JSON.' };
    return { ok: false, reason: e instanceof Error ? e.message : 'The file could not be read.' };
  }
}

/** Structured companion to loadProject; callers can render diagnostics without parsing prose. */
export function loadProjectDetailed(source: string, catalog: Catalog):
  | { ok: true; project: Project; diagnostics: [] }
  | { ok: false; reason: string; diagnostics: import('./diagnostics').Diagnostic[] } {
  const result = loadProject(source, catalog);
  if (result.ok) return { ...result, diagnostics: [] };
  // Keep the legacy reason for existing callers while exposing a stable code and next step.
  return { ...result, diagnostics: [importDiagnostic(result.reason)] };
}

function importDiagnostic(reason: string): import('./diagnostics').Diagnostic {
  // Kept local to avoid changing the long-standing LoadResult wire shape.
  const lower = reason.toLowerCase();
  const code = lower.includes('unknown') || lower.includes('not available') ? 'reference.unresolved'
    : lower.includes('newer') || lower.includes('migration') ? 'project.version_unsupported'
    : lower.includes('json') ? 'project.invalid_json' : 'project.validation_failed';
  return {
    code, severity: 'error', location: 'project', explanation: reason,
    remediation: code === 'reference.unresolved' ? 'Include or install the exact definition version referenced by this project.'
      : code === 'project.version_unsupported' ? 'Use a compatible app version or provide the required migration.'
      : code === 'project.invalid_json' ? 'Choose a complete, valid project JSON file.'
      : 'Correct the reported project or definition issue and try loading it again.',
  };
}
