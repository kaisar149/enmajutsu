/** A small runtime schema checker. Unknown keys are errors, so nothing is silently dropped on save. */
import type { StorageType } from './types';

export type Check = (value: unknown, path: string) => void;

export class SchemaError extends Error {}
export const fail = (path: string, why: string): never => { throw new SchemaError(`${path || 'file'}: ${why}`); };

export const text: Check = (v, p) => { if (typeof v !== 'string') fail(p, 'expected text'); };
export const id: Check = (v, p) => {
  if (typeof v !== 'string' || !/^[a-z0-9][a-z0-9._-]{0,79}$/.test(v)) fail(p, 'expected an id (lower case letters, digits, . _ -)');
};
export const num: Check = (v, p) => { if (typeof v !== 'number' || !Number.isFinite(v)) fail(p, 'expected a number'); };
export const version: Check = (v, p) => { if (!Number.isInteger(v) || (v as number) < 1) fail(p, 'expected a version of 1 or more'); };
export const bool: Check = (v, p) => { if (typeof v !== 'boolean') fail(p, 'expected true or false'); };
export const oneOf = (...options: string[]): Check => (v, p) => {
  if (typeof v !== 'string' || !options.includes(v)) fail(p, `expected one of ${options.join(', ')}`);
};
export const matching = (pattern: RegExp, what: string): Check => (v, p) => {
  if (typeof v !== 'string' || !pattern.test(v)) fail(p, `expected ${what}`);
};
export const list = (item: Check): Check => (v, p) => {
  if (!Array.isArray(v)) fail(p, 'expected a list');
  (v as unknown[]).forEach((x, i) => item(x, `${p}[${i}]`));
};
export const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
export const object = (required: Record<string, Check>, optional: Record<string, Check> = {}): Check => (v, p) => {
  if (!isRecord(v)) return fail(p, 'expected an object');
  const at = (k: string) => (p ? `${p}.${k}` : k);
  for (const k of Object.keys(v)) if (!Object.hasOwn(required, k) && !Object.hasOwn(optional, k)) fail(at(k), 'unknown field');
  for (const [k, check] of Object.entries(required)) {
    if (!Object.hasOwn(v, k)) fail(at(k), 'missing');
    check(v[k], at(k));
  }
  for (const [k, check] of Object.entries(optional)) if (Object.hasOwn(v, k)) check(v[k], at(k));
};

export function isStorage(type: StorageType, v: unknown): boolean {
  if (type === 'number') return Number.isFinite(v);
  if (type === 'boolean') return typeof v === 'boolean';
  if (type === 'string') return typeof v === 'string';
  return isRecord(v) && Object.keys(v).length === 3 && ['x', 'y', 'z'].every((k) => Number.isFinite(v[k]));
}
