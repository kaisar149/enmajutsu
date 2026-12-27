import type { RuneDefinition } from '../model/types';

/** Versioned rune definitions. Old versions stay registered so old circles keep their meaning. */
export class RuneRegistry {
  private readonly defs = new Map<string, Map<number, RuneDefinition>>();

  constructor(initial: readonly RuneDefinition[] = []) {
    for (const def of initial) this.register(def);
  }

  register(def: RuneDefinition): void {
    const versions = this.defs.get(def.id) ?? new Map<number, RuneDefinition>();
    if (versions.has(def.version)) throw new Error(`Rune ${def.id}@${def.version} is already registered`);
    const portIds = new Set(def.ports.map((p) => p.id));
    if (portIds.size !== def.ports.length) throw new Error(`Rune ${def.id} has duplicate port ids`);
    versions.set(def.version, structuredClone(def));
    this.defs.set(def.id, versions);
  }

  /** A specific version, or the latest when none is given. */
  get(id: string, version?: number): RuneDefinition | undefined {
    const versions = this.defs.get(id);
    if (!versions) return undefined;
    return versions.get(version ?? Math.max(...versions.keys()));
  }

  /** Latest version of every rune, in registration order. */
  list(): RuneDefinition[] {
    return [...this.defs.keys()].map((id) => this.get(id)!);
  }
}
