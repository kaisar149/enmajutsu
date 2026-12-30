/** The versioned project file (brief §18): validation, migration, save and load. */
// The built-in rules as they stood for version 2 files. Frozen: never edit them to match newer built-ins.
import rulesV1 from '../model/definitions/rules-v1.json';
import { UNIT_PATTERN, UNKNOWN_UNIT } from '../model/units';
import { definitionPackage, ref } from '../model/definitionSchema';
import { bool, fail, id, isRecord, isStorage, list, num, object, oneOf, text, version, type Check } from '../model/schema';
import type { DefinitionPackage, MagicCircle, Ref } from '../model/types';
import { reactionProblem, type Reaction } from './interaction';
import { currentRules, pinned, type Rules } from './rules';
import { diagnostic, fromError, type Diagnostic } from './diagnostics';

import { checkedLaw } from './laws/vocab';
import { BOUNDS } from './geometry';
import { connectionProblem } from './graph';
import { Catalog } from './registry';

export const PROJECT_FORMAT = 'enmajutsu-project';
export const PROJECT_VERSION = 6;

export interface Experiment {
  name: string; snapshot: string; seed: number; ticks: number; rate: number;
  builtins?: DefinitionPackage; initialRate?: number; adjustments?: {tick:number;rate:number}[];
  triggers: number[]; checkpoints: number[]; history: string; result: string;
}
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
  /** Built-in behaviour as it was when saved, so later releases of the app cannot change it. */
  rules: Rules;
  // Experiments and discoveries gain schemas with their stages.
  experiments: Experiment[];
  discoveries: never[];
}

/** `from` n turns a version n file into version n + 1. Add one whenever the format changes. */
export type Migration = (data: Record<string, unknown>) => Record<string, unknown>;
export const MIGRATIONS: Readonly<Record<number, Migration>> = {
  // Version 2 stores the world profile and laws. Version 1 had neither.
  1: (d) => ({ ...d, world: {}, laws: [] }),
  // Version 3 pins built-in rules, and custom definitions must state scope and unit.
  2: (d) => ({ ...d, rules: structuredClone(rulesV1), definitions: isRecord(d.definitions) ? withScopeAndUnit(d.definitions) : d.definitions }),
  // Version 4 allows a domain to carry a colour. Older files need no change.
  3: (d) => d,
  // Version 5 allows authored interactions and pins them. Older files have none.
  4: (d) => d,
  5: (d) => d,
};

function withScopeAndUnit(definitions: Record<string, unknown>): Record<string, unknown> {
  if (!Array.isArray(definitions.properties)) return definitions;
  const upgrade = (p: Record<string, unknown>) => {
    const readable = typeof p.unit === 'string' && UNIT_PATTERN.test(p.unit);
    const { unit, ...rest } = p;
    return { scope: 'rune', ...rest, ...(readable ? { unit } : p.type === 'number' || unit !== undefined ? { unit: UNKNOWN_UNIT } : {}) };
  };
  return { ...definitions, properties: definitions.properties.map((p: unknown) => (isRecord(p) ? upgrade(p) : p)) };
}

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
const reactionShape = object({ id, version, name: text, priority: num, participants: list(id), product: id, steps: (v, path) => { if (!Array.isArray(v)) fail(path, 'expected a list'); } });
const reaction: Check = (v, path) => {
  reactionShape(v, path);
  const problem = reactionProblem(v as Reaction);
  if (problem) fail(path, problem);
};
const none: Check = (v, p) => { if (!Array.isArray(v) || v.length) fail(p, 'not supported by this version'); };
const project = object({
  format: oneOf(PROJECT_FORMAT), version, id, name: text,
  uses: object({ domains: list(ref), properties: list(ref), operations: list(ref), runes: list(ref) }),
  definitions: definitionPackage,
  circles: list(circle),
  world: object({}, { profile: text }), laws: list(object({ text, on: bool })), rules: object({ laws: list(text), reactions: list(reaction), properties: list(ref) }, { interactions: list(ref) }), experiments: list(object({ name: text, snapshot: text, seed: num, ticks: num, rate: num, triggers: list(num), checkpoints: list(num), history: text, result: text },{builtins:definitionPackage,initialRate:num,adjustments:list(object({tick:num,rate:num}))})), discoveries: none,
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

export function createProject(circles: MagicCircle[], catalog: Catalog, meta: { id: string; name: string }, rules: Pick<Project, 'world' | 'laws'> & { rules?: Rules } = { world: {}, laws: [] }): Project {
  return {
    format: PROJECT_FORMAT, version: PROJECT_VERSION, id: meta.id, name: meta.name,
    uses: usedBy(circles, catalog), definitions: catalog.customDefinitions(),
    circles, world: rules.world, laws: rules.laws, rules: rules.rules ? pinned(rules.rules, catalog) : currentRules(catalog),
    experiments: [], discoveries: [],
  };
}

export const serialiseProject = (p: Project): string => `${JSON.stringify(p, null, 2)}\n`;

export type LoadResult = { ok: true; project: Project } | { ok: false; reason: string };
type DetailedResult = { ok: true; project: Project; diagnostics: [] } | { ok: false; reason: string; diagnostics: Diagnostic[] };

/**
 * Reads a project file. Everything is checked against a copy of `catalog` first; the file's
 * definitions are registered only if all of it is acceptable.
 */
export function loadProjectDetailed(source: string, catalog: Catalog): DetailedResult {
  try {
    const data = migrate(JSON.parse(source));
    project(data, '');
    const p = data as unknown as Project;
    for (const e of p.experiments) {
      if ((e.initialRate??1)<0 || (e.initialRate??1)>10 || (e.adjustments?.length??0)>128 ||
          e.adjustments?.some(a=>!Number.isInteger(a.tick)||a.tick<0||a.tick>e.ticks||a.rate<0||a.rate>10) ||
          ![e.seed,e.ticks,...e.triggers,...e.checkpoints].every(Number.isSafeInteger) ||
          e.seed < 0 || e.seed > 4294967295 || e.ticks < 1 || e.ticks > 3600 ||
          e.rate < 0 || e.rate > 10 || e.triggers.length > 128 ||
          [...e.triggers,...e.checkpoints].some(t => t < 0 || t > e.ticks))
        fail('experiments', 'Invalid experiment settings');
      const snapshot = JSON.parse(e.snapshot);
      if (!Array.isArray(snapshot.experiments) || snapshot.experiments.length || snapshot.circles?.length !== 1)
        fail('experiments', 'Expected a single circle snapshot');
      const checked = loadProjectDetailed(e.snapshot, e.builtins ? new Catalog([e.builtins]) : catalog.fork());
      if (!checked.ok) fail('experiments', checked.reason);
      if (!Array.isArray(JSON.parse(e.history))) fail('experiments','Invalid event history');
    }
    const scratch = catalog.fork();
    scratch.load(p.definitions);
    for (const kind of ['domains', 'properties', 'operations', 'runes'] as const) {
      for (const u of p.uses[kind]) if (!scratch[kind].get(u.id, u.version)) fail('uses', `needs ${kind} ${u.id}@${u.version}, which is not available`);
    }
    for (const u of p.rules.properties) if (!scratch.properties.get(u.id, u.version)) fail('rules', `needs property ${u.id}@${u.version}, which is not available`);
    for (const u of p.rules.interactions ?? []) if (!scratch.interactions.get(u.id, u.version)) fail('rules', `needs interaction ${u.id}@${u.version}, which is not available`);

    p.rules.laws.forEach((t) => checkedLaw(t,scratch,p.rules.properties));
    // A half-written law may be saved switched off; an enabled one must parse.
    p.laws.forEach((l) => { if (l.on) checkedLaw(l.text,scratch,p.rules.properties); });
    p.circles.forEach((c) => checkCircle(c, scratch));
    catalog.load(p.definitions);
    return { ok: true, project: p, diagnostics: [] };
  } catch (e) {
    const error = e instanceof SyntaxError ? diagnostic('project.invalid_json', 'project', 'The file is not valid JSON.', 'Choose a complete, valid project file.')
      : fromError(e);
    return { ok: false, reason: error.explanation, diagnostics: [error] };
  }
}

export function loadProject(source: string, catalog: Catalog): LoadResult {
  const result = loadProjectDetailed(source, catalog);
  return result.ok ? { ok: true, project: result.project } : { ok: false, reason: result.reason };
}
