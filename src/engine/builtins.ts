import core from '../model/definitions/core.json';
import elemental from '../model/definitions/elemental.json';
import { Catalog } from './registry';

/** Packages load in order: later ones may refer to earlier ones. */
export const createCatalog = (): Catalog => new Catalog([core, elemental]);
