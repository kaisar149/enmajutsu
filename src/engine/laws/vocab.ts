import type { Catalog } from '../registry';

/** Numeric registry properties a law can name, with defaults in thousandths. */
export const lawVocabulary = (catalog: Catalog): Record<string, number> => Object.fromEntries(
  catalog.properties.list()
    .filter((p) => p.type === 'number' && /^[a-z_]+$/.test(p.id) && typeof p.defaultValue === 'number')
    .map((p) => [p.id, Math.round((p.defaultValue as number) * 1000)]),
);
