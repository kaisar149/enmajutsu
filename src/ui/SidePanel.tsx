import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon } from './icons';

const CLOSE_DELAY = 300;

/**
 * A 300px side panel, either pinned in the layout or auto-hidden behind a button in its gutter.
 * A hidden panel stays mounted (visibility only), so a drag that starts in it survives its closing.
 */
export function SidePanel({ side, label, pinned, onPin, children }: {
  side: 'left' | 'right'; label: string; pinned: boolean; onPin: (pinned: boolean) => void; children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const panel = useRef<HTMLElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const inside = useRef(false);

  const cancel = () => window.clearTimeout(timer.current);
  const fieldFocused = () => {
    const active = document.activeElement;
    return !!active && !!panel.current?.contains(active) && active.matches('input, select, textarea');
  };
  const closeSoon = () => {
    cancel();
    timer.current = window.setTimeout(() => { if (!inside.current && !fieldFocused()) setOpen(false); }, CLOSE_DELAY);
  };
  useEffect(() => cancel, []);
  useEffect(() => { if (pinned) setOpen(false); }, [pinned]);

  const body = (
    <aside
      ref={panel}
      className={`panel ${side}${pinned ? '' : ' floating'}${!pinned && !open ? ' closed' : ''}`}
      aria-label={label}
      onPointerEnter={() => { inside.current = true; cancel(); }}
      onPointerLeave={() => { inside.current = false; if (!pinned) closeSoon(); }}
      onBlur={(e) => { if (!pinned && !e.currentTarget.contains(e.relatedTarget)) closeSoon(); }}
      onFocus={cancel}
      onKeyDown={(e) => {
        // A field uses Escape to restore its value; a second Escape then closes the panel.
        if (pinned || e.key !== 'Escape' || (e.target as Element).matches('input, select')) return;
        e.stopPropagation();
        setOpen(false);
        opener.current?.focus();
      }}
    >
      <div className="panel-head">
        <h2 className="panel-title">{label}</h2>
        <button className="icon-btn" aria-label={`Pin ${label.toLowerCase()}`} title={pinned ? 'Unpin to auto-hide' : 'Pin open'}
          aria-pressed={pinned} onClick={() => onPin(!pinned)}><Icon name="pin" /></button>
      </div>
      {children}
    </aside>
  );

  const gutter = (
    <div className={`gutter ${pinned ? 'slim' : ''}`}>
      {!pinned && (
        <button ref={opener} className="icon-btn" aria-label={`Show ${label.toLowerCase()}`} aria-expanded={open}
          onPointerEnter={() => { cancel(); setOpen(true); }}
          onPointerLeave={() => closeSoon()}
          onClick={() => { cancel(); setOpen(true); }}>
          <Icon name={side === 'left' ? 'library' : 'inspect'} />
        </button>
      )}
    </div>
  );

  // Stable keys keep the panel mounted when pinning changes. The open button precedes the panel in tab order.
  return side === 'left'
    ? <>{pinned ? [<div key="p" className="slot">{body}</div>, <div key="g" className="slot">{gutter}</div>] : [<div key="g" className="slot">{gutter}</div>, <div key="p" className="slot">{body}</div>]}</>
    : <><div key="g" className="slot">{gutter}</div><div key="p" className="slot">{body}</div></>;
}
