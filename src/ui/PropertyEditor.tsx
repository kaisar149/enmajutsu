import type { ReactNode } from 'react';
import { buildProperties, DEFAULT_TEXT, SCOPES, TYPES, type DraftProperty } from '../engine/propertyDraft';
import type { PropertyScope, StorageType } from '../model/types';
import { addProperty, editDraft, editProperty, removeProperty, type Draft } from '../state/domains';
import { catalog, useStore } from '../state/store';

const CHANGE = { new: 'New', changed: 'Changed', unchanged: 'Unchanged' };

export function PropertyEditor({ draft }: { draft: Draft }) {
  useStore((s) => s.catalogRevision);
  const { def, key, own = [] } = draft;
  const built = buildProperties(catalog, def, own);
  const domainName = (id: string) => catalog.domains.get(id)?.name ?? id;
  const reusable = catalog.properties.list().filter((p) => p.domain !== def.id && !def.properties.some((r) => r.id === p.id));
  const meanings = [...new Set(catalog.properties.list().map((p) => p.semantic))].sort();

  const card = (p: DraftProperty, n: number) => {
    const set = (patch: Partial<DraftProperty>) => editProperty(key, p.key, patch);
    const errors = (field: string) => built.problems.filter((x) => x.location === `property.${p.key}.${field}`);
    const outcome = built.outcome[p.key];
    const field = (name: string, label: string, control: (invalid: true | undefined) => ReactNode) => {
      const found = errors(name), errorId = `${key}-${p.key}-${name}`;
      return (
        <div>
          <label>{label}{control(found.length ? true : undefined)}</label>
          {found.map((x) => <p key={x.explanation} id={errorId} className="field-error">{x.explanation} {x.remediation}</p>)}
        </div>
      );
    };
    const text = (name: string, label: string, prop: 'name' | 'semantic' | 'unit' | 'defaultText' | 'minText' | 'maxText', extra: object = {}) =>
      field(name, label, (invalid) => <input {...extra} value={p[prop]} aria-invalid={invalid} aria-describedby={invalid && `${key}-${p.key}-${name}`} onChange={(e) => set({ [prop]: e.target.value })} />);
    return (
      <fieldset key={p.key} className="property">
        <legend className="name">{p.name || `Property ${n}`}</legend>
        <p className="hint">{outcome ? `${CHANGE[outcome.change]} · ${outcome.id} · version ${outcome.version}` : 'Not ready to publish'}</p>
        <div className="property-grid">
          {text('name', 'Property name', 'name', { className: 'name' })}
          {field('type', 'Storage type', () => <select value={p.type} onChange={(e) => { const type = e.target.value as StorageType; set({ type, defaultText: DEFAULT_TEXT[type] }); }}>{TYPES.map((t) => <option key={t}>{t}</option>)}</select>)}
          {text('semantic', 'Meaning', 'semantic', { list: 'meanings' })}
          {p.type === 'number' && text('unit', 'Unit', 'unit')}
          {field('scope', 'Scope', () => <select value={p.scope} onChange={(e) => set({ scope: e.target.value as PropertyScope })}>{SCOPES.map((s) => <option key={s}>{s}</option>)}</select>)}
          {p.type === 'boolean'
            ? field('default', 'Default', () => <select value={p.defaultText} onChange={(e) => set({ defaultText: e.target.value })}><option>false</option><option>true</option></select>)
            : text('default', 'Default', 'defaultText')}
          {p.type === 'number' && <>{text('minimum', 'Minimum', 'minText', { placeholder: 'none' })}{text('maximum', 'Maximum', 'maxText', { placeholder: 'none' })}</>}
        </div>
        {p.scope === 'packet' && <p className="hint">Energy packets cannot carry custom values yet.</p>}
        <label>What it is<input className="name" value={p.description} onChange={(e) => set({ description: e.target.value })} /></label>
        <div className="row wrap">
          <label className="check"><input type="checkbox" checked={p.mutable} onChange={(e) => set({ mutable: e.target.checked })} />Can be changed</label>
          <span className="spacer" />
          <button type="button" className="btn danger" aria-label={`Remove ${p.name || `property ${n}`}`} onClick={() => removeProperty(key, p.key)}>Remove</button>
        </div>
      </fieldset>
    );
  };

  return (
    <section className="properties" aria-label="Properties">
      <h3>Properties</h3>
      <datalist id="meanings">{meanings.map((m) => <option key={m} value={m} />)}</datalist>
      {own.map((p, i) => card(p, i + 1))}
      <button type="button" className="add-slot" onClick={() => addProperty(key)}>Add property</button>
      <h3>Reused from other domains</h3>
      {def.properties.map((r) => {
        const p = catalog.properties.get(r.id, r.version);
        return (
          <div key={r.id} className="row def">
            <span><b>{p?.name ?? r.id}</b><span>{p ? `${domainName(p.domain)} · ${p.semantic}${p.unit ? ` · ${p.unit}` : ''} · v${r.version}` : 'Not available'}</span></span>
            <span className="spacer" />
            <button type="button" className="btn" aria-label={`Stop reusing ${p?.name ?? r.id}`} onClick={() => editDraft(key, { properties: def.properties.filter((x) => x.id !== r.id) })}>Remove</button>
          </div>
        );
      })}
      <select aria-label="Reuse a property" value="" onChange={(e) => {
        const p = catalog.properties.get(e.target.value);
        if (p) editDraft(key, { properties: [...def.properties, { id: p.id, version: p.version }] });
      }}>
        <option value="" disabled>Reuse a property…</option>
        {reusable.map((p) => <option key={p.id} value={p.id}>{domainName(p.domain)}: {p.name}</option>)}
      </select>
    </section>
  );
}
