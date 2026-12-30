import { useState } from 'react';
import { buildInteractions, callable, type DraftInteraction } from '../engine/interactionDraft';
import { buildOperations } from '../engine/operationDraft';
import { buildProperties } from '../engine/propertyDraft';
import { react } from '../engine/interaction';
import { parseLaw } from '../engine/laws/law';
import { lawVocabulary } from '../engine/laws/vocab';
import { READABLE } from '../model/program';
import { addInteraction, removeInteraction, setInteraction, type Draft } from '../state/domains';
import { useLaws } from '../state/laws';
import { useRules } from '../state/rules';
import { catalog, useStore } from '../state/store';
import { ProgramBody, SAMPLE, trace, type Choice } from './OperationEditor';

const CHANGE = { new: 'New', changed: 'Changed', unchanged: 'Unchanged' };

interface Named { id: string; name: string }

function Checks({ label, items, chosen, set }: { label: string; items: Named[]; chosen: string[]; set: (next: string[]) => void }) {
  // Keep a choice visible even after its definition has gone, so it can be unticked.
  const all = [...items, ...chosen.filter((c) => !items.some((i) => i.id === c)).map((id) => ({ id, name: `${id} (unavailable)` }))];
  return (
    <div role="group" aria-label={label}>
      <h4>{label}</h4>
      <div className="row wrap">
        {all.map((i) => <label key={i.id} className="check"><input type="checkbox" checked={chosen.includes(i.id)}
          onChange={(e) => set(e.target.checked ? [...chosen, i.id] : chosen.filter((c) => c !== i.id))} />{i.name}</label>)}
        {!all.length && <span className="hint">None available.</span>}
      </div>
    </div>
  );
}

export function InteractionEditor({ draft }: { draft: Draft }) {
  useStore((s) => s.catalogRevision);
  const { def, key, own = [], ops = [], ix = [] } = draft;
  const [samples, setSamples] = useState<Record<string, number>>({});
  const entries = useLaws((s) => s.entries);
  const rules = useRules((s) => s.rules);

  const properties = buildProperties(catalog, def, own);
  const ownIds = Object.fromEntries(Object.entries(properties.outcome).map(([k, v]) => [k, v.id]));
  const operations = buildOperations(catalog, properties.domain, ops, properties.fresh, ownIds);
  const built = buildInteractions(catalog, operations.domain, ix, properties.fresh, ownIds, operations.operations);

  const domains = catalog.domains.list().filter((d) => d.id !== def.id);
  const elements = [...new Set([...catalog.runes.list().flatMap((r) => r.ports.flatMap((p) => p.acceptedElements ?? [])), ...rules.reactions.map((r) => r.product)])].sort();
  const vocab = lawVocabulary(catalog, rules.properties);
  const laws = [...new Set([...rules.laws, ...entries.map((e) => e.text)].flatMap((t) => { try { return [parseLaw(t, vocab).name]; } catch { return []; } }))];
  const calls = [...new Map([...catalog.operations.list(), ...operations.operations].filter(callable).map((o) => [o.id, o])).values()];
  const programs = Object.fromEntries([...catalog.operations.list(), ...operations.operations].flatMap((o) => (o.behaviour?.steps ? [[`${o.id}@${o.version}`, o.behaviour.steps]] : [])));

  const card = (o: DraftInteraction) => {
    const change = (next: DraftInteraction) => setInteraction(key, next);
    const set = (patch: Partial<DraftInteraction>) => change({ ...o, ...patch });
    const participants = [def.id, ...o.domains];

    // A property may come from this domain or any participant.
    const choices: Choice[] = READABLE.map((k) => ({ source: `packet:${k}`, label: `Energy’s ${k}`, sample: SAMPLE[k] }));
    const ids = new Map<string, string>();
    for (const p of [...properties.fresh, ...catalog.properties.list().filter((x) => !properties.fresh.some((f) => f.id === x.id))]) {
      const mine = Object.keys(ownIds).find((k) => ownIds[k] === p.id);
      if (p.type !== 'number' || !(mine || participants.includes(p.domain))) continue;
      const source = mine ? `own:${mine}` : `use:${p.id}`;
      ids.set(source, p.id);
      choices.push({ source, target:p.scope!=='rune' && p.id.includes('.') ? p.id as import('../model/program').Writable : undefined, label: `Required property: ${p.name}`, sample: p.defaultValue as number });
    }
    const sample = (source: string) => samples[`${o.key}:${source}`] ?? choices.find((c) => c.source === source)?.sample ?? 0;
    const setSample = (source: string, v: number) => setSamples({ ...samples, [`${o.key}:${source}`]: v });

    const outcome = built.outcome[o.key];
    let result = 'Fix the problems above to run a test.';
    if (outcome) {
      const d = outcome.definition;
      const packet = Object.fromEntries(READABLE.map((k) => [k, Math.round(sample(`packet:${k}`) * 1000)])) as Record<(typeof READABLE)[number], number>;
      const each = d.participants.length ? packet.quantity / d.participants.length : 0;
      const trial = react([d], { ...packet, composition: d.participants.length ? Object.fromEntries(d.participants.map((p) => [p, each])) : { raw: packet.quantity }, causes: [] }, {
        domains: d.domains!, laws: d.laws ?? [], operations: programs,
        supplied: Object.fromEntries(o.inputs.flatMap((i) => (ids.has(i.source) ? [[ids.get(i.source)!, [Math.round(sample(i.source) * 1000)]]] : []))),
      });
      const r = trial.outcomes[0];
      result = !r ? 'Give the sample packet some quantity.'
        : r.status !== 'applied' ? `Fails: ${r.reason}. ${trial.lost ? 'The energy is lost.' : 'The energy passes unchanged.'}`
          : [...Object.entries(r.writes).map(([k, v]) => `${k} ${v / 1000}`), `energy used ${r.consumed / 1000}`, ...(d.product ? [`makes ${d.product}`] : [])].join(', ');
    }

    return (
      <fieldset key={o.key} className="property operation">
        <legend className="name">{o.name || 'Unnamed interaction'}</legend>
        <p className="hint">{outcome ? `${CHANGE[outcome.change]} · ${outcome.id} · version ${outcome.version}` : 'Not ready to publish'}</p>
        <label>Interaction name<input className="name" value={o.name} onChange={(e) => set({ name: e.target.value })} /></label>
        <label>What happens<input className="name" value={o.description} onChange={(e) => set({ description: e.target.value })} /></label>

        <Checks label={`Meets ${def.name || 'this domain'}`} items={domains} chosen={o.domains} set={(v) => set({ domains: v })} />
        <Checks label="Elements that must be present" items={elements.map((e) => ({ id: e, name: e }))} chosen={o.elements} set={(v) => set({ elements: v, product: v.length ? o.product : '' })} />
        {o.elements.length > 0 && <label>Element produced<input value={o.product} onChange={(e) => set({ product: e.target.value.toLowerCase() })} /></label>}
        <Checks label="Laws that must be on" items={laws.map((l) => ({ id: l, name: l }))} chosen={o.laws} set={(v) => set({ laws: v })} />
        <Checks label="Operations to run first" items={calls} chosen={o.operations} set={(v) => set({ operations: v })} />

        <ProgramBody o={o} change={change} choices={choices} sample={sample} setSample={setSample} values={trace(o, sample)} />

        <h4>Order and failure</h4>
        <div className="row wrap">
          <label className="row">Run on<select value={o.phase??'release'} onChange={e=>set({phase:e.target.value as DraftInteraction['phase']})}><option value="release">Release</option><option value="arrival">Arrival at each rune</option></select></label>
          <label className="row">Priority<input type="number" aria-label="Priority" value={o.priority} onChange={(e) => set({ priority: Number(e.target.value) })} /></label>
          <label className="row">If it fails<select value={o.onFail} onChange={(e) => set({ onFail: e.target.value as DraftInteraction['onFail'] })}>
            <option value="pass">energy passes unchanged</option><option value="dissipate">energy is lost</option></select></label>
          <label className="row">If a value was already written<select value={o.onConflict} onChange={(e) => set({ onConflict: e.target.value as DraftInteraction['onConflict'] })}>
            <option value="reject">refuse the interaction</option><option value="yield">keep the earlier value</option></select></label>
        </div>

        <h4>Test</h4>
        <div className="row wrap">
          {READABLE.map((k) => <label key={k} className="row">{k}<input type="number" aria-label={`Sample packet ${k}`} value={sample(`packet:${k}`)} onChange={(e) => setSample(`packet:${k}`, Number(e.target.value))} /></label>)}
        </div>
        <p role="status" aria-label="Interaction test result">{result}</p>
        {built.problems.filter((p) => p.location === `interaction.${o.key}`).map((p) => <p key={p.explanation} className="field-error">{p.explanation} {p.remediation}</p>)}
        <button type="button" className="btn danger" onClick={() => removeInteraction(key, o.key)}>Remove interaction</button>
      </fieldset>
    );
  };

  return (
    <section className="properties" aria-label="Interactions">
      <h3>Interactions</h3>
      <p className="hint">Runs on arrival or release when every participant is present. Higher priority goes first.</p>
      {ix.map(card)}
      <button type="button" className="add-slot" onClick={() => addInteraction(key)}>Add interaction</button>
    </section>
  );
}
