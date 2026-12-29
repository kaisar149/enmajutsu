import { activateDraft, deleteDraft, editDraft, useDomains, validateDraft, type Draft } from '../state/domains';
import { DEFAULT_COLOUR } from '../engine/domainLife';
import { PropertyEditor } from './PropertyEditor';
import { OperationEditor } from './OperationEditor';
import { InteractionEditor } from './InteractionEditor';

export const STATE_LABEL = { draft: 'Draft', validated: 'Validated', invalid: 'Invalid' } as const;

export function DomainForm({ draft, onActivated }: { draft: Draft; onActivated: (id: string) => void }) {
  const problems = useDomains((s) => s.problems[draft.key]) ?? [];
  const { def, key } = draft;
  const bad = (field: string) => problems.some((p) => p.location === field) || undefined;
  return (
    <div className="domain-form" key={key}>
      <label>Name<input className="name" value={def.name} aria-invalid={bad('name')} onChange={(e) => editDraft(key, { name: e.target.value })} /></label>
      <label>Id<input value={def.id} aria-invalid={bad('id')} disabled={def.version > 1} onChange={(e) => editDraft(key, { id: e.target.value })} /></label>
      <label>Description<textarea className="name" rows={3} value={def.description} onChange={(e) => editDraft(key, { description: e.target.value })} /></label>
      <label>Author<input value={def.author} onChange={(e) => editDraft(key, { author: e.target.value })} /></label>
      <label>Tags, separated by commas<input defaultValue={def.tags.join(', ')}
        onChange={(e) => editDraft(key, { tags: e.target.value.split(',').map((t) => t.trim()).filter(Boolean) })} /></label>
      <label>Colour<input type="color" value={def.colour ?? DEFAULT_COLOUR} onChange={(e) => editDraft(key, { colour: e.target.value })} /></label>
      <PropertyEditor draft={draft} />
      <OperationEditor draft={draft} />
      <InteractionEditor draft={draft} />
      <div className="row wrap">
        <button className="btn" onClick={() => validateDraft(key)}>Validate</button>
        <button className="btn primary" disabled={draft.state !== 'validated'} onClick={() => { const made = activateDraft(key); if (made) onActivated(made.id); }}>Activate</button>
        <button className="btn danger" onClick={() => deleteDraft(key)}>Delete draft</button>
      </div>
      <div role="status">
        {draft.state === 'validated' && <p>Passed. Activating makes version {def.version} permanent.</p>}
        {draft.state === 'invalid' && (problems.length
          ? <ul>{problems.map((p, i) => <li key={i}>{p.location.startsWith('interaction.') ? `${draft.ix?.find((x) => p.location === `interaction.${x.key}`)?.name || 'Unnamed interaction'}: ` : p.location.startsWith('operation.') ? `${draft.ops?.find((x) => p.location === `operation.${x.key}`)?.name || 'Unnamed operation'}: ` : p.location.startsWith('property.') ? `${draft.own?.find((x) => p.location.startsWith(`property.${x.key}.`))?.name || 'Unnamed property'}: ` : ''}{p.explanation} <span className="hint">{p.remediation}</span></li>)}</ul>
          : <p>Validate again to see what is wrong.</p>)}
      </div>
    </div>
  );
}
