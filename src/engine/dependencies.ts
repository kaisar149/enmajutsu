import type { Ref } from '../model/types';
import type { Catalog } from './registry';
import { diagnostic, type Diagnostic } from './diagnostics';

/** A portable package declares exact dependencies; ranges and implicit latest are forbidden. */
export interface DependencyManifest {
  format: 'enmajutsu-package';
  version: 1;
  id: string;
  dependencies: { domains: Ref[]; properties: Ref[]; operations: Ref[]; runes: Ref[] };
}

export function resolveDependencies(manifest: DependencyManifest, catalog: Catalog): Diagnostic[] {
  const problems: Diagnostic[] = [];
  for (const kind of ['domains', 'properties', 'operations', 'runes'] as const) {
    const seen = new Set<string>();
    for (const ref of manifest.dependencies[kind]) {
      const key = `${ref.id}@${ref.version}`;
      if (seen.has(key)) {
        problems.push(diagnostic('dependency.duplicate', `dependencies.${kind}`, `Dependency ${key} is listed more than once.`, 'Remove the duplicate entry.', ref));
        continue;
      }
      seen.add(key);
      if (!catalog[kind].get(ref.id, ref.version)) {
        problems.push(diagnostic('dependency.unresolved', `dependencies.${kind}`, `Required ${kind.slice(0, -1)} ${key} is not installed.`, 'Install a package that provides this exact version, then resolve again.', ref));
      }
    }
  }
  return problems;
}
