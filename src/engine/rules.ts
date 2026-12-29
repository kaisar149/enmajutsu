/** The built-in laws and reactions a project runs under, and the property versions its laws read. */
import domainLaws from '../model/definitions/laws.json';
import reactions from '../model/definitions/interactions.json';
import type { Ref } from '../model/types';
import type { Reaction } from './interaction';
import { lawVocabulary } from './laws/vocab';
import type { Catalog } from './registry';
import { byCode } from './sim/packet';
import type { Step } from '../model/program';

export interface Rules { laws: string[]; reactions: Reaction[]; properties: Ref[]; interactions?: Ref[] }

/** Adds a pin for every property that has none, without moving existing pins. */
export function pinned(rules: Rules, catalog: Catalog): Rules {
  const ids = Object.keys(lawVocabulary(catalog)).sort();
  const properties = ids.map((id) => rules.properties.find((p) => p.id === id) ?? { id, version: catalog.properties.get(id)!.version });
  const interactions = activeRefs(catalog).map((r) => rules.interactions?.find((p) => p.id === r.id) ?? r);
  return { ...rules, properties, ...(interactions.length ? { interactions } : {}) };
}

/** The interactions each domain's newest version publishes, in a stable order. */
function activeRefs(catalog: Catalog): Ref[] {
  const found = new Map<string, number>();
  for (const d of catalog.domains.list()) for (const x of d.interactions) if (x.version !== undefined) found.set(x.id, x.version);
  return [...found].sort(([a], [b]) => byCode(a, b)).map(([id, version]) => ({ id, version }));
}

/** What the plan runs for authored interactions: the pinned definitions and the operations they name. */
export function authored(rules: Rules, catalog: Catalog): { reactions: Reaction[]; operations: Record<string, Step[]> } {
  const reactions = (pinned(rules, catalog).interactions ?? []).flatMap((r) => catalog.interactions.get(r.id, r.version) ?? []);
  const operations = Object.fromEntries(reactions.flatMap((i) => i.operations ?? [])
    .map((r) => [`${r.id}@${r.version}`, catalog.operations.get(r.id, r.version)!.behaviour!.steps!]));
  return { reactions, operations };
}

/** What a new project starts with. */
export const currentRules = (catalog: Catalog): Rules =>
  pinned({ laws: [...domainLaws], reactions: structuredClone(reactions) as Reaction[], properties: [] }, catalog);
