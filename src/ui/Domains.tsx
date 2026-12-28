import { useState } from 'react';
import { ExpressionLab } from './ExpressionLab';
import { compatibility } from '../engine/compat';
import { parseLaw, type Law } from '../engine/laws/law';
import reactions from '../model/definitions/interactions.json';
import domainLaws from '../model/definitions/laws.json';
import { useLaws } from '../state/laws';
import { lawVocabulary } from '../engine/laws/vocab';
import { catalog } from '../state/store';

const EFFECT = { high: 'no loss', moderate: 'leaks 10% of the energy', low: 'distorts: half intensity', critical: 'containment fails' };

export function Domains() {
  const all = catalog.domains.list();
  const [pair, setPair] = useState([0, 1]);
  const entries = useLaws((s) => s.entries);
  const laws = [...domainLaws, ...entries.filter((e) => e.on).map((e) => e.text)].flatMap((t): Law[] => { try { return [parseLaw(t, lawVocabulary(catalog))]; } catch { return []; } });
  const a = all[pair[0]!]!, b = all[pair[1]!]!;
  const r = compatibility(a, b, laws);
  const elements = (id: string) => catalog.operations.list().filter((o) => o.domain === id).flatMap((o) => o.outputs.flatMap((p) => p.acceptedElements ?? []));
  const from = [elements(a.id), elements(b.id)];
  const possible = reactions.filter((x) => x.participants.every((p) => from.flat().includes(p)) && from.every((list) => x.participants.some((p) => list.includes(p))));
  return (
    <div className="domains">
      {[0, 1].map((side) => (
        <label key={side}>{side ? 'Second domain' : 'First domain'} <select className="name" value={pair[side]} onChange={(e) => setPair(pair.map((v, i) => (i === side ? Number(e.target.value) : v)))}>
          {all.map((d, i) => <option key={d.id} value={i}>{d.name}</option>)}
        </select></label>
      ))}
      <dl role="status">
        <dt>Declared compatible</dt><dd>{r.declared ? 'Yes' : 'No'}</dd>
        <dt>Reactions</dt><dd>{possible.map((x) => `${x.name}: possible when ${x.participants.join(' and ')} are released together`).join('; ') || 'Unavailable: no reaction takes elements from both.'}</dd>
        <dt>Interaction laws</dt><dd>{r.interactions.join(', ') || 'None. The two domains only mix.'}</dd>
        {Object.entries(r.missing).map(([name, list]) => <div key={name}><dt>{name} lacks</dt><dd>{list.join(', ') || 'Nothing'}</dd></div>)}
        <dt>Law cost per 100 E</dt><dd>{r.cost} E{r.affordable ? '' : ' (cannot be paid)'}</dd>
        <dt>Stability</dt><dd>{r.stability}: {EFFECT[r.stability]}</dd>
      </dl>
      <ExpressionLab />
    </div>
  );
}
