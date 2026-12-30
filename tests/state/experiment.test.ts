import { expect, it } from 'vitest';
import {createCatalog} from '../../src/engine/builtins';
import {createCircle} from '../../src/engine/templates';
import {addRune,connect} from '../../src/engine/graph';
import {activate,newDomain} from '../../src/engine/domainLife';
import {blankProperty} from '../../src/engine/propertyDraft';
import {blankOperation} from '../../src/engine/operationDraft';
import {createProject,loadProject,type Experiment} from '../../src/engine/project';
import {checkedLaw} from '../../src/engine/laws/vocab';
import {run} from '../../src/engine/sim/simulate';
import {replay} from '../../src/state/experiment';
import {mix,emitted} from '../../src/engine/sim/packet';

it('mixes custom packet properties and preserves every parent',()=>{
  const a={...emitted(1000,'fire',1),'memory.density':3000,causes:[1,2,3,4,5,6,7,8]};
  const b={...emitted(3000,'fire',9),'memory.density':1000};
  expect(mix(a,b)['memory.density']).toBe(1500);
  expect(mix(a,b).causes).toHaveLength(9);
});

it('transports a custom property into a world law and replays after export',()=>{
  const c=createCatalog();
  const density={...blankProperty('d'),scope:'packet' as const,name:'Density',semantic:'density',defaultText:'0'};
  const memory={...blankProperty('m'),scope:'entity' as const,name:'Memory',semantic:'density',defaultText:'0'};
  const op=blankOperation('o');
  op.name='Encode';
  op.outputs=[{target:'memory.density',expr:3}];
  expect(activate(c,{...newDomain(),id:'memory',name:'Memory'},[density,memory],[op])).toEqual([]);
  expect(()=>checkedLaw('LAW: Invalid\nTHEN: memory.memory = intensity',c,[])).toThrow(/mixes/);
  let circle=createCircle('basic');
  for(const id of ['core.fire-generator','memory.encode','core.output'])
    circle=addRune(circle,c.runes,id,{x:circle.runes.length*60,y:0}).circle;
  for(const i of [0,1]){
    const r=connect(circle,c.runes,{nodeId:circle.runes[i]!.id,portId:'out'},{nodeId:circle.runes[i+1]!.id,portId:'in'});
    if(!r.ok) throw Error(r.reason);
    circle=r.circle;
  }
  const p=createProject([circle],c,{id:'test',name:'Test'},{world:{profile:'Custom'},laws:[{text:'LAW: Remember\nWHEN: memory.density > 0\nTHEN: memory.memory = memory.density',on:true}]});
  const e:Experiment={name:'Memory',builtins:c.builtInDefinitions(),snapshot:JSON.stringify(p),seed:9,rate:1,ticks:60,checkpoints:[20],triggers:[],history:'',result:''};
  const first=replay(e);
  expect(first.state.world.entities['entity-1']!.properties['memory.memory']).toBeGreaterThan(0);
  expect(first.frames.get(20)).toEqual(replay(e,20).state);
  p.experiments.push({...e,result:first.result,history:first.history});
  const loaded=loadProject(JSON.stringify(p),createCatalog());
  if(!loaded.ok) throw Error(loaded.reason);
  const second=replay(loaded.project.experiments[0]!);
  expect(second.verified).toBe(true);
  expect(second.records).toEqual(first.records);
});

it('executes an arrival interaction before release and accounts for its cost',()=>{
  const base={params:{},element:'fire',domains:['a','b'],feeds:['source']};
  const result=run({
    nodes:[
      {...base,id:'source',operationId:'src',behaviour:{kind:'program',source:120}},
      {...base,id:'out',operationId:'out',behaviour:{kind:'program',discharge:true}},
    ],
    links:[{id:'wire',type:'energy',from:'source',to:'out',flow:undefined,ticks:1}],
    reactions:[{id:'arrival',name:'Arrival',version:1,phase:'arrival',domains:['a','b'],participants:[],product:'',priority:1,steps:[{consume:1},{write:'frequency',value:4}]}],
  },2);
  expect(result.state.ledger.cost).toBe(1000);
  expect(result.records.some(r=>r.changes.some(c=>c.property==='frequency'&&c.to===4000))).toBe(true);
});
