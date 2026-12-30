import { Catalog } from '../engine/registry';
import { createCatalog } from '../engine/builtins';
import { loadProject, type Experiment } from '../engine/project';
import { createState, step, testTrigger, type CausalRecord, type SimEvent, type SimState } from '../engine/sim/simulate';
import { makePlan } from './sim';

export function replay(e: Experiment, until=e.ticks) {
  if(!Number.isInteger(until) || until<0 || until>e.ticks || !Number.isFinite(e.rate)) throw Error('Invalid run range');
  const catalog = e.builtins ? new Catalog([e.builtins]) : createCatalog();
  const loaded = loadProject(e.snapshot, catalog);
  if (!loaded.ok) throw Error(loaded.reason);
  const p = loaded.project;
  const plan = makePlan(p.circles[0]!, catalog, p.rules, p.laws.filter(l=>l.on));
  const sources=plan.nodes.map(n=>n.behaviour?.source);
  function setRate(rate:number){
  for (const [index,n] of plan.nodes.entries()) {
    const source = sources[index];
    if (source !== undefined) n.behaviour = {...n.behaviour!, source:rate===1?source:['*',source,rate]};
  }
  }
  setRate(e.rate);
  if (!Number.isInteger(e.ticks) || e.ticks<1 || e.ticks>3600 || !Number.isInteger(e.seed) || e.seed<0 || e.seed>4294967295 || e.rate<0 || e.rate>10)
    throw Error('Use 1?3600 ticks, a 32-bit unsigned seed and a source multiplier from 0 to 10.');
  const records:CausalRecord[] = [], events:SimEvent[] = [];
  const frames = new Map<number,SimState>();
  let state = createState(plan,e.seed);
  state.world.regions['region-1']!.rate=Math.round((e.initialRate??1)*1000);
  for(let i=0;i<=until;i++){
    for(const a of e.adjustments??[]) if(a.tick===i) setRate(a.rate);
    if(e.triggers.includes(i)){
      const trigger = testTrigger(plan,state);
      state = trigger.state;
      records.push(...trigger.records);
    }
    if(i%60===0 || e.checkpoints.includes(i) || i===e.ticks) frames.set(i,state);
    if(i===until) break;
    const next=step(plan,state);
    records.push(...next.records);
    events.push(...next.events);
    state=next.state;
    if(state.halted || records.length>100000) throw Error('Simulation limit reached. Reduce duration or circuit size.');
  }
  const history=JSON.stringify(events);
  const result=JSON.stringify(state);
  return {records,events,frames,state,history,result,verified:history===e.history && result===e.result};
}
