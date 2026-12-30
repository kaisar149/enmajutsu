import { meaningProblem, SLOT_UNIT } from '../model/meaning';
import { fromError, type Diagnostic } from './diagnostics';
/** Versioned definition registries. Old versions stay registered so old circles keep their meaning. */
import { definitionPackage } from '../model/definitionSchema';
import { reactionProblem, type Reaction } from './interaction';
import { fail, isStorage } from '../model/schema';
import type {
  DefinitionPackage, DomainDefinition, OperationDefinition, PropertyDefinition, PropertyUse, Ref, RuneDefinition, RuneSource,
} from '../model/types';

/** JSON with sorted keys, to compare definitions regardless of key order. */
export const canonical = (value: unknown): string =>
  JSON.stringify(value, (_, v) => (v && typeof v === 'object' && !Array.isArray(v)
    ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
    : v));

export class Registry<T extends Ref> {
  private readonly defs = new Map<string, Map<number, T>>();
  private readonly kind: string;

  constructor(kind: string) { this.kind = kind; }

  register(def: T): void {
    const versions = this.defs.get(def.id) ?? new Map<number, T>();
    if (versions.has(def.version)) throw new Error(`${this.kind} ${def.id}@${def.version} is already registered`);
    versions.set(def.version, structuredClone(def));
    this.defs.set(def.id, versions);
  }

  /** A specific version, or the latest when none is given. */
  get(id: string, version?: number): T | undefined {
    const versions = this.defs.get(id);
    if (!versions) return undefined;
    return versions.get(version ?? Math.max(...versions.keys()));
  }

  /** Takes another registry's contents, so references already held to this one stay current. */
  adopt(other: Registry<T>): void {
    this.defs.clear();
    for (const [id, versions] of other.defs) this.defs.set(id, versions);
  }

  versions(id: string): number[] {
    return [...(this.defs.get(id)?.keys() ?? [])].sort((a, b) => a - b);
  }

  /** Latest version of every definition, in registration order. */
  list(): T[] {
    return [...this.defs.keys()].map((id) => this.get(id)!);
  }
}

export class RuneRegistry extends Registry<RuneDefinition> {
  constructor(initial: readonly RuneDefinition[] = []) {
    super('Rune');
    for (const def of initial) this.register(def);
  }

  override register(def: RuneDefinition): void {
    if (new Set(def.ports.map((p) => p.id)).size !== def.ports.length) throw new Error(`Rune ${def.id} has duplicate port ids`);
    if (new Set(def.properties.map((p) => p.id)).size !== def.properties.length) throw new Error(`Rune ${def.id} has duplicate properties`);
    super.register(def);
  }
}

const KINDS = ['domains', 'properties', 'operations', 'runes', 'interactions'] as const;
export const emptyPackage = (): DefinitionPackage => ({ domains: [], properties: [], operations: [], runes: [], interactions: [] });

/** The registries, filled only from definition packages. */
export class Catalog {
  domains = new Registry<DomainDefinition>('Domain');
  properties = new Registry<PropertyDefinition>('Property');
  operations = new Registry<OperationDefinition>('Operation');
  runes = new RuneRegistry();
  interactions = new Registry<Reaction>('Interaction');
  private builtIn = emptyPackage();
  private custom = emptyPackage();

  constructor(builtIns: readonly unknown[] = []) {
    for (const pack of builtIns) this.add(pack, this.builtIn);
  }

  /** Validates and registers a package. Either all of it is accepted or none of it is. */
  load(pack: unknown): void {
    // Preflight against a complete scratch catalog. No live registry is touched unless
    // validation and every registration (including rune-specific checks) succeeds.
    const staged = new Catalog(this.builtIn ? [this.builtIn] : []);
    staged.add(this.custom, staged.custom);
    staged.add(pack, staged.custom);
    this.domains.adopt(staged.domains);
    this.properties.adopt(staged.properties);
    this.operations.adopt(staged.operations);
    this.runes.adopt(staged.runes);
    this.interactions.adopt(staged.interactions);
    this.custom = staged.custom;
  }

  /** A separate catalog with the same contents, for trying something out. */
  fork(): Catalog {
    const copy = new Catalog([this.builtIn]);
    copy.load(this.custom);
    return copy;
  }

  loadDetailed(pack: unknown): { ok: true } | { ok: false; diagnostics: Diagnostic[] } {
    try { this.load(pack); return { ok: true }; }
    catch (error) { return { ok: false, diagnostics: [fromError(error, 'definitions')] }; }
  }

  /** Everything loaded beyond the built-ins, as a project stores it. */
  customDefinitions(): DefinitionPackage {
    return structuredClone(this.custom);
  }

  builtInDefinitions(): DefinitionPackage {
    return structuredClone(this.builtIn);
  }

  private add(input: unknown, record: DefinitionPackage): void {
    definitionPackage(input, '');
    const pack = structuredClone(input) as DefinitionPackage;

    // Identical redefinitions are skipped; a changed definition needs a new version.
    const fresh = emptyPackage();
    for (const kind of KINDS) {
      const seen = new Map<string, string>(
        [...this.builtIn[kind] ?? [], ...this.custom[kind] ?? []].map((d) => [`${d.id}@${d.version}`, canonical(d)]),
      );
      for (const def of pack[kind] ?? []) {
        const key = `${def.id}@${def.version}`;
        const existing = seen.get(key);
        if (existing === undefined) { seen.set(key, canonical(def)); (fresh[kind] as Ref[]).push(def); }
        else if (existing !== canonical(def)) fail(`${kind} ${key}`, 'differs from the definition already loaded; give it a new version');
      }
    }

    this.check(fresh);
    fresh.domains.forEach((d) => this.domains.register(d));
    fresh.properties.forEach((d) => this.properties.register(d));
    fresh.operations.forEach((d) => this.operations.register(d));
    fresh.runes.forEach((d) => this.runes.register(this.resolve(d, fresh)));
    fresh.interactions!.forEach((d) => this.interactions.register(d));
    for (const kind of KINDS) ((record[kind] ??= []) as Ref[]).push(...fresh[kind] ?? []);
  }

  private checkInteraction(i: Reaction, fresh: DefinitionPackage, domainIds: Set<string>): void {
    const where = `interaction ${i.id}`;
    const invalid = reactionProblem(i);
    if (invalid) fail(where, invalid);
    for (const d of i.domains ?? []) if (!domainIds.has(d)) fail(where, `unknown domain ${d}`);
    const properties = (i.requires ?? []).map((r) => this.property(r, fresh, where));
    for (const p of properties) if (p.type !== 'number' || (p.scope==='rune' && i.steps.some(s=>'write' in s && s.write===p.id))) fail(where, `${p.name} must be a number property`);
    const meanings = Object.fromEntries(properties.map((p) => [p.id, p.semantic]));
    const units = Object.fromEntries(properties.flatMap((p) => (p.unit === undefined ? [] : [[p.id, p.unit]])));
    const programs = (i.operations ?? []).map((r) => {
      const op = fresh.operations.find((o) => o.id === r.id && o.version === r.version) ?? this.operations.get(r.id, r.version)
        ?? fail(where, `unknown operation ${r.id}@${r.version}`);
      const b = op.behaviour;
      if (!b?.steps || op.requiredProperties.length || b.source !== undefined || b.capacity !== undefined || b.fire !== undefined || b.discharge) {
        fail(where, `${op.name} cannot run inside an interaction: it must only transform energy and read no rune properties`);
      }
      return b!.steps!;
    });
    for (const steps of [...programs, i.steps]) {
      const why = meaningProblem(steps, [], meanings, units);
      if (why) fail(where, why);
    }
  }

  private property(use: Ref, fresh: DefinitionPackage, where: string): PropertyDefinition {
    return fresh.properties.find((p) => p.id === use.id && p.version === use.version)
      ?? this.properties.get(use.id, use.version)
      ?? fail(where, `unknown property ${use.id}@${use.version}`);
  }

  private resolve(rune: RuneSource, fresh: DefinitionPackage): RuneDefinition {
    const properties = rune.properties.map((use: PropertyUse) => {
      const merged = { ...this.property(use, fresh, `rune ${rune.id}`), ...use };
      checkDefault(merged, `rune ${rune.id}.${use.id}`);
      return merged;
    });
    return { ...rune, properties };
  }

  /** Every reference must resolve before anything is registered. */
  private check(fresh: DefinitionPackage): void {
    const domainIds = new Set([...this.domains.list(), ...fresh.domains].map((d) => d.id));
    const operation = (r: Ref) => fresh.operations.some((o) => o.id === r.id && o.version === r.version) || !!this.operations.get(r.id, r.version);
    const needDomain = (id: string, where: string) => { if (!domainIds.has(id)) fail(where, `unknown domain ${id}`); };
    const needOperation = (r: Ref, where: string) => { if (!operation(r)) fail(where, `unknown operation ${r.id}@${r.version}`); };

    for (const p of fresh.properties) {
      needDomain(p.domain, `property ${p.id}`);
      checkDefault(p, `property ${p.id}`);
      if (p.type === 'number' && p.unit === undefined) fail(`property ${p.id}`, 'a number needs a unit; use "1" if it has none');
    }
    for (const o of fresh.operations) {
      needDomain(o.domain, `operation ${o.id}`);
      [...o.requiredProperties, ...o.modifiedProperties].forEach((r) => this.property(r, fresh, `operation ${o.id}`));
    }
    for (const d of fresh.domains) {
      d.properties.forEach((r) => this.property(r, fresh, `domain ${d.id}`));
      d.operations.forEach((r) => needOperation(r, `domain ${d.id}`));
      d.compatibleDomains.forEach((x) => needDomain(x, `domain ${d.id}`));
      d.interactions.forEach((x) => needDomain(x.withDomain, `domain ${d.id}`));
    }
    for (const i of fresh.interactions!) this.checkInteraction(i, fresh, domainIds);
    for (const d of fresh.domains) {
      for (const x of d.interactions) {
        if (x.version !== undefined && !this.interactions.get(x.id, x.version) && !fresh.interactions!.some((i) => i.id === x.id && i.version === x.version)) {
          fail(`domain ${d.id}`, `unknown interaction ${x.id}@${x.version}`);
        }
      }
    }
    const scratch = new RuneRegistry();
    for (const r of fresh.runes) {
      r.operations.forEach((o) => needOperation(o, `rune ${r.id}`));
      for (const o of r.operations) {
        const op = (fresh.operations.find((x) => x.id === o.id && x.version === o.version) ?? this.operations.get(o.id, o.version))!;
        const meanings: Record<string, string> = {}, units: Record<string, string> = {};
        for (const need of op.behaviour ? op.requiredProperties : []) {
          const use = r.properties.find((p) => p.id === need.id);
          if (!use || this.property(use, fresh, `rune ${r.id}`).type !== 'number') fail(`rune ${r.id}`, `${o.id} needs a number property called ${need.id}`);
          const property = this.property(use!, fresh, `rune ${r.id}`);
          if (property.scope === 'rune' && op.behaviour?.steps?.some(s=>'write' in s && s.write===need.id)) fail(`rune ${r.id}`, `${o.id} cannot read ${need.id}, which belongs to the ${property.scope}`);
          meanings[need.id] = property.semantic;
          if (property.unit !== undefined) units[need.id] = property.unit;
        }
        const b = op.behaviour;
        const problem = b && meaningProblem(b.steps ?? [], [b.source, b.capacity, b.report, b.fire], meanings, units, [SLOT_UNIT.source, SLOT_UNIT.capacity]);
        if (problem) fail(`rune ${r.id}`, `${o.id}: ${problem}`);
      }
      scratch.register(this.resolve(r, fresh));
    }
  }
}

function checkDefault(p: PropertyDefinition, where: string): void {
  if (!isStorage(p.type, p.defaultValue)) fail(where, `default value is not a ${p.type}`);
  if (typeof p.defaultValue === 'number' && (p.defaultValue < (p.minimum ?? -Infinity) || p.defaultValue > (p.maximum ?? Infinity))) {
    fail(where, 'default value is outside its range');
  }
}
