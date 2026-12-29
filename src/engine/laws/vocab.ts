import type { Owned } from '../world';
import type { Catalog } from '../registry';
import type { Ref } from '../../model/types';

/** The newest version of each property, except where a project pins an older one. */
const properties = (catalog: Catalog, pins: readonly Ref[]) =>
  catalog.properties.list().map((p) => { const pin = pins.find((x) => x.id === p.id); return (pin && catalog.properties.get(p.id, pin.version)) || p; });

/** Numeric registry properties a law can name, with defaults in thousandths. */
export const lawVocabulary = (catalog: Catalog, pins: readonly Ref[] = []): Record<string, number> => Object.fromEntries(
  properties(catalog, pins)
    .filter((p) => p.scope !== 'packet' && p.type === 'number' && /^[a-z_]+$/.test(p.id) && typeof p.defaultValue === 'number')
    .map((p) => [p.id, Math.round((p.defaultValue as number) * 1000)]),
);

/** Properties that outlive a release, and which object keeps each. A time rate also drives its region's clock. */
export const ownedScopes = (catalog: Catalog, pins: readonly Ref[] = []): Record<string, Owned> => Object.fromEntries(
  properties(catalog, pins).flatMap((p) => (p.scope === 'entity' || p.scope === 'region' || p.scope === 'world' ? [[p.id, { scope: p.scope, rate: p.semantic === 'time-rate' }]] : [])),
);
