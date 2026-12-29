import { canonical } from '../engine/registry';
import type { Expression } from '../model/expression';
import { publicationProblem, publish, slug, type Publication } from '../model/publish';
import { catalog, useStore } from './store';

/** Registers the expression as a rune. A changed definition becomes a new version; old ones stay. */
export function publishExpression(d: Expression, p: Publication): { ok: boolean; message: string } {
  const problem = publicationProblem(d, p);
  if (problem) return { ok: false, message: problem };
  const latest = catalog.runes.get(`user.${slug(p.name)}`)?.version;
  if (latest) {
    const same = publish(d, p, latest);
    const stored = catalog.operations.get(same.operations[0]!.id, latest);
    const unchanged = canonical(stored) === canonical(same.operations[0])
      && same.properties.every((x) => canonical(catalog.properties.get(x.id, latest)) === canonical(x));
    if (unchanged) return { ok: true, message: `${p.name} is already published as version ${latest}.` };
  }
  const version = (latest ?? 0) + 1;
  const loaded = catalog.loadDetailed(publish(d, p, version));
  if (!loaded.ok) return { ok: false, message: `${loaded.diagnostics[0]!.explanation} ${loaded.diagnostics[0]!.remediation}` };
  useStore.getState().catalogChanged();
  return { ok: true, message: `Published ${p.name}, version ${version}. It is in the rune library.` };
}
