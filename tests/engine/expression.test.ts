import { expect, it } from 'vitest';
import { evaluateExpression, expressionProblem, type Expression } from '../../src/model/expression';

const d: Expression = {
  format: 'enmajutsu-expression', version: 1, output: { meaning: '', max: 100 }, tests: [],
  inputs: [{ name: 'mana', meaning: '', value: 0 }, { name: 'heat', meaning: 'temperature', value: 0 }],
  expr: ['if', ['and', ['>', 'mana', 1], ['not', ['>', 'heat', 50]]], ['clamp', ['*', 'mana', 3], 0, 10], 0],
};
it('evaluates a saved branching expression without any editor', () => {
  const saved = JSON.parse(JSON.stringify(d)) as Expression;
  expect(evaluateExpression(saved, { mana: 2, heat: 0 })).toEqual({ value: 6, failed: '' });
  expect(evaluateExpression(saved, { mana: 9, heat: 0 }).value).toBe(10);
  expect(evaluateExpression(saved, { mana: 9, heat: 60 }).value).toBe(0);
});
it('fails with a reason', () => {
  expect(expressionProblem({ ...d, expr: ['+', 'heat', ['as', 'time-rate', 1]] })).toContain('mixes');
  expect(evaluateExpression({ ...d, expr: ['/', 1, 0] }, { mana: 1, heat: 1 }).failed).toBe('division by zero');
  expect(evaluateExpression({ ...d, expr: ['-', 0, 1] }, { mana: 1, heat: 1 }).failed).toContain('below zero');
  expect(evaluateExpression({ ...d, expr: 200 }, { mana: 1, heat: 1 }).failed).toContain('range');
  expect(evaluateExpression(d, { mana: 1 }).failed).toContain('missing');
});
