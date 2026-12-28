import { useMemo, useState, type CSSProperties } from 'react';
import { ExpressionLab } from './ExpressionLab';
import { compatibility } from '../engine/compat';
import { parseLaw, type Law } from '../engine/laws/law';
import reactions from '../model/definitions/interactions.json';
import domainLaws from '../model/definitions/laws.json';
import { useLaws } from '../state/laws';
import { lawVocabulary } from '../engine/laws/vocab';
import { catalog } from '../state/store';
import type { DomainDefinition } from '../model/types';

const EFFECT = { high: 'No loss expected', moderate: 'Around 10% energy leakage', low: 'Intensity is distorted', critical: 'Containment may fail' };
const PALETTE: Record<string, string> = { temporal: '#b69ae0', biological: '#8fc98a', physical: '#b8a58a', spatial: '#7fc7c4' };

export function Domains() {
  const all = catalog.domains.list();
  const [selectedId, setSelectedId] = useState(all[0]?.id ?? '');
  const [compareId, setCompareId] = useState(all[1]?.id ?? all[0]?.id ?? '');
  const [showCompare, setShowCompare] = useState(true);
  const [showExpression, setShowExpression] = useState(false);
  const entries = useLaws((s) => s.entries);
  const vocab = useMemo(() => lawVocabulary(catalog), []);
  const laws = [...domainLaws, ...entries.filter((e) => e.on).map((e) => e.text)].flatMap((source): Law[] => {
    try { return [parseLaw(source, vocab)]; } catch { return []; }
  });
  const selected = all.find((d) => d.id === selectedId) ?? all[0];
  const compare = all.find((d) => d.id === compareId) ?? all[1] ?? selected;
  if (!selected) return <div className="workbench-empty"><h1 className="name">No domains registered</h1><p className="hint">Load a definition package to populate the Domain library.</p></div>;

  const refs = (domain: DomainDefinition) => ({
    properties: domain.properties.map((ref) => catalog.properties.get(ref.id, ref.version)).filter((x) => !!x),
    operations: domain.operations.map((ref) => catalog.operations.get(ref.id, ref.version)).filter((x) => !!x),
  });
  const detail = refs(selected);
  const result = compatibility(selected, compare ?? selected, laws);
  const elements = (id: string) => catalog.operations.list().filter((op) => op.domain === id)
    .flatMap((op) => op.outputs.flatMap((port) => port.acceptedElements ?? []));
  const leftElements = elements(selected.id), rightElements = elements(compare?.id ?? selected.id);
  const reactionList = (reactions as { name: string; participants: string[] }[]).filter((reaction) =>
    reaction.participants.every((part) => [...leftElements, ...rightElements].includes(part)) &&
    reaction.participants.some((part) => leftElements.includes(part)) && reaction.participants.some((part) => rightElements.includes(part)));
  const colour = PALETTE[selected.id] ?? '#b69ae0';

  return (
    <div className="workbench domain-workbench">
      <header className="workbench-heading">
        <div><p className="eyebrow">WORLD SYSTEMS / REGISTRY</p><h1 className="workbench-title">Domains</h1><p className="workbench-subtitle">Explore the forces that shape a world, their capabilities, and how they combine.</p></div>
        <div className="heading-stat"><strong>{all.length.toString().padStart(2, '0')}</strong><span>registered domains</span></div>
      </header>

      <section className="domain-library" aria-label="Domain library">
        <div className="section-heading"><div><h2>Domain library</h2><p>Choose a domain to inspect its definition.</p></div><span className="section-count">{all.length} AVAILABLE</span></div>
        <div className="domain-grid">
          {all.map((domain) => {
            const data = refs(domain);
            const active = domain.id === selected.id;
            const tone = PALETTE[domain.id] ?? '#b69ae0';
            return <button key={domain.id} className="domain-card" data-active={active} style={{ '--domain-tone': tone } as CSSProperties}
              aria-pressed={active} onClick={() => setSelectedId(domain.id)}>
              <span className="domain-card-top"><span className="domain-glyph" aria-hidden="true">{domain.name.slice(0, 1)}</span><span className="domain-version">V{domain.version}</span></span>
              <strong>{domain.name}</strong><span className="domain-card-description">{domain.description}</span>
              <span className="domain-card-meta"><span>{data.operations.length} {data.operations.length === 1 ? 'operation' : 'operations'}</span><span>{data.properties.length} properties</span></span>
            </button>;
          })}
        </div>
      </section>

      <section className="domain-detail" style={{ '--domain-tone': colour } as CSSProperties}>
        <div className="detail-banner">
          <div className="detail-mark" aria-hidden="true">{selected.name.slice(0, 1)}</div>
          <div className="detail-title"><p className="eyebrow">DOMAIN DEFINITION · VERSION {selected.version}</p><h2>{selected.name}</h2><p>{selected.description}</p></div>
          <div className="detail-author"><span>DEFINED BY</span><strong>{selected.author || 'Unknown'}</strong><span className="definition-id">{selected.id}</span></div>
        </div>
        <div className="domain-detail-grid">
          <div className="detail-section">
            <div className="section-heading compact"><div><h3>Capabilities</h3><p>Registered operations and behaviours.</p></div></div>
            {detail.operations.length ? <div className="capability-list">{detail.operations.map((op) => <article className="capability-row" key={`${op.id}@${op.version}`}>
              <span className="capability-symbol">↗</span><div><strong>{op.name}</strong><span>{op.operationType} · {op.executionMode} execution</span></div><code>v{op.version}</code>
            </article>)}</div> : <p className="empty-note">No operations are registered for this domain.</p>}
          </div>
          <div className="detail-section">
            <div className="section-heading compact"><div><h3>Properties</h3><p>Values this domain can read or modify.</p></div></div>
            {detail.properties.length ? <div className="property-grid">{detail.properties.map((property) => <article className="property-card" key={`${property.id}@${property.version}`}>
              <span>{property.scope ?? 'rune'} · {property.semantic}</span><strong>{property.name}</strong><p>{property.description}</p><code>{String(property.defaultValue)}{property.unit ? ` ${property.unit}` : ''}</code>
            </article>)}</div> : <p className="empty-note">No properties are registered for this domain.</p>}
          </div>
        </div>
        <div className="domain-foot">
          <div><span className="micro-label">TAGS</span><div className="tag-row">{selected.tags.length ? selected.tags.map((tag) => <span className="domain-tag" key={tag}>{tag}</span>) : <span className="empty-note">No tags</span>}</div></div>
          <div><span className="micro-label">DECLARED COMPATIBILITY</span><div className="tag-row">{selected.compatibleDomains.length ? selected.compatibleDomains.map((id) => <span className="domain-tag compatible" key={id}>{all.find((d) => d.id === id)?.name ?? id}</span>) : <span className="empty-note">None declared</span>}</div></div>
        </div>
      </section>

      <section className="compatibility-workbench">
        <button className="section-heading compare-toggle" aria-expanded={showCompare} onClick={() => setShowCompare((v) => !v)}>
          <div><h2>Interaction analysis</h2><p>Run a rules-based compatibility check between two domains.</p></div><span className="toggle-indicator">{showCompare ? '−' : '+'}</span>
        </button>
        {showCompare && <>
          <div className="compare-selectors">
            <label><span>DOMAIN A</span><select value={selected.id} onChange={(e) => setSelectedId(e.target.value)}>{all.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
            <span className="compare-cross">×</span>
            <label><span>DOMAIN B</span><select value={compare?.id ?? ''} onChange={(e) => setCompareId(e.target.value)}>{all.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
            <span className="analysis-note">Evaluated with active world laws</span>
          </div>
          <div className="analysis-results">
            <article className="analysis-result primary-result"><span className="micro-label">DECLARED COMPATIBILITY</span><strong className={result.declared ? 'status-good' : 'status-muted'}>{result.declared ? 'Compatible' : 'Not declared'}</strong><p>{result.declared ? 'At least one domain declares this pairing.' : 'Neither domain declares the other as compatible.'}</p></article>
            <article className="analysis-result"><span className="micro-label">INTERACTION LAWS</span><strong>{result.interactions.length}</strong><p>{result.interactions.length ? result.interactions.join(', ') : 'No interaction-scope laws apply.'}</p></article>
            <article className="analysis-result"><span className="micro-label">ENERGY COST / 100 E</span><strong>{Number.isFinite(result.cost) ? `${result.cost.toFixed(1)} E` : '—'}</strong><p>{result.affordable ? 'Trial cost can be paid.' : 'Trial exceeds available energy.'}</p></article>
            <article className="analysis-result"><span className="micro-label">STABILITY</span><strong className={`stability-${result.stability}`}>{result.stability}</strong><p>{EFFECT[result.stability]}</p></article>
          </div>
          <div className="analysis-lower">
            <div><span className="micro-label">PROPERTY GAPS</span>{Object.entries(result.missing).map(([name, missing]) => <p className="gap-row" key={name}><strong>{name}</strong><span>{missing.length ? missing.join(', ') : 'No missing properties'}</span></p>)}</div>
            <div><span className="micro-label">POSSIBLE REACTIONS</span>{reactionList.length ? reactionList.map((reaction) => <p className="reaction-row" key={reaction.name}><strong>{reaction.name}</strong><span>{reaction.participants.join(' + ')}</span></p>) : <p className="empty-note">No registered reaction uses elements from both domains.</p>}</div>
          </div>
        </>}
      </section>

      <section className="compatibility-workbench expression-workbench">
        <button className="section-heading compare-toggle" aria-expanded={showExpression} onClick={() => setShowExpression((v) => !v)}>
          <div><h2>Expression laboratory</h2><p>Build and evaluate reusable expressions for rule behaviour.</p></div><span className="toggle-indicator">{showExpression ? '−' : '+'}</span>
        </button>
        {showExpression && <div className="expression-workbench-body"><ExpressionLab /></div>}
      </section>
    </div>
  );
}
