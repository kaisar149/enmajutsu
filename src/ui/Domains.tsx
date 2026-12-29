import { useMemo, useState, type CSSProperties } from 'react';
import { ExpressionEditor, ExpressionSide, useExpression } from './ExpressionLab';
import { compatibility } from '../engine/compat';
import { parseLaw, type Law } from '../engine/laws/law';
import { useRules } from '../state/rules';
import { useLaws } from '../state/laws';
import { lawVocabulary } from '../engine/laws/vocab';
import { catalog, useStore } from '../state/store';
import type { DomainDefinition } from '../model/types';
import { SidePanel } from './SidePanel';
import type { Panels } from './panels';

const EFFECT = { high: 'No loss expected', moderate: 'Around 10% energy leakage', low: 'Intensity is distorted', critical: 'Containment may fail' };
const VIEWS = ['Definition', 'Compare', 'Expression lab'] as const;

/** A domain takes the colour of its first rune, preferring a source. */
function colourOf(domain: DomainDefinition): string | undefined {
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
  const expression = useExpression();
  const entries = useLaws((s) => s.entries);
  const rules = useRules((s) => s.rules);
  const vocab = useMemo(() => lawVocabulary(catalog, rules.properties), [rules]);
  const laws = [...rules.laws, ...entries.filter((e) => e.on).map((e) => e.text)].flatMap((source): Law[] => {
    try { return [parseLaw(source, vocab)]; } catch { return []; }
  });
  const selected = all.find((d) => d.id === selectedId) ?? all[0]!;
  const compare = all.find((d) => d.id === compareId) ?? selected;

  const properties = selected.properties.map((ref) => catalog.properties.get(ref.id, ref.version)).filter((x) => !!x);
  const operations = selected.operations.map((ref) => catalog.operations.get(ref.id, ref.version)).filter((x) => !!x);
  const result = compatibility(selected, compare, laws);
  const elements = (id: string) => catalog.operations.list().filter((op) => op.domain === id)
    .flatMap((op) => op.outputs.flatMap((port) => port.acceptedElements ?? []));
  const left = elements(selected.id), right = elements(compare.id);
  const reactions = rules.reactions.filter((r) => r.participants.every((p) => [...left, ...right].includes(p))
    && r.participants.some((p) => left.includes(p)) && r.participants.some((p) => right.includes(p)));
  const options = all.map((d) => <option key={d.id} value={d.id}>{d.name}</option>);

  return (
    <div className="workspace">
      <SidePanel side="left" label="Domain library" {...panels.left}>
        {all.map((domain) => (
          <button key={domain.id} className="list-item pick" aria-current={domain.id === selected.id || undefined} onClick={() => setSelectedId(domain.id)}>
            <b>{dot(domain)}{domain.name}</b><span>v{domain.version}</span>
          </button>
        ))}
      </SidePanel>
      <main className="centre">
        <div className="toolbar">
          <h1 className="toolbar-title">{view === 'Expression lab' ? 'Expression lab' : selected.name}</h1>
          <span className="spacer" />
          <div className="segmented" role="group" aria-label="Domain view">
            {VIEWS.map((v) => <button key={v} aria-pressed={view === v} onClick={() => setView(v)}>{v}</button>)}
          </div>
        </div>
        <div className="page">
          {view === 'Definition' && <>
            <p>{selected.description}</p>
            <h3>Capabilities</h3>
            {operations.length ? <div className="defs">{operations.map((op) => <article className="def" key={`${op.id}@${op.version}`}>
              <b>{op.name}</b><span>{op.operationType} · {op.executionMode} · v{op.version}</span>
            </article>)}</div> : <p className="hint">No operations are registered for this domain.</p>}
            <h3>Properties</h3>
            {properties.length ? <div className="defs">{properties.map((p) => <article className="def" key={`${p.id}@${p.version}`}>
              <b>{p.name}</b><span>{p.scope} · {p.semantic} · default {String(p.defaultValue)}{p.unit && p.unit !== '1' ? ` ${p.unit}` : ''}</span><p className="hint">{p.description}</p>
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
            <h3>Property gaps</h3>
            {Object.entries(result.missing).map(([name, missing]) => <p key={name}>{name}: <span className="hint">{missing.length ? missing.join(', ') : 'none missing'}</span></p>)}
            <h3>Possible reactions</h3>
            {reactions.length ? reactions.map((r) => <p key={r.id}>{r.name}: <span className="hint">{r.participants.join(' + ')}</span></p>) : <p className="hint">No registered reaction uses elements from both domains.</p>}
          </>}
          {view === 'Expression lab' && <ExpressionEditor {...expression} />}
        </div>
      </main>
      <SidePanel side="right" label="Domain inspector" {...panels.right}>
        {view === 'Expression lab' ? <ExpressionSide {...expression} /> : <>
          <h2 className="name">{selected.name}</h2>
          <dl className="facts">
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
