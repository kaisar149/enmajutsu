/** Holds the running simulation. The engine decides behaviour; this only says when to step it. */
import { create } from 'zustand';
import { compile, TICKS_PER_SECOND, type Plan } from '../engine/sim/compile';
import { createState, step, testTrigger, type CausalRecord, type SimEvent, type SimState } from '../engine/sim/simulate';
import { authored, pinned } from '../engine/rules';
import { useRules } from './rules';
import { conflicts } from '../engine/laws/law';
import { checkedLaw, ownedScopes } from '../engine/laws/vocab';
import { useLaws } from './laws';
import { catalog, useStore } from './store';

const LOG_LIMIT = 200;
const RECORD_LIMIT = 2000;
export const SPEEDS = [0.25, 0.5, 1, 2, 4] as const;

const planNow = (): { plan: Plan; error: string | null } => {
  try { const entries = useLaws.getState().entries.filter((e) => e.on);
    // Domain laws always hold; the person's laws add to them.
    return { plan: makePlan(useStore.getState().circle, catalog, useRules.getState().rules, entries), error: null }; }
  catch (e) { return { plan: { nodes: [], links: [] }, error: (e as Error).message }; }
};

interface Sim {
  plan: Plan;
  state: SimState;
  running: boolean;
  speed: number;
  log: SimEvent[];
  /** Live preview only. The Lab records its own full run. */
  records: CausalRecord[];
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
  return { plan, error, state: createState(plan), log: [] as SimEvent[], records: [] as CausalRecord[], running: false };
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
    const records: CausalRecord[] = [];
    for (let i = 0; i < ticks; i++) {
      const result = step(plan, state);
      state = result.state;
      events.push(...result.events);
      records.push(...result.records);
    }
    set({ state, records: [...get().records, ...records].slice(-RECORD_LIMIT), log: events.length ? [...get().log, ...events].slice(-LOG_LIMIT) : get().log, running: get().running && !state.halted });
  },
  reset: () => set(fresh()),
  trigger: () => {
    const { plan, state } = get();
    if (!plan.nodes.some((n) => n.behaviour?.fire !== undefined)) return useStore.getState().notify('Add a trigger rune to test.');
    const result = testTrigger(plan, state);
    set({ state: result.state, records: [...get().records, ...result.records].slice(-RECORD_LIMIT) });
  },
  setSpeed: (speed) => set({ speed }),
}));

// A run belongs to one circuit. Moving runes or drawing geometry keeps it; changing the circuit resets it.
useStore.subscribe((next, previous) => {
  if (next.circle === previous.circle && next.catalogRevision === previous.catalogRevision) return;
  const { plan, error } = planNow();
  if (error !== useSim.getState().error || JSON.stringify(plan) !== JSON.stringify(useSim.getState().plan)) useSim.getState().reset();
});

const replan = () => {
  const { plan, error } = planNow();
  if (error !== useSim.getState().error || JSON.stringify(plan) !== JSON.stringify(useSim.getState().plan)) useSim.getState().reset();
};
useLaws.subscribe(replan);
useRules.subscribe(replan);

export { TICKS_PER_SECOND };

export function makePlan(circle: import('../model/types').MagicCircle, catalog: import('../engine/registry').Catalog, input: import('../engine/rules').Rules, entries: {text:string}[]): Plan {
    const rules = pinned(input, catalog);
    const laws = [...rules.laws, ...entries.map((e) => e.text)].map((t) => checkedLaw(t,catalog,rules.properties));
    const clash = conflicts(laws)[0];
    if (clash) throw new Error(clash);
    const custom = authored(rules, catalog);
    return { ...compile(circle, catalog), defaults:Object.fromEntries(rules.properties.flatMap(r=>{
      const p=catalog.properties.get(r.id,r.version);
      return p && p.scope!=='rune' && r.id.includes('.') && typeof p.defaultValue==='number'?[[r.id,Math.round(p.defaultValue*1000)]]:[];
    })), laws, reactions: [...rules.reactions, ...custom.reactions], operations: custom.operations, scopes: ownedScopes(catalog, rules.properties) };
  }
