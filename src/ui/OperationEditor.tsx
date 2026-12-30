import { useState } from 'react';
import { buildProperties } from '../engine/propertyDraft';
import { buildOperations, type DraftOperation } from '../engine/operationDraft';
import { runProgram } from '../engine/sim/program';
import { evaluatePart } from '../model/expression';
import { PROGRAM_LIMITS, READABLE, WRITABLE, type Expr, type Writable } from '../model/program';
import { addOperation, removeOperation, setOperation, type Draft } from '../state/domains';
import { catalog, useStore } from '../state/store';
import { Node } from './ExpressionLab';

export const SAMPLE: Record<(typeof READABLE)[number], number> = { quantity: 100, intensity: 1, stability: 1, temperature: 293, frequency: 1 };
const CHANGE = { new: 'New', changed: 'Changed', unchanged: 'Unchanged' };

/** Follows a renamed value through an expression. */
const rename = (e: Expr, from: string, to: string): Expr =>
  e === from ? to : Array.isArray(e) ? [e[0], ...e.slice(1).map((c, i) => (e[0] === 'as' && i === 0 ? c : rename(c as Expr, from, to)))] as Expr : e;

function renamed<T extends DraftOperation>(o: T, from: string, to: string): T {
  // While two values share a name, references cannot be told apart, so they are left alone.
  if ([...o.inputs, ...o.values].filter((x) => x.name === from).length !== 1) return o;
  const r = (e: Expr) => rename(e, from, to);
  return {
    ...o, values: o.values.map((v) => ({ ...v, expr: r(v.expr) })), conditions: o.conditions.map((c) => ({ ...c, expr: r(c.expr) })),
    outputs: o.outputs.map((w) => ({ ...w, expr: r(w.expr) })),
    ...(o.cost === undefined ? {} : { cost: r(o.cost) }), ...(o.stabilityCost === undefined ? {} : { stabilityCost: r(o.stabilityCost) }),
  };
}

export interface Choice { target?: Writable; source: string; label: string; sample: number }

/** Inputs, values, conditions, outputs and costs: the program both editors author. */
export function ProgramBody<T extends DraftOperation>({ o, change, choices, sample, setSample, values }: {
  o: T; change: (next: T) => void; choices: Choice[]; sample: (source: string) => number;
  setSample: (source: string, value: number) => void; values: Record<string, number>;
}) {
  const set = (patch: Partial<DraftOperation>) => change({ ...o, ...patch } as T);
  const names = o.inputs.map((i) => i.name);
  const seen = [...names, ...o.values.map((v) => v.name)];
  const expression = (label: string, e: Expr, change: (e: Expr) => void, available = seen) => (
    <div role="group" aria-label={label}><Node e={e} names={available} values={values} set={change} /></div>
  );
  const at = <T,>(list: T[], i: number, patch: Partial<T>) => list.map((x, j) => (j === i ? { ...x, ...patch } : x));
  const without = <T,>(list: T[], i: number) => list.filter((_, j) => j !== i);
  const drop = (label: string, patch: Partial<DraftOperation>) => <button type="button" className="btn" aria-label={label} onClick={() => set(patch)}>Remove</button>;
  const freshName = (base: string) => {
    let name = base;
    for (let i = 0; [...o.inputs, ...o.values].some((x) => x.name === name); i++) name = `${base}_${'abcdefghijklmnop'[i] ?? 'z'}`;
    return name;
  };
  const targets = [...WRITABLE,...choices.flatMap(c=>c.target?[c.target]:[])];
  const free = targets.find((t) => !o.outputs.some((w) => w.target === t));

  return (
    <>
      <h4>Inputs</h4>
      {o.inputs.map((input, i) => (
        <div key={i} className="row wrap">
          <input aria-label="Input name" value={input.name} onChange={(e) => change({ ...renamed(o, input.name, e.target.value), inputs: at(o.inputs, i, { name: e.target.value }) })} />
          <select aria-label={`Source of ${input.name}`} value={input.source} onChange={(e) => set({ inputs: at(o.inputs, i, { source: e.target.value }) })}>
            {!choices.some((c) => c.source === input.source) && <option value={input.source}>Unavailable property</option>}
            {choices.map((c) => <option key={c.source} value={c.source}>{c.label}</option>)}
          </select>
          <label className="row">Sample<input type="number" aria-label={`Sample ${input.name}`} value={sample(input.source)} onChange={(e) => setSample(input.source, Number(e.target.value))} /></label>
          {drop(`Remove input ${input.name}`, { inputs: without(o.inputs, i) })}
        </div>
      ))}
      <button type="button" className="add-slot" onClick={() => set({ inputs: [...o.inputs, { name: freshName('input'), source: choices[0]!.source }] })}>Add input</button>

      <h4>Intermediate values</h4>
      {o.values.map((v, i) => (
        <div key={i} className="stack">
          <div className="row">
            <input aria-label="Value name" value={v.name} onChange={(e) => change({ ...renamed(o, v.name, e.target.value), values: at(renamed(o, v.name, e.target.value).values, i, { name: e.target.value }) })} />
            {drop(`Remove value ${v.name}`, { values: without(o.values, i) })}
          </div>
          {expression(`Value ${v.name}`, v.expr, (expr) => set({ values: at(o.values, i, { expr }) }), [...names, ...o.values.slice(0, i).map((x) => x.name)])}
        </div>
      ))}
      <button type="button" className="add-slot" onClick={() => set({ values: [...o.values, { name: freshName('value'), expr: 0 }] })}>Add intermediate value</button>

      <h4>Conditions</h4>
      {o.conditions.map((c, i) => (
        <div key={i} className="stack">
          <div className="row wrap">
            <input aria-label="Reason when it fails" placeholder="Reason when it fails" value={c.reason} onChange={(e) => set({ conditions: at(o.conditions, i, { reason: e.target.value }) })} />
            {drop(`Remove condition ${i + 1}`, { conditions: without(o.conditions, i) })}
          </div>
          {expression(`Condition ${i + 1}`, c.expr, (expr) => set({ conditions: at(o.conditions, i, { expr }) }))}
        </div>
      ))}
      <button type="button" className="add-slot" onClick={() => set({ conditions: [...o.conditions, { expr: 1, reason: '' }] })}>Add condition</button>

      <h4>Outputs</h4>
      {o.outputs.map((w, i) => (
        <div key={i} className="stack">
          <div className="row">
            <label className="row">Writes<select aria-label={`Output ${i + 1} writes`} value={w.target} onChange={(e) => set({ outputs: at(o.outputs, i, { target: e.target.value as Writable }) })}>{targets.map((t) => <option key={t}>{t}</option>)}</select></label>
            {drop(`Remove output ${w.target}`, { outputs: without(o.outputs, i) })}
          </div>
          {expression(`Output ${w.target}`, w.expr, (expr) => set({ outputs: at(o.outputs, i, { expr }) }))}
        </div>
      ))}
      {free && <button type="button" className="add-slot" onClick={() => set({ outputs: [...o.outputs, { target: free, expr: 1 }] })}>Add output</button>}

      <h4>Effects</h4>
      {([['cost', 'Energy cost'], ['stabilityCost', 'Stability cost']] as const).map(([field, label]) => {
        const e = o[field];
        const clear = () => { const next = { ...o }; delete next[field]; change(next); };
        return e === undefined
          ? <button key={field} type="button" className="add-slot" onClick={() => set({ [field]: 0 })}>Add {label.toLowerCase()}</button>
          : <div key={field} className="stack"><div className="row"><b>{label}</b><button type="button" className="btn" aria-label={`Remove ${label.toLowerCase()}`} onClick={clear}>Remove</button></div>{expression(label, e, (expr) => set({ [field]: expr }))}</div>;
      })}

    </>
  );
}

/** Intermediate values for the sample inputs, negative ones included. */
export function trace(o: DraftOperation, sample: (source: string) => number): Record<string, number> {
  const values: Record<string, number> = Object.fromEntries(o.inputs.map((i) => [i.name, sample(i.source)]));
  for (const v of o.values) {
    const r = evaluatePart(v.expr, values);
    const flipped = r.value === undefined ? evaluatePart(['-', 0, v.expr], values).value : undefined;
    if (r.value !== undefined) values[v.name] = r.value;
    else if (flipped !== undefined) values[v.name] = -flipped;
  }
  return values;
}

function Operation({ draftKey, o, choices, problems, note, steps, ids }: {
  draftKey: string; o: DraftOperation; choices: Choice[]; problems: string[]; note: string;
  steps: Parameters<typeof runProgram>[0] | undefined; ids: Map<string, string>;
}) {
  const [samples, setSamples] = useState<Record<string, number>>({});
  const set = (patch: Partial<DraftOperation>) => setOperation(draftKey, { ...o, ...patch });
  const sample = (source: string) => samples[source] ?? choices.find((c) => c.source === source)?.sample ?? 0;
  const packet = Object.fromEntries(READABLE.map((k) => [k, Math.round(sample(`packet:${k}`) * 1000)])) as Record<(typeof READABLE)[number], number>;

  const values = trace(o, sample);
  const params = Object.fromEntries(o.inputs.flatMap((i) => (ids.has(i.source) ? [[ids.get(i.source)!, Math.round(sample(i.source) * 1000)]] : [])));
  const effect = steps && runProgram(steps, packet, params);
  const result = !effect ? 'Fix the problems above to run a test.' : effect.failed ? `Fails: ${effect.failed}. The energy passes unchanged.`
    : [...Object.entries(effect.writes).map(([k, v]) => `${k} ${v / 1000}`), `energy used ${effect.consumed / 1000}`, ...effect.capped].join(', ');

  return (
    <fieldset className="property operation">
      <legend className="name">{o.name || 'Unnamed operation'}</legend>
      <p className="hint">{note}</p>
      <label>Operation name<input className="name" value={o.name} onChange={(e) => set({ name: e.target.value })} /></label>
      <label>What it does<input className="name" value={o.description} onChange={(e) => set({ description: e.target.value })} /></label>

      <ProgramBody o={o} change={(next) => setOperation(draftKey, next)} choices={choices} sample={sample} values={values}
        setSample={(source, v) => setSamples({ ...samples, [source]: v })} />

      <h4>Test</h4>
      <div className="row wrap">
        {READABLE.map((k) => <label key={k} className="row">{k}<input type="number" aria-label={`Sample packet ${k}`} value={sample(`packet:${k}`)} onChange={(e) => setSamples({ ...samples, [`packet:${k}`]: Number(e.target.value) })} /></label>)}
      </div>
      <p role="status" aria-label="Test result">{result}</p>
      {problems.map((p) => <p key={p} className="field-error">{p}</p>)}
      <p className="hint">{steps ? `${steps.length} of ${PROGRAM_LIMITS.steps} steps` : `Limit ${PROGRAM_LIMITS.steps} steps and ${PROGRAM_LIMITS.terms} terms`}</p>
      <button type="button" className="btn danger" onClick={() => removeOperation(draftKey, o.key)}>Remove operation</button>
    </fieldset>
  );
}

export function OperationEditor({ draft }: { draft: Draft }) {
  useStore((s) => s.catalogRevision);
  const { def, key, own = [], ops = [] } = draft;
  const properties = buildProperties(catalog, def, own);
  const ownIds = Object.fromEntries(Object.entries(properties.outcome).map(([k, v]) => [k, v.id]));
  const built = buildOperations(catalog, properties.domain, ops, properties.fresh, ownIds);

  const ids = new Map<string, string>();
  const choices: Choice[] = READABLE.map((k) => ({ source: `packet:${k}`, label: `Energy’s ${k}`, sample: SAMPLE[k] }));
  for (const r of properties.domain.properties) {
    const p = properties.fresh.find((x) => x.id === r.id && x.version === r.version) ?? catalog.properties.get(r.id, r.version);
    if (!p || p.type !== 'number') continue;
    const mine = Object.keys(ownIds).find((k) => ownIds[k] === p.id);
    const source = mine ? `own:${mine}` : `use:${p.id}`;
    ids.set(source, p.id);
    choices.push({ source, target:p.scope!=='rune' && p.id.includes('.') ? p.id as Writable : undefined, label: `Property: ${p.name}`, sample: p.defaultValue as number });
  }

  return (
    <section className="properties" aria-label="Operations">
      <h3>Operations</h3>
      {def.operations.length > 0 && <p className="hint">Kept as published, not editable here: {def.operations.map((r) => r.id).join(', ')}</p>}
      {ops.map((o) => {
        const outcome = built.outcome[o.key];
        return <Operation key={o.key} draftKey={key} o={o} choices={choices} ids={ids} steps={outcome?.steps}
          note={outcome ? `${CHANGE[outcome.change]} · ${outcome.id} · version ${outcome.version}` : 'Not ready to publish'}
          problems={built.problems.filter((p) => p.location === `operation.${o.key}`).map((p) => `${p.explanation} ${p.remediation}`)} />;
      })}
      <button type="button" className="add-slot" onClick={() => addOperation(key)}>Add operation</button>
    </section>
  );
}
