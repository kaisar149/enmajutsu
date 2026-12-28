import { useMemo, useState } from 'react';
import { conflicts, parseLaw } from '../engine/laws/law';
import { PROFILES, useLaws } from '../state/laws';
import { catalog } from '../state/store';
import { lawVocabulary } from '../engine/laws/vocab';
import domainLaws from '../model/definitions/laws.json';
import type { Law } from '../engine/laws/law';

const check = (text: string) => { try { return { law: parseLaw(text, lawVocabulary(catalog)), error: '' }; } catch (e) { return { law: null, error: (e as Error).message }; } };
const SCOPE = ['World', 'Domain', 'Interaction'];
const STARTER = 'LAW: New law\nSCOPE: world\nWHEN: element = fire\nTHEN: intensity *= 2';

export function Laws() {
  const { profile, entries, setProfile, put } = useLaws();
  const [at, setAt] = useState(0);
  const [showReference, setShowReference] = useState(false);
  const entry = entries[at] ?? entries[0] ?? { text: STARTER, on: false };
  const checked = check(entry.text);
  const parsed = checked.law;
  const activeLaws = entries.flatMap((e) => (e.on ? check(e.text).law ?? [] : []));
  const clash = conflicts(activeLaws);
  const validCount = entries.filter((e) => !!check(e.text).law).length;
  const activeCount = entries.filter((e) => e.on && !!check(e.text).law).length;
  const systemLaws = useMemo(() => (domainLaws as string[]).map((text) => ({ text, ...check(text) })), []);
  const addLaw = () => { const index = entries.length; put(index, { text: STARTER, on: false }); setAt(index); };
  const update = (text: string) => put(at, { ...entry, text });
  const selectEntry = (index: number) => setAt(index);
  const scopeName = (law: Law) => SCOPE[law.scope] ?? 'Unknown';

  return (
    <div className="workbench law-workbench">
      <header className="workbench-heading">
        <div><p className="eyebrow">WORLD SYSTEMS / RULE ENGINE</p><h1 className="workbench-title">Laws</h1><p className="workbench-subtitle">Shape how energy behaves. Compose rules, validate their logic, and control which laws govern the world.</p></div>
        <div className="law-summary"><div><strong>{activeCount.toString().padStart(2, '0')}</strong><span>active</span></div><i /><div><strong>{validCount.toString().padStart(2, '0')}</strong><span>valid</span></div><i /><div><strong>{entries.length.toString().padStart(2, '0')}</strong><span>total</span></div></div>
      </header>

      <div className="law-layout">
        <aside className="law-sidebar">
          <div className="law-sidebar-heading"><div><span className="micro-label">WORLD CONFIGURATION</span><h2>Rule library</h2></div><button className="icon-add" onClick={addLaw} aria-label="Create new law" title="Create new law">+</button></div>
          <label className="profile-field"><span>WORLD PROFILE</span><select value={profile} onChange={(e) => setProfile(e.target.value)}>{Object.keys(PROFILES).map((name) => <option key={name}>{name}</option>)}</select></label>
          <div className="law-list-label"><span>CUSTOM & PROFILE LAWS</span><span>{entries.length}</span></div>
          <div className="law-list" role="listbox" aria-label="World laws">
            {entries.map((item, index) => {
              const result = check(item.text);
              const name = result.law?.name ?? `Untitled rule ${index + 1}`;
              return <button key={index} className="law-list-item" data-selected={index === at} role="option" aria-selected={index === at} onClick={() => selectEntry(index)}>
                <span className={`law-state-dot ${item.on && result.law ? 'is-on' : result.law ? 'is-off' : 'is-invalid'}`} />
                <span className="law-list-copy"><strong>{name}</strong><small>{result.law ? `${scopeName(result.law)} scope · v1` : 'Needs attention'}</small></span>
                <span className="law-list-status">{item.on ? 'ON' : 'OFF'}</span>
              </button>;
            })}
          </div>
          <div className="system-law-block">
            <button className="system-law-heading" aria-expanded={showReference} onClick={() => setShowReference((v) => !v)}><span><span className="micro-label">REFERENCE</span><strong>Domain laws</strong></span><span>{showReference ? '−' : '+'}</span></button>
            {showReference && <div className="system-law-list">{systemLaws.map((item, index) => <article key={index}><strong>{item.law?.name ?? 'Invalid definition'}</strong><span>{item.law ? `${scopeName(item.law)} scope · built in` : item.error}</span></article>)}</div>}
          </div>
          <button className="new-law-button" onClick={addLaw}>＋ <span>Create a law</span></button>
        </aside>

        <main className="law-editor">
          <div className="editor-topline"><div><span className="micro-label">LAW EDITOR</span><span className="editor-index">RULE {String(at + 1).padStart(2, '0')}</span></div><label className="law-enable"><input type="checkbox" checked={!!entry.on} onChange={(e) => put(at, { ...entry, on: e.target.checked })} /><span className="toggle-track" /><span>{entry.on ? 'Enabled in this world' : 'Disabled'}</span></label></div>
          <div className="editor-title-row"><div><h2>{parsed?.name ?? 'Untitled law'}</h2><p>{parsed ? 'Edit the rule source below. Changes are validated as you type.' : 'This rule needs a correction before it can be used.'}</p></div><span className={`validation-pill ${checked.error ? 'invalid' : 'valid'}`}><i />{checked.error ? 'Invalid rule' : 'Valid rule'}</span></div>

          <div className="law-editor-grid">
            <section className="source-panel"><div className="panel-toolbar"><span><i className="source-dot" /> SOURCE DEFINITION</span><span>LAW DSL · TEXT</span></div>
              <div className="law-source-wrap"><div className="line-numbers" aria-hidden="true">{entry.text.split('\n').map((_, index) => <span key={index}>{String(index + 1).padStart(2, '0')}</span>)}</div><textarea className="law-source" aria-label="Law source definition" spellCheck={false} value={entry.text} onChange={(e) => update(e.target.value)} /></div>
              <div className={`validation-message ${checked.error ? 'has-error' : ''}`} role="status"><span className="validation-icon">{checked.error ? '!' : '✓'}</span><span>{checked.error || 'Syntax looks good. This law can be enabled for the current world profile.'}</span></div>
            </section>
            <aside className="law-inspector">
              <div className="inspector-heading"><span className="micro-label">RULE INSPECTOR</span><strong>Live breakdown</strong></div>
              {parsed ? <>
                <div className="inspector-block"><span className="micro-label">SCOPE</span><strong>{scopeName(parsed)}</strong><p>{parsed.domains.length ? parsed.domains.join(' × ') : 'Applies across the world.'}</p></div>
                <div className="inspector-block"><span className="micro-label">CONDITIONS</span>{parsed.when.length ? parsed.when.map((condition, i) => <code key={i}>{'element' in condition ? `element = ${condition.element}` : 'Expression condition'}</code>) : <p>Always applies when its scope is present.</p>}</div>
                <div className="inspector-block"><span className="micro-label">EFFECTS</span>{parsed.then.length ? parsed.then.map((effect, i) => <code key={i}>{effect.prop} {effect.op} {typeof effect.value === 'number' ? (effect.value / 1000).toString() : 'expression'}</code>) : <p>No direct value changes.</p>}{parsed.limit.map((limit, i) => <code key={`limit-${i}`}>limit {limit.prop} {limit.op} …</code>)}{parsed.make && <code>make {parsed.make}</code>}</div>
                <div className="inspector-block"><span className="micro-label">ENERGY COST</span><strong>{typeof parsed.cost === 'number' ? `${parsed.cost / 1000} E` : 'Expression'}</strong><p>Calculated when this rule is applied.</p></div>
              </> : <div className="inspector-error"><span>!</span><strong>Unable to build rule preview</strong><p>Fix the syntax error to see the scope, conditions, effects, and energy cost here.</p></div>}
            </aside>
          </div>

          {clash.length > 0 && <section className="law-conflicts"><div><span className="conflict-mark">!</span><strong>Potential rule conflicts</strong></div>{clash.map((message, index) => <p key={index}>{message}</p>)}</section>}
          <section className="syntax-guide"><div><span className="micro-label">QUICK REFERENCE</span><h3>Building a law</h3></div><div className="syntax-items"><article><code>LAW:</code><span>Name the rule</span></article><article><code>SCOPE:</code><span>world, domain, or interaction</span></article><article><code>WHEN:</code><span>Optional condition</span></article><article><code>THEN:</code><span>Change intensity or stability</span></article><article><code>COST:</code><span>Optional energy cost</span></article><article><code>LIMIT:</code><span>Set a value boundary</span></article></div></section>
        </main>
      </div>
    </div>
  );
}
