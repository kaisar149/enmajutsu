/** Deterministic ids: one more than the highest existing suffix. No randomness, no clock. */
export function nextId(prefix: string, existing: readonly { id: string }[]): string {
  let max = 0;
  for (const { id } of existing) {
    if (!id.startsWith(`${prefix}-`)) continue;
    const n = Number(id.slice(prefix.length + 1));
    if (Number.isInteger(n) && n > max) max = n;
  }
  return `${prefix}-${max + 1}`;
}
