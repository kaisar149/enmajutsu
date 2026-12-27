/** Deterministic priority queue: by tick, then priority (higher first), then order of scheduling. */
export interface Scheduled<T> { tick: number; priority: number; seq: number; item: T }

export const before = <T>(a: Scheduled<T>, b: Scheduled<T>): number => a.tick - b.tick || b.priority - a.priority || a.seq - b.seq;

/** The queue is a sorted array so it stays plain data inside the simulation state. */
export function schedule<T>(queue: Scheduled<T>[], entry: Scheduled<T>): void {
  let low = 0, high = queue.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (before(queue[mid]!, entry) <= 0) low = mid + 1; else high = mid;
  }
  queue.splice(low, 0, entry);
}
