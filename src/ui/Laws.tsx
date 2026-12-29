import { useState } from 'react';
import { conflicts, parseLaw, type Law } from '../engine/laws/law';
import { PROFILES, useLaws } from '../state/laws';
import { catalog } from '../state/store';
import { lawVocabulary } from '../engine/laws/vocab';
import { useRules } from '../state/rules';
import { SidePanel } from './SidePanel';
import type { Panels } from './panels';

const check = (text: string) => { try { return { law: parseLaw(text, lawVocabulary(catalog, useRules.getState().rules.properties)), error: '' }; } catch (e) { return { law: null, error: (e as Error).message }; } };
const SCOPE = ['World', 'Domain', 'Interaction'];
const STARTER = 'LAW: New law\nSCOPE: world\nWHEN: element = fire\nTHEN: intensity *= 2';
const scopeName = (law: Law) => SCOPE[law.scope] ?? 'Unknown';
const amount = (value: unknown) => (typeof value === 'number' ? String(value / 1000) : 'expression');

export function Laws({ panels }: { panels: Panels }) {
  const { profile, entries, setProfile, put } = useLaws();
  const builtIn = useRules((s) => s.rules.laws);
  const [at, setAt] = useState(0);
  const entry = entries[at] ?? entries[0] ?? { text: STARTER, on: false };
  const { law: parsed, error } = check(entry.text);
  const clash = conflicts(entries.flatMap((e) => (e.on ? check(e.text).law ?? [] : [])));
  const addLaw = () => { put(entries.length, { text: STARTER, on: false }); setAt(entries.length); };

  return (
    <div className="workspace">
      <SidePanel side="left" label="Rule library" {...panels.left}>
        <label className="field">World profile
          <select value={profile} onChange={(e) => setProfile(e.target.value)}>{Object.keys(PROFILES).map((name) => <option key={name}>{name}</option>)}</select>
        </label>
        <h3 className="label">Your laws</h3>
        {entries.map((item, index) => {
          const { law } = check(item.text);
          return (
            <button key={index} className="list-item pick" aria-current={index === at || undefined} onClick={() => setAt(index)}>
              <b>{law?.name ?? `Untitled rule ${index + 1}`}</b><span>{!law ? 'Invalid' : item.on ? 'On' : 'Off'}</span>
            </button>
          );
        })}
        <button className="add-slot" onClick={addLaw}>Create a law</button>
        <details>
          <summary className="label">Domain laws</summary>
          {builtIn.map((text) => { const { law, error: why } = check(text); return <p key={text}>{law?.name ?? why} <span className="hint">{law ? `${scopeName(law)}, built in` : ''}</span></p>; })}
        </details>
      </SidePanel>
      <main className="centre">
        <div className="toolbar">
          <h1 className="toolbar-title">{parsed?.name ?? 'Untitled law'}</h1>
          <span className="spacer" />
          <label className="check"><input type="checkbox" checked={entry.on} onChange={(e) => put(at, { ...entry, on: e.target.checked })} />Enabled</label>
        </div>
        <textarea className="law-text" aria-label="Law source definition" spellCheck={false} value={entry.text} onChange={(e) => put(at, { ...entry, text: e.target.value })} />
        <section className="dock law-status" aria-label="Validation">
          <p role="status" className={error ? 'error-text' : ''}>{error || 'Valid rule.'}</p>
          {clash.map((message) => <p key={message} className="error-text">{message}</p>)}
        </section>
      </main>
      <SidePanel side="right" label="Law inspector" {...panels.right}>
        {parsed ? <dl className="facts">
          <dt>Scope</dt><dd>{scopeName(parsed)}{parsed.domains.length ? `: ${parsed.domains.join(' × ')}` : ''}</dd>
          <dt>When</dt><dd>{parsed.when.map((c) => ('element' in c ? `element = ${c.element}` : 'a condition')).join(' and ') || 'Always'}</dd>
          <dt>Effects</dt>
          <dd>
            {parsed.then.map((e, i) => <div key={i}>{e.prop} {e.op} {amount(e.value)}</div>)}
            {parsed.limit.map((l, i) => <div key={`limit-${i}`}>{l.prop} {l.op} {amount(l.value)} (limit)</div>)}
            {parsed.make && <div>make {parsed.make}</div>}
          </dd>
          <dt>Cost</dt><dd>{typeof parsed.cost === 'number' ? `${parsed.cost / 1000} E` : 'expression'}</dd>
        </dl> : <p className="hint">Fix the rule to see its breakdown.</p>}
        <h3 className="label">Building a law</h3>
        <dl className="facts">
          <dt>LAW:</dt><dd>Name the rule</dd>
          <dt>SCOPE:</dt><dd>world, domain or interaction</dd>
          <dt>WHEN:</dt><dd>Optional condition</dd>
          <dt>THEN:</dt><dd>Change intensity or stability</dd>
          <dt>COST:</dt><dd>Optional energy cost</dd>
          <dt>LIMIT:</dt><dd>Set a boundary</dd>
        </dl>
      </SidePanel>
    </div>
  );
}
