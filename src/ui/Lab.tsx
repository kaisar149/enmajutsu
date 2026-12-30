import { useState } from 'react';
import { snapshot, useLab } from '../state/persistence';
import { catalog } from '../state/store';
import { replay } from '../state/experiment';
import type { Experiment } from '../engine/project';
import './lab.css';

type Run = ReturnType<typeof replay>;
function Summary({run,name}:{run:Run;name:string}){
  const {state,events}=run;
  return <article><strong>{name} ? {state.tick} ticks</strong>
    <p>{events.length} events ? {run.records.length} records</p>
    {Object.entries(state.ledger).map(([k,v])=><div key={k}>{k} <b>{v/1000} E</b></div>)}
    {Object.entries(state.world.entities).map(([key,v])=><div key={key}>{key} {JSON.stringify(v.properties)}</div>)}
    <details><summary>Final state (raw units)</summary><pre>{JSON.stringify(state,null,2)}</pre></details></article>
}

export function Lab({back}:{back:()=>void}){
  const runs=useLab(s=>s.runs);
  const [initialRate,L]=useState(1);
  const [seed,S]=useState(1), [ticks,T]=useState(120), [rate,R]=useState(1);
  const [active,A]=useState<{e:Experiment;run:Run}>();
  const [other,B]=useState<{e:Experiment;run:Run}>();
  const [message,M]=useState(''), [tick,K]=useState(0), [id,I]=useState(0), [filter,F]=useState('');
  const [name,N]=useState('');
  function attempt(fn:()=>void){try{M('');fn()}catch(err){M(String(err))}}
  function show(e:Experiment,run=replay(e)){
    A({e,run}); K(e.ticks); I(0); F('');
    M(run.verified?'Replay matches saved state and events.':'Replay differs from saved results.');
  }
  function save(batch:Experiment[]){
    const next=[...batch,...runs];
    if(new Blob([JSON.stringify({...snapshot(),experiments:next})]).size>4900000) throw Error('Project full. Export it and remove older runs before recording more.');
    useLab.setState({runs:next});
  }
  function record(rates:number[],base?:Experiment){
    if(rate<0 || rate>10 || initialRate<0 || initialRate>10 || !Number.isInteger(ticks) || ticks<1) throw Error('Use positive whole ticks and rates from 0 to 10.');
    const source=base?.snapshot??JSON.stringify(snapshot());
    const batch=rates.map((rate,i)=>{
      const e:Experiment={builtins:base?.builtins??catalog.builtInDefinitions(),snapshot:source,seed:base?.seed??seed,rate:base?.rate??rate,initialRate:base?(base.initialRate??1):initialRate,
        adjustments:base?[...(base.adjustments??[]).filter(a=>a.tick<tick),{tick,rate}]:[],ticks:base?tick+ticks:ticks,
        name:base?base.name+' ? '+tick:(name.trim()||'Run '+(runs.length+i+1))+' ?'+rate,
        checkpoints:base?[tick]:[],triggers:base?[...base.triggers.filter(t=>t<tick),tick]:[],history:'',result:''};
      const run=replay(e);
      return {e:{...e,history:run.history,result:run.result},run};
    });
    if(batch.some(x=>x.e.triggers.length>128 || (x.e.adjustments?.length??0)>128)) throw Error('Branch depth reached.');
    save(batch.map(x=>x.e));
    const first=batch[0]!;
    show(first.e,{...first.run,verified:true});B(batch[1]);M('Recorded '+batch.length+' run(s).');
  }
  const current=active && runs.includes(active.e)?active:undefined;
  const records=current?.run.records??[];
  const index=new Map(records.map(r=>[r.id,r]));
  const selected=records.find(r=>r.id===id && r.tick<=tick);
  const visible=records.filter(r=>r.tick<=tick && (!filter || JSON.stringify(r).toLowerCase().includes(filter.toLowerCase())));
  return <main className="lab"><aside><h2>Experiment Lab</h2>
    <button className="btn" onClick={back}>Open the circle</button>
    <label>Name<input value={name} onChange={e=>N(e.target.value)}/></label>
    <label>Seed<input type="number" value={seed} onChange={e=>S(+e.target.value)}/></label>
    <label>Ticks<input type="number" value={ticks} onChange={e=>T(+e.target.value)}/></label>
    <label>Initial local time rate<input type="number" step=".1" value={initialRate} onChange={e=>L(+e.target.value)}/></label>
    <label>Source multiplier<input type="number" step=".1" value={rate} onChange={e=>R(+e.target.value)}/></label>
    <button className="btn primary" onClick={()=>attempt(()=>record([rate]))}>Run experiment</button>
    <button className="btn" onClick={()=>attempt(()=>record([rate/2,rate,rate*1.5]))}>Sweep ?? ? 1? ? 1??</button>
    <h3>Saved runs</h3>{runs.map((e,i)=><article key={i}>{e.name} ? seed {e.seed}
      <div><button className="btn" onClick={()=>attempt(()=>show(e))}>Replay</button>
      <button className="btn" onClick={()=>attempt(()=>B({e,run:replay(e)}))}>Compare</button>
      <button className="btn" onClick={()=>{if(confirm('Remove '+e.name+'?')){useLab.setState({runs:runs.filter(x=>x!==e)});B(undefined)}}}>Remove</button></div></article>)}
    </aside><section><p role="status">{message}</p>
    {!current?<><h2>Record a baseline</h2><p>Run the current circle from tick zero. Each run keeps its own definitions, laws, seed and event log. Sweep source output to compare three runs.</p></>:<>
    <div className="comparisons"><Summary run={current.run} name={current.e.name}/>{other&&runs.includes(other.e)&&<Summary run={other.run} name={other.e.name}/>}</div>
    <h3>Timeline ? tick {tick}</h3>
    <input aria-label="Rewind" type="range" min={0} max={current.e.ticks} value={tick} onChange={e=>K(+e.target.value)}/>
    <button className="btn" onClick={()=>attempt(()=>B({e:current.e,run:replay(current.e,tick)}))}>Inspect state at tick {tick}</button>
    <button className="btn" onClick={()=>attempt(()=>{
      const e={...current.e,checkpoints:[...new Set([...current.e.checkpoints,tick])]};
      const run=replay(e);useLab.setState({runs:runs.map(x=>x===current.e?e:x)});A({e,run});
    })}>Save checkpoint</button>
    {current.e.checkpoints.map(t=><button className="btn" key={t} onClick={()=>K(t)}>Tick {t}</button>)}
    <button className="btn" onClick={()=>attempt(()=>record([rate],current.e))}>Branch with trigger ? +{ticks} ticks</button>
    <p>Branches keep the original seed and history through the selected tick, then apply the source multiplier and pulse the triggers.</p>
    <details><summary>Events through tick {tick}</summary><pre>{JSON.stringify(current.run.events.filter(e=>e.tick<=tick),null,2)}</pre></details>
    <h3>Effects and causes</h3><input placeholder="Search growth, rune or law" value={filter} onChange={e=>F(e.target.value)}/>
    <select size={8} aria-label="Effects" value={id} onChange={e=>I(+e.target.value)}>{visible.slice(-500).reverse().map(r=><option key={r.id} value={r.id}>{r.tick} ? #{r.id} {r.runeId} {r.action} {r.changes.map(c=>c.property).join(', ')}</option>)}</select>
    {visible.length>500&&<small>Latest 500 matches. Rewind or narrow the search.</small>}
    {selected&&<article><strong>#{id} ? {selected.operationId} ? {selected.runeId} ? tick {selected.tick}</strong>
      <p>{selected.action} {selected.event} ? {selected.cost/1000} E</p>
      {selected.changes.map((c,i)=><div key={i}>{c.property} {c.from/1000} ? {c.to/1000}</div>)}
      <p>{[...selected.laws,...selected.constraints].join(' ? ')}</p>
      {selected.causes.length?'Caused by ':'Origin'}{selected.causes.map(c=><button className="btn" key={c} onClick={()=>I(c)}>#{c} {index.get(c)?.operationId}</button>)}</article>}
    </>}</section></main>
}
