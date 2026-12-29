import { useState } from 'react';
import { evaluateExpression, evaluatePart, expressionProblem, type Expression } from '../model/expression';
import type { Expr } from '../model/program';
import { SOURCES, WRITE_TARGETS, type Publication, type Source } from '../model/publish';
import { publishExpression } from '../state/publish';

const KEY = 'enmajutsu.expression';
const ARITY: Record<string, number> = { '+': 2, '-': 2, '*': 2, '/': 2, min: 2, max: 2, clamp: 3, abs: 1, '<': 2, '<=': 2, '>': 2, '>=': 2, '=': 2, and: 2, or: 2, not: 1, if: 3 };
const START: Expression = { format: 'enmajutsu-expression', version: 1, inputs: [{ name: 'power', meaning: '', value: 2 }], output: { meaning: '' }, expr: ['*', 'power', 2], tests: [] };
const load = (): Expression => { try { const d = JSON.parse(localStorage.getItem(KEY) ?? '') as Expression; expressionProblem(d); return d; } catch { return START; } };

/** A part may be negative on the way to a positive result, so show the number rather than a failure. */
function peek(e: Expr, values: Record<string, number>) {
  const r = evaluatePart(e, values);
  if (r.failed !== 'result is below zero') return r;
  const flipped = evaluatePart(['-', 0, e], values);
  return flipped.value === undefined ? r : { value: -flipped.value, failed: '' };
}

export function Node({ e, names, values, set }: { e: Expr; names: string[]; values: Record<string, number>; set: (e: Expr) => void }) {
  const kind = typeof e === 'number' ? '#' : typeof e === 'string' ? `$${e}` : e[0];
  const pick = (k: string) => set(k === 'as' ? ['as', 'scalar', e] : k === '#' ? 0 : k.startsWith('$') ? k.slice(1) : ([k, ...Array.from({ length: ARITY[k]! }, (_, i) => (i ? 0 : e))] as Expr));
  const r = peek(e, values);
  return (
    <div className="node">
      <select aria-label="Node kind" value={kind} onChange={(x) => pick(x.target.value)}>
        <option value="#">number</option>
        {names.map((n) => <option key={n} value={`$${n}`}>input {n}</option>)}
        {Object.keys(ARITY).map((o) => <option key={o}>{o}</option>)}
        <option value="as">convert meaning</option>
      </select>
      {typeof e === 'number' && <input type="number" aria-label="Number" value={e} onChange={(x) => set(Number(x.target.value))} />}
      <output>{r.failed || `= ${r.value}`}</output>
      {Array.isArray(e) && e.slice(1).map((c, i) => (e[0] === 'as' && i === 0 ? <input key={i} aria-label="Meaning to convert to" list="meanings" value={String(c)} onChange={(x) => set(['as', x.target.value, e[2]!])} /> :
        <Node key={i} e={c as Expr} names={names} values={values} set={(n) => set(e.map((old, j) => (j === i + 1 ? n : old)) as Expr)} />))}
    </div>
  );
}

function Publish({ d }: { d: Expression }) {
  const [p, setP] = useState<Publication>({ name: '', target: 'intensity', bind: {} });
  const [done, setDone] = useState({ ok: true, message: '' });
  const change = (next: Publication) => { setP(next); setDone({ ok: true, message: '' }); };
  return (
    <section className="stack">
      <h3>Publish as a rune</h3>
        <input aria-label="Rune name" placeholder="Rune name" className="name" value={p.name} onChange={(e) => change({ ...p, name: e.target.value })} />
        <label>Writes <select value={p.target} onChange={(e) => change({ ...p, target: e.target.value as Publication['target'] })}>{WRITE_TARGETS.map((t) => <option key={t}>{t}</option>)}</select></label>
      {d.inputs.map((i) => (
        <p key={i.name}><label>{i.name} comes from <select value={p.bind[i.name] ?? 'setting'} onChange={(e) => change({ ...p, bind: { ...p.bind, [i.name]: e.target.value as Source } })}>
          {SOURCES.map((s) => <option key={s} value={s}>{s === 'setting' ? 'a rune setting' : `the energy's ${s}`}</option>)}
        </select></label></p>
      ))}
      <button className="btn" onClick={() => setDone(publishExpression(d, p))}>Publish</button>
      <p role="status" data-ok={done.ok}>{done.message}</p>
    </section>
  );
}

/** The draft lives above both halves: the editor on the page and the publishing tools beside it. */
export function useExpression() {
  const [d, setD] = useState(load);
  const save = (next: Expression) => { setD(next); try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* full */ } };
  return { d, save };
}
type Draft = ReturnType<typeof useExpression>;
const valuesOf = (d: Expression) => Object.fromEntries(d.inputs.map((i) => [i.name, i.value]));

export function ExpressionEditor({ d, save }: Draft) {
  const values = valuesOf(d);
  const result = evaluateExpression(d, values);
  const input = (i: number, patch: object) => save({ ...d, inputs: d.inputs.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
  return (
    <section className="expression">
      <h3>Inputs</h3>
      {d.inputs.map((x, i) => (
        <div key={i} className="row wrap">
          <input aria-label="Input name" value={x.name} onChange={(e) => input(i, { name: e.target.value })} />
          <input aria-label="Meaning" placeholder="meaning (optional)" value={x.meaning} onChange={(e) => input(i, { meaning: e.target.value })} />
          <input aria-label="Sample value" type="number" value={x.value} onChange={(e) => input(i, { value: Number(e.target.value) })} />
        </div>
      ))}
      <div className="row">
        <button className="btn" onClick={() => save({ ...d, inputs: [...d.inputs, { name: `input_${'abcdefgh'[d.inputs.length] ?? 'z'}`, meaning: '', value: 1 }] })}>Add input</button>
        <button className="btn" disabled={result.value === undefined} onClick={() => save({ ...d, tests: [...d.tests, { inputs: values, expect: result.value! }] })}>Keep as test</button>
      </div>
      <h3>Expression</h3>
      <Node e={d.expr} names={d.inputs.map((i) => i.name)} values={values} set={(expr) => save({ ...d, expr })} />
      <p role="status">{result.failed || `Result: ${result.value}`}</p>
    </section>
  );
}

export function ExpressionSide({ d, save }: Draft) {
  const [importError, setImportError] = useState('');
  return (
    <>
      <Publish d={d} />
      {d.tests.map((t, i) => <p key={i}>{JSON.stringify(t.inputs)} → {t.expect}: {evaluateExpression(d, t.inputs).value === t.expect ? 'passes' : 'fails'}</p>)}
      <details>
        <summary>Saved definition</summary>
        <textarea className="definition" aria-label="Definition" key={JSON.stringify(d)} defaultValue={JSON.stringify(d, null, 2)} onBlur={(e) => {
          try {
            const next = JSON.parse(e.target.value) as Expression;
            if (next.format !== START.format || next.version !== 1 || !Array.isArray(next.tests)) throw new Error('not a version 1 expression');
            const problem = expressionProblem(next);
            if (problem) throw new Error(problem);
            setImportError(''); save(next);
          } catch (x) { setImportError((x as Error).message); }
        }} />
        <p>{importError}</p>
      </details>
    </>
  );
}
