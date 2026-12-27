const PATHS = {
  undo: 'M6 3L3 6l3 3M3 6h6a4 4 0 0 1 0 8H7',
  redo: 'M10 3l3 3-3 3M13 6H7a4 4 0 0 0 0 8h2',
  plus: 'M8 3v10M3 8h10',
  minus: 'M3 8h10',
  fit: 'M3 6V3h3M10 3h3v3M13 10v3h-3M6 13H3v-3',
  close: 'M4 4l8 8M12 4l-8 8',
  pin: 'M6 2h4l-.5 5 2.5 3H4l2.5-3zM8 10v4',
  library: 'M3 3h4v4H3zM9 3h4v4H9zM3 9h4v4H3zM9 9h4v4H9z',
  inspect: 'M3 4h10M3 8h10M3 12h10M6 2v4M10 6v4M7 10v4',
  up: 'M4 10l4-4 4 4',
  down: 'M4 6l4 4 4-4',
};

export function Icon({ name }: { name: keyof typeof PATHS }) {
  return <svg className="ic" viewBox="0 0 16 16" aria-hidden="true"><path d={PATHS[name]} /></svg>;
}
