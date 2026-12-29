import { useMemo, useRef, useState, type CSSProperties } from 'react';
import { DomainForm, STATE_LABEL } from './DomainForm';
import { isBuiltIn, isEditable } from '../engine/domainLife';
import { createDraft, downloadDomain, importDomainFile, newVersionDraft, setDeprecated, useDomains } from '../state/domains';
import { ExpressionEditor, ExpressionSide, useExpression } from './ExpressionLab';
import { compatibility } from '../engine/compat';
import { inspect, type Severity } from '../engine/inspect';
import { parseLaw, type Law } from '../engine/laws/law';
import { useRules } from '../state/rules';
import { useLaws } from '../state/laws';
import { lawVocabulary } from '../engine/laws/vocab';
import { catalog, useStore } from '../state/store';
import type { DomainDefinition } from '../model/types';
import { SidePanel } from './SidePanel';
import type { Panels } from './panels';

const EFFECT = { high: 'No loss expected', moderate: 'Around 10% energy leakage', low: 'Intensity is distorted', critical: 'Containment may fail' };
const LABEL: Record<Severity, string> = { problem: 'Problem', warning: 'Warning', note: 'Note' };
const VIEWS = ['Definition', 'Compare', 'Expression lab'] as const;

/** A domain's own colour, or else that of its first rune, preferring a source. */
function colourOf(domain: DomainDefinition): string | undefined {
  if (domain.colour) return domain.colour;
  const runes = catalog.runes.list().filter((r) => r.operations.some((o) => catalog.operations.get(o.id, o.version)?.domain === domain.id));
  return (runes.find((r) => r.category === 'Sources') ?? runes[0])?.colour;
}
const dot = (domain: DomainDefinition) => { const c = colourOf(domain); return c ? <i className="dot" style={{ '--c': c } as CSSProperties} /> : null; };

export function Domains({ panels }: { panels: Panels }) {
  useStore((s) => s.catalogRevision);
  const all = catalog.domains.list();
  const [selectedId, setSelectedId] = useState(all[0]?.id ?? '');
  const [compareId, setCompareId] = useState(all[1]?.id ?? all[0]?.id ?? '');
  const [view, setView] = useState<(typeof VIEWS)[number]>('Definition');
  const [draftKey, setDraftKey] = useState<string>();
  const [version, setVersion] = useState<number>();
  const { drafts, deprecated } = useDomains();
  const file = useRef<HTMLInputElement>(null);
  const expression = useExpression();
  const entries = useLaws((s) => s.entries);
  const rules = useRules((s) => s.rules);
  const vocab = useMemo(() => lawVocabulary(catalog, rules.properties), [rules]);
  const laws = [...rules.laws, ...entries.filter((e) => e.on).map((e) => e.text)].flatMap((source): Law[] => {
    try { return [parseLaw(source, vocab)]; } catch { return []; }
  });
  const latest = all.find((d) => d.id === selectedId) ?? all[0]!;
  const selected = (version && catalog.domains.get(latest.id, version)) || latest;
  const draft = view === 'Definition' ? drafts.find((d) => d.key === draftKey) : undefined;
  const isDeprecated = (d: DomainDefinition) => deprecated.includes(`${d.id}@${d.version}`);
  const stateOf = (d: DomainDefinition) => (isDeprecated(d) ? 'Deprecated' : 'Active');
  const show = (id: string) => { setSelectedId(id); setVersion(undefined); setDraftKey(undefined); };
  const open = (key: string) => { setDraftKey(key); setView('Definition'); };
  const title = view === 'Expression lab' ? 'Expression lab' : draft ? draft.def.name || 'New domain' : selected.name;
  const compare = all.find((d) => d.id === compareId) ?? selected;

  const properties = selected.properties.map((ref) => catalog.properties.get(ref.id, ref.version)).filter((x) => !!x);
  const operations = selected.operations.map((ref) => catalog.operations.get(ref.id, ref.version)).filter((x) => !!x);
  const result = compatibility(selected, compare, laws);
  const elements = (id: string) => catalog.operations.list().filter((op) => op.domain === id)
    .flatMap((op) => op.outputs.flatMap((port) => port.acceptedElements ?? []));
  const left = elements(selected.id), right = elements(compare.id);
  const reactions = rules.reactions.filter((r) => r.participants.every((p) => [...left, ...right].includes(p))
    && r.participants.some((p) => left.includes(p)) && r.participants.some((p) => right.includes(p)));
  const authoredHere = [...new Map(all.flatMap((d) => d.interactions.flatMap((x) => (x.version === undefined ? [] : catalog.interactions.get(x.id, x.version) ?? []))).map((i) => [i.id, i])).values()];
  const between = authoredHere.filter((i) => i.domains?.includes(selected.id) && i.domains.includes(compare.id));
  const findings = inspect(catalog, [selected, compare], { laws: laws.map((l) => l.name), pins: rules.interactions ?? [] });
  const count = (s: Severity) => findings.filter((f) => f.severity === s).length;
  const options = all.map((d) => <option key={d.id} value={d.id}>{d.name}{isDeprecated(d) ? ' (deprecated)' : ''}</option>);

  return (
    <div className="workspace">
      <SidePanel side="left" label="Domain library" {...panels.left}>
        {all.map((domain) => (
          <button key={domain.id} className="list-item pick" aria-current={(!draft && domain.id === selected.id) || undefined} onClick={() => show(domain.id)}>
            <b>{dot(domain)}{domain.name}</b><span>v{domain.version} · {stateOf(domain)}</span>
          </button>
        ))}
        {drafts.map((d) => (
          <button key={d.key} className="list-item pick" aria-current={d.key === draft?.key || undefined} onClick={() => open(d.key)}>
            <b>{dot(d.def)}{d.def.name || 'New domain'}</b><span>v{d.def.version} · {STATE_LABEL[d.state]}</span>
          </button>
        ))}
        <button className="add-slot" onClick={() => open(createDraft())}>New domain</button>
        <button className="add-slot" onClick={() => file.current!.click()}>Import domain</button>
        <input ref={file} type="file" accept=".json,application/json" hidden aria-label="Import domain file"
          onChange={(e) => { const picked = e.target.files?.[0]; e.target.value = ''; if (picked) void importDomainFile(picked).then((id) => { if (id) { show(id); setView('Definition'); } }); }} />
      </SidePanel>
      <main className="centre">
        <div className="toolbar">
          <h1 className="toolbar-title">{title}</h1>
          <span className="spacer" />
          <div className="segmented" role="group" aria-label="Domain view">
            {VIEWS.map((v) => <button key={v} aria-pressed={view === v} onClick={() => setView(v)}>{v}</button>)}
          </div>
        </div>
        <div className="page">
          {draft && <DomainForm key={draft.key} draft={draft} onActivated={show} />}
          {view === 'Definition' && !draft && <>
            <div className="row wrap">
              {catalog.domains.versions(selected.id).length > 1 && <label className="row">Version
                <select value={selected.version} onChange={(e) => setVersion(Number(e.target.value))}>
                  {catalog.domains.versions(selected.id).map((v) => <option key={v} value={v}>{v}</option>)}
                </select>
              </label>}
              {isEditable(catalog, selected.id) && <>
                <button className="btn" onClick={() => open(newVersionDraft(selected.id))}>New version</button>
                <button className="btn" onClick={() => setDeprecated(selected, !isDeprecated(selected))}>{isDeprecated(selected) ? 'Reactivate' : 'Deprecate'}</button>
              </>}
              {!isBuiltIn(catalog, selected.id) && <button className="btn" onClick={() => downloadDomain(selected)}>Export</button>}
              {!isEditable(catalog, selected.id) && <span className="hint">{isBuiltIn(catalog, selected.id) ? 'Built-in domains are read only.' : 'The Expression lab manages this domain.'}</span>}
            </div>
            <p>{selected.description}</p>
            <h3>Capabilities</h3>
            {operations.length ? <div className="defs">{operations.map((op) => <article className="def" key={`${op.id}@${op.version}`}>
              <b>{op.name}</b><span>{op.operationType} · {op.executionMode} · v{op.version}</span>
            </article>)}</div> : <p className="hint">No operations are registered for this domain.</p>}
            <h3>Properties</h3>
            {properties.length ? <div className="defs">{properties.map((p) => <article className="def" key={`${p.id}@${p.version}`}>
              <b>{p.name}</b><span>{p.type} · {p.scope} · {p.semantic} · default {typeof p.defaultValue === 'object' ? Object.values(p.defaultValue).join(', ') : String(p.defaultValue)}{p.unit && p.unit !== '1' ? ` ${p.unit}` : ''}</span>
              <span className="hint">{p.minimum === undefined && p.maximum === undefined ? '' : `range ${p.minimum ?? '…'} to ${p.maximum ?? '…'} · `}{p.mutable ? 'changeable' : 'fixed'} · v{p.version}{p.domain === selected.id ? '' : ` · reused from ${all.find((d) => d.id === p.domain)?.name ?? p.domain}`}</span><p className="hint">{p.description}</p>
            </article>)}</div> : <p className="hint">No properties are registered for this domain.</p>}
          </>}
          {view === 'Compare' && <>
            <div className="row wrap">
              <label className="row">Domain A <select value={selected.id} onChange={(e) => setSelectedId(e.target.value)}>{options}</select></label>
              <label className="row">Domain B <select value={compare.id} onChange={(e) => setCompareId(e.target.value)}>{options}</select></label>
              <span className="hint">Evaluated with active world laws</span>
            </div>
            <div className="defs">
              <article className="def"><span>Declared</span><b>{result.declared ? 'Compatible' : 'Not declared'}</b></article>
              <article className="def"><span>Interaction laws</span><b>{result.interactions.length}</b><span>{result.interactions.join(', ') || 'None apply.'}</span></article>
              <article className="def"><span>Energy cost per 100 E</span><b>{Number.isFinite(result.cost) ? `${result.cost.toFixed(1)} E` : '—'}</b><span>{result.affordable ? 'Trial cost can be paid.' : 'Trial exceeds available energy.'}</span></article>
              <article className="def"><span>Stability</span><b>{result.stability}</b><span>{EFFECT[result.stability]}</span></article>
            </div>
            <h3>Inspector</h3>
            <p role="status">{count('problem')} problems, {count('warning')} warnings, {count('note')} notes.</p>
            {findings.length > 0 && <ul aria-label="Findings">{findings.map((f) => <li key={`${f.subject}: ${f.explanation}`}>
              <b>{LABEL[f.severity]}: {f.subject}.</b> {f.explanation} <span className="hint">{f.remediation}</span>
            </li>)}</ul>}
            <h3>Property gaps</h3>
            {Object.entries(result.missing).map(([name, missing]) => <p key={name}>{name}: <span className="hint">{missing.length ? missing.join(', ') : 'none missing'}</span></p>)}
            <h3>Authored interactions</h3>
            {between.length ? between.map((i) => <p key={i.id}>{i.name}: <span className="hint">needs {i.domains!.join(' + ')}{i.participants.length ? `, elements ${i.participants.join(' + ')}` : ''} · v{i.version}</span></p>) : <p className="hint">No interaction joins these two domains.</p>}
            <h3>Possible reactions</h3>
            {reactions.length ? reactions.map((r) => <p key={r.id}>{r.name}: <span className="hint">{r.participants.join(' + ')}</span></p>) : <p className="hint">No registered reaction uses elements from both domains.</p>}
          </>}
          {view === 'Expression lab' && <ExpressionEditor {...expression} />}
        </div>
      </main>
      <SidePanel side="right" label="Domain inspector" {...panels.right}>
        {view === 'Expression lab' ? <ExpressionSide {...expression} /> : draft ? <>
          <h2 className="name">{draft.def.name || 'New domain'}</h2>
          <dl className="facts"><dt>State</dt><dd>{STATE_LABEL[draft.state]}</dd><dt>Version</dt><dd>{draft.def.version}</dd><dt>Properties</dt><dd>{draft.own?.length ?? 0} own, {draft.def.properties.length} reused</dd><dt>Operations</dt><dd>{(draft.ops?.length ?? 0) + draft.def.operations.length}</dd></dl>
          <p className="hint">Drafts stay in this browser until activated.</p>
        </> : <>
          <h2 className="name">{selected.name}</h2>
          <dl className="facts">
            <dt>State</dt><dd>{stateOf(selected)}</dd>
            <dt>Version</dt><dd>{selected.version}</dd>
            <dt>Id</dt><dd>{selected.id}</dd>
            <dt>Author</dt><dd>{selected.author || 'Unknown'}</dd>
            <dt>Operations</dt><dd>{operations.length}</dd>
            <dt>Properties</dt><dd>{properties.length}</dd>
            <dt>Tags</dt><dd>{selected.tags.join(', ') || 'None'}</dd>
            <dt>Compatible</dt><dd>{selected.compatibleDomains.map((id) => all.find((d) => d.id === id)?.name ?? id).join(', ') || 'None declared'}</dd>
          </dl>
        </>}
      </SidePanel>
    </div>
  );
}
