/**
 * Units as dimensions. "E/s" is energy per second; "×", "x", "1" and "ratio" have no dimension;
 * any other symbol is its own base dimension. There is no scaling: ms and s are simply different.
 */
export type Dimension = Record<string, number>;

const NONE = new Set(['', '1', '×', 'x', 'ratio']);
/** An older file did not say. An unknown unit is not checked, as before units were required. */
export const UNKNOWN_UNIT = '?';
export const UNIT_PATTERN = /^(\?|([\p{L}×1]{1,12})([·*/][\p{L}×1]{1,12}){0,4})$/u;

export function dimension(unit: string): Dimension {
  const out: Dimension = {};
  let sign = 1;
  for (const part of unit.split(/([·*/])/)) {
    if (part === '/') sign = -1;
    else if (part === '·' || part === '*') sign = 1;
    else if (!NONE.has(part)) {
      const [base, power] = part === 'Hz' ? ['s', -1] : [part, 1];
      out[base] = (out[base] ?? 0) + sign * power;
      if (!out[base]) delete out[base];
    }
  }
  return out;
}

export const combine = (a: Dimension, b: Dimension, sign: 1 | -1): Dimension => {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) { out[k] = (out[k] ?? 0) + sign * v; if (!out[k]) delete out[k]; }
  return out;
};

export const describe = (d: Dimension): string => Object.entries(d).map(([k, v]) => (v === 1 ? k : `${k}^${v}`)).join('·') || 'no unit';
export const same = (a: Dimension, b: Dimension): boolean => Object.keys({ ...a, ...b }).every((k) => a[k] === b[k]);
