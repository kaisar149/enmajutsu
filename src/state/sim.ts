/** Holds the running simulation. The engine decides behaviour; this only says when to step it. */
import { create } from 'zustand';
import { compile, TICKS_PER_SECOND, type Plan } from '../engine/sim/compile';
import { createState, step, testTrigger, type SimEvent, type SimState } from '../engine/sim/simulate';
import reactions from '../model/definitions/interactions.json';
import type { Reaction } from '../engine/interaction';
import domainLaws from '../model/definitions/laws.json';
import { conflicts, parseLaw } from '../engine/laws/law';
import { lawVocabulary, ownedScopes } from '../engine/laws/vocab';
import { useLaws } from './laws';
import { catalog, useStore } from './store';

const LOG_LIMIT = 200;
export const SPEEDS = [0.25, 0.5, 1, 2, 4] as const;

const planNow = (): { plan: Plan; error: string | null } => {
  try { const entries = useLaws.getState().entries.filter((e) => e.on);
    // Domain laws always hold; the person's laws add to them.
    const laws = [...domainLaws, ...entries.map((e) => e.text)].map((t) => parseLaw(t, lawVocabulary(catalog)));
    const clash = conflicts(laws)[0];
    if (clash) throw new Error(clash);
    return { plan: { ...compile(useStore.getState().circle, catalog), laws, reactions: reactions as Reaction[], scopes: ownedScopes(catalog) }, error: null };
  }
  catch (e) { return { plan: { nodes: [], links: [] }, error: (e as Error).message }; }
};

interface Sim {
  plan: Plan;
  state: SimState;
  running: boolean;
  speed: number;
  log: SimEvent[];
  error: string | null;
  play: () => void;
  pause: () => void;
  advance: (ticks: number) => void;
  reset: () => void;
  trigger: () => void;
  setSpeed: (speed: number) => void;
}

const fresh = () => {
  const { plan, error } = planNow();
  return { plan, error, state: createState(plan), log: [] as SimEvent[], running: false };
};

export const useSim = create<Sim>()((set, get) => ({
  ...fresh(),
  speed: 1,
  play: () => { if (!get().error) set({ running: true }); },
  pause: () => set({ running: false }),
  advance: (ticks) => {
    const { plan, error } = get();
    if (error) return;
    let { state } = get();
    const events: SimEvent[] = [];
    for (let i = 0; i < ticks; i++) {
      const result = step(plan, state);
      state = result.state;
      events.push(...result.events);
    }
    set({ state, log: events.length ? [...get().log, ...events].slice(-LOG_LIMIT) : get().log, running: get().running && !state.halted });
  },
  reset: () => set(fresh()),
  trigger: () => {
    const { plan, state } = get();
    if (!plan.nodes.some((n) => n.behaviour?.fire !== undefined)) return useStore.getState().notify('Add a trigger rune to test.');
    set({ state: testTrigger(plan, state).state });
  },
  setSpeed: (speed) => set({ speed }),
}));

// A run belongs to one circuit. Moving runes or drawing geometry keeps it; changing the circuit resets it.
useStore.subscribe((next, previous) => {
  if (next.circle === previous.circle && next.catalogRevision === previous.catalogRevision) return;
  const { plan, error } = planNow();
  if (error !== useSim.getState().error || JSON.stringify(plan) !== JSON.stringify(useSim.getState().plan)) useSim.getState().reset();
});

useLaws.subscribe(() => {
  const { plan, error } = planNow();
  if (error !== useSim.getState().error || JSON.stringify(plan) !== JSON.stringify(useSim.getState().plan)) useSim.getState().reset();
});

export { TICKS_PER_SECOND };
