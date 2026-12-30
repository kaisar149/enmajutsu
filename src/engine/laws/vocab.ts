import { meaningProblem } from '../../model/meaning';
import type { Expr } from '../../model/program';
import { parseLaw, type Law } from './law';

import type { Owned } from '../world';
import type { Catalog } from '../registry';
import type { Ref } from '../../model/types';

/** The newest version of each property, except where a project pins an older one. */
export const properties = (catalog: Catalog, pins: readonly Ref[]) =>
  catalog.properties.list().map((p) => { const pin = pins.find((x) => x.id === p.id); return (pin && catalog.properties.get(p.id, pin.version)) || p; });

/** Numeric registry properties a law can name, with defaults in thousandths. */
export const lawVocabulary = (catalog: Catalog, pins: readonly Ref[] = []): Record<string, number> => Object.fromEntries(
  properties(catalog, pins)
    .filter((p) => p.type === 'number' && (/^[a-z_]+$/.test(p.id) && p.scope !== 'packet' || /^[a-z][a-z0-9-]*\.[a-z0-9-]+$/.test(p.id)) && typeof p.defaultValue === 'number')
    .map((p) => [p.id, Math.round((p.defaultValue as number) * 1000)]),
);

/** Properties that outlive a release, and which object keeps each. A time rate also drives its region's clock. */
export const ownedScopes = (catalog: Catalog, pins: readonly Ref[] = []): Record<string, Owned> => Object.fromEntries(
  properties(catalog, pins).flatMap((p) => (p.scope === 'entity' || p.scope === 'region' || p.scope === 'world' ? [[p.id, { scope: p.scope, rate: p.semantic === 'time-rate' }]] : [])),
);

/** Apply operation semantics to laws involving authored properties.
 * Legacy built-ins use implicit domain conversions. */
export function checkedLaw(text:string,catalog:Catalog,pins:readonly Ref[]){
  const law=parseLaw(text,lawVocabulary(catalog,pins));
  const defs=properties(catalog,pins);
  const meanings=Object.fromEntries(defs.map(p=>[p.id,p.semantic]));
  const units=Object.fromEntries(defs.flatMap(p=>p.unit?[[p.id,p.unit]]:[]));
  type Value=Law['cost'];
  const convert=(v:Value):Expr=>typeof v==='object'?[v.op,convert(v.a),convert(v.b)]:v;
  const custom=(v:Value):boolean=>typeof v==='object'?custom(v.a)||custom(v.b):typeof v==='string'&&v.includes('.');
  const checks:Expr[]=[];
  for(const change of [...law.then,...law.limit]){
    if(!custom(change.prop)&&!custom(change.value)) continue;
    const value=convert(change.value);
    checks.push(['==',change.prop,change.op==='*='?['*',change.prop,value]:value]);
  }
  for(const c of law.when) if('left' in c && (custom(c.left)||custom(c.right))) checks.push(['==',convert(c.left),convert(c.right)]);
  const problem=meaningProblem(custom(law.cost)?[{consume:convert(law.cost)}]:[],checks,meanings,units);
  if(problem) throw Error(law.name+' '+problem);
  return law;
}
