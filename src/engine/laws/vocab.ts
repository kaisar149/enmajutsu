import type { Owned } from '../world';
import type { Catalog } from '../registry';

/** Numeric registry properties a law can name, with defaults in thousandths. */
export const lawVocabulary = (catalog: Catalog): Record<string, number> => Object.fromEntries(
  catalog.properties.list()
    .filter((p) => p.scope !== 'packet' && p.type === 'number' && /^[a-z_]+$/.test(p.id) && typeof p.defaultValue === 'number')
    .map((p) => [p.id, Math.round((p.defaultValue as number) * 1000)]),
);

/** Properties that outlive a release, and which object keeps each. A time rate also drives its region's clock. */
export const ownedScopes = (catalog: Catalog): Record<string, Owned> => Object.fromEntries(
  catalog.properties.list().flatMap((p) => (p.scope === 'entity' || p.scope === 'region' || p.scope === 'world' ? [[p.id, { scope: p.scope, rate: p.semantic === 'time-rate' }]] : [])),
);
