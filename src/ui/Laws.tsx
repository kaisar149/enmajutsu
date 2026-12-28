import { useState } from 'react';
import { conflicts, parseLaw } from '../engine/laws/law';
import { PROFILES, useLaws } from '../state/laws';
import { catalog } from '../state/store';
import { lawVocabulary } from '../engine/laws/vocab';

const check = (text: string) => { try { return { law: parseLaw(text, lawVocabulary(catalog)), error: '' }; } catch (e) { return { law: null, error: (e as Error).message }; } };

export function Laws() {
  const { profile, entries, setProfile, put } = useLaws();
  const [at, setAt] = useState(0);
  const entry = entries[at] ?? entries[0] ?? { text: '', on: false };
  const { error } = check(entry.text);
  const clash = conflicts(entries.flatMap((e) => (e.on ? check(e.text).law ?? [] : [])));
  return (
    <div className="laws">
      <div className="list" role="group" aria-label="Laws">
        <label>World profile <select value={profile} onChange={(e) => setProfile(e.target.value)}>{Object.keys(PROFILES).map((p) => <option key={p}>{p}</option>)}</select></label>
        {entries.map((e, i) => (
          <button key={i} className="btn name" aria-current={i === at || undefined} onClick={() => setAt(i)}>{check(e.text).law?.name ?? 'Invalid law'}{e.on ? ' · on' : ''}</button>
        ))}
        <button className="slot" onClick={() => { put(entries.length, { text: 'LAW: New law\nWHEN: element = fire\nTHEN: intensity *= 2', on: false }); setAt(entries.length); }}>New law</button>
      </div>
      <main>
        <label><input type="checkbox" checked={entry.on} onChange={(e) => put(at, { ...entry, on: e.target.checked })} /> Enabled</label>
        <textarea className="name" aria-label="Law text" spellCheck={false} value={entry.text} onChange={(e) => put(at, { ...entry, text: e.target.value })} />
        <p role="status">{[error || 'This law is valid.', ...clash].join(' ')}</p>
      </main>
    </div>
  );
}
