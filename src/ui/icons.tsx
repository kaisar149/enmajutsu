const PATHS = {
  undo: 'M6 3L3 6l3 3M3 6h6a4 4 0 0 1 0 8H7',
  redo: 'M10 3l3 3-3 3M13 6H7a4 4 0 0 0 0 8h2',
  plus: 'M8 3v10M3 8h10',
  minus: 'M3 8h10',
  fit: 'M3 6V3h3M10 3h3v3M13 10v3h-3M6 13H3v-3',
  close: 'M4 4l8 8M12 4l-8 8',
};

export function Icon({ name }: { name: keyof typeof PATHS }) {
  return <svg className="ic" viewBox="0 0 16 16" aria-hidden="true"><path d={PATHS[name]} /></svg>;
}
