/**
 * A saved mathematical expression: plain data, evaluated without any editor.
 * Numbers are integer thousandths; * and / truncate towards zero. Division by zero, magnitudes over
 * 1e15, missing inputs, results below zero or outside the declared range all fail with a reason.
 */
import { runProgram } from '../engine/sim/program';
import { meaningProblem } from './meaning';
import { programProblem, type Expr } from './program';

export interface Expression {
  format: 'enmajutsu-expression';
  version: 1;
  inputs: { name: string; meaning: string; value: number }[];
  output: { meaning: string; min?: number; max?: number };
  expr: Expr;
  tests: { inputs: Record<string, number>; expect: number }[];
}

export function expressionProblem(d: Expression): string {
  const names = d.inputs.map((i) => i.name);
  if (new Set(names).size !== names.length || names.some((n) => !/^[a-z_]+$/.test(n))) return 'Input names must be different, in lowercase letters and underscores.';
  const reserved = names.find((n) => ['quantity', 'intensity', 'stability', 'temperature', 'frequency'].includes(n));
  if (reserved) return `${reserved} is a packet value; choose another input name.`;
  const shape = programProblem([{ let: 'result', value: d.expr }], names);
  if (shape) return shape.replace('step 1', 'The expression');
  const meanings = Object.fromEntries(d.inputs.map((i) => [i.name, i.meaning]));
  return meaningProblem([{ let: 'result', value: ['+', ['as', d.output.meaning, 0], d.expr] }], [], meanings);
}

/** Works for any subtree, which is how the inspector shows intermediate values. */
export function evaluatePart(e: Expr, values: Record<string, number>): { value?: number; failed: string } {
  const params = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, Math.round(v * 1000)]));
  const r = runProgram([{ write: 'temperature', value: e }], { quantity: 0, intensity: 0, stability: 0, temperature: 0, frequency: 0 }, params);
  // The temperature slot clamps; a negative or capped result is reported, not hidden.
  const sign = runProgram([{ require: ['>=', e, 0], reason: 'result is below zero' }], { quantity: 0, intensity: 0, stability: 0, temperature: 0, frequency: 0 }, params);
  const failed = r.failed || sign.failed || (r.capped.length ? 'result is too large' : '');
  return failed ? { failed } : { value: r.writes.temperature! / 1000, failed: '' };
}

export function evaluateExpression(d: Expression, values: Record<string, number>): { value?: number; failed: string } {
  const problem = expressionProblem(d);
  if (problem) return { failed: problem };
  const missing = d.inputs.find((i) => !Number.isFinite(values[i.name]));
  if (missing) return { failed: `missing input ${missing.name}` };
  const r = evaluatePart(d.expr, values);
  const { min = -Infinity, max = Infinity } = d.output;
  return r.value !== undefined && (r.value < min || r.value > max) ? { failed: `result ${r.value} is outside the declared range` } : r;
}
