/** The built-in laws and reactions a project runs under, and the property versions its laws read. */
import domainLaws from '../model/definitions/laws.json';
import reactions from '../model/definitions/interactions.json';
import type { Ref } from '../model/types';
import type { Reaction } from './interaction';
import { lawVocabulary } from './laws/vocab';
import type { Catalog } from './registry';

export interface Rules { laws: string[]; reactions: Reaction[]; properties: Ref[] }

/** Adds a pin for every property that has none, without moving existing pins. */
export function pinned(rules: Rules, catalog: Catalog): Rules {
  const ids = Object.keys(lawVocabulary(catalog)).sort();
  const properties = ids.map((id) => rules.properties.find((p) => p.id === id) ?? { id, version: catalog.properties.get(id)!.version });
  return { ...rules, properties };
}

/** What a new project starts with. */
export const currentRules = (catalog: Catalog): Rules =>
  pinned({ laws: [...domainLaws], reactions: structuredClone(reactions) as Reaction[], properties: [] }, catalog);
