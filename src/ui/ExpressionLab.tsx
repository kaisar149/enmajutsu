import { useState } from 'react';
import { evaluateExpression, evaluatePart, expressionProblem, type Expression } from '../model/expression';
import type { Expr } from '../model/program';

const KEY = 'enmajutsu.expression';
const ARITY: Record<string, number> = { '+': 2, '-': 2, '*': 2, '/': 2, min: 2, max: 2, clamp: 3, abs: 1, '<': 2, '<=': 2, '>': 2, '>=': 2, '=': 2, and: 2, or: 2, not: 1, if: 3 };
const START: Expression = { format: 'enmajutsu-expression', version: 1, inputs: [{ name: 'power', meaning: '', value: 2 }], output: { meaning: '' }, expr: ['*', 'power', 2], tests: [] };
const load = (): Expression => { try { const d = JSON.parse(localStorage.getItem(KEY) ?? '') as Expression; expressionProblem(d); return d; } catch { return START; } };

function Node({ e, names, values, set }: { e: Expr; names: string[]; values: Record<string, number>; set: (e: Expr) => void }) {
  const kind = typeof e === 'number' ? '#' : typeof e === 'string' ? `$${e}` : e[0];
  const pick = (k: string) => set(k === '#' ? 0 : k.startsWith('$') ? k.slice(1) : ([k, ...Array.from({ length: ARITY[k]! }, (_, i) => (i ? 0 : e))] as Expr));
  const r = evaluatePart(e, values);
  return (
    <div className="node">
      <select aria-label="Node kind" value={kind} onChange={(x) => pick(x.target.value)}>
        <option value="#">number</option>
        {names.map((n) => <option key={n} value={`$${n}`}>input {n}</option>)}
        {Object.keys(ARITY).map((o) => <option key={o}>{o}</option>)}
        {kind === 'as' && <option>as</option>}
      </select>
      {typeof e === 'number' && <input type="number" aria-label="Number" value={e} onChange={(x) => set(Number(x.target.value))} />}
      <output>{r.failed || `= ${r.value}`}</output>
      {Array.isArray(e) && e.slice(1).map((c, i) => (e[0] === 'as' && i === 0 ? <span key={i}>{String(c)}</span> :
        <Node key={i} e={c as Expr} names={names} values={values} set={(n) => set(e.map((old, j) => (j === i + 1 ? n : old)) as Expr)} />))}
    </div>
  );
}

export function ExpressionLab() {
  const [d, setD] = useState(load);
  const [importError, setImportError] = useState('');
  const save = (next: Expression) => { setD(next); try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* full */ } };
  const values = Object.fromEntries(d.inputs.map((i) => [i.name, i.value]));
  const result = evaluateExpression(d, values);
  const input = (i: number, patch: object) => save({ ...d, inputs: d.inputs.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
  return (
    <section className="expression">
      <h2 className="name">Expression lab</h2>
      {d.inputs.map((x, i) => (
        <p key={i}>
          <input aria-label="Input name" value={x.name} onChange={(e) => input(i, { name: e.target.value })} />
          <input aria-label="Meaning" placeholder="meaning (optional)" value={x.meaning} onChange={(e) => input(i, { meaning: e.target.value })} />
          <input aria-label="Sample value" type="number" value={x.value} onChange={(e) => input(i, { value: Number(e.target.value) })} />
        </p>
      ))}
      <p>
        <button className="btn" onClick={() => save({ ...d, inputs: [...d.inputs, { name: `input_${'abcdefgh'[d.inputs.length] ?? 'z'}`, meaning: '', value: 1 }] })}>Add input</button>
        <button className="btn" disabled={result.value === undefined} onClick={() => save({ ...d, tests: [...d.tests, { inputs: values, expect: result.value! }] })}>Keep as test</button>
      </p>
      <Node e={d.expr} names={d.inputs.map((i) => i.name)} values={values} set={(expr) => save({ ...d, expr })} />
      <p>{result.failed || `Result: ${result.value}`}</p>
      {d.tests.map((t, i) => <p key={i}>{JSON.stringify(t.inputs)} → {t.expect}: {evaluateExpression(d, t.inputs).value === t.expect ? 'passes' : 'fails'}</p>)}
      <details>
        <summary>Saved definition</summary>
        <textarea aria-label="Definition" key={JSON.stringify(d)} defaultValue={JSON.stringify(d, null, 2)} onBlur={(e) => {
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
    </section>
  );
}
