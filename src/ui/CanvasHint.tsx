import { useStore } from '../state/store';

/** One line over the canvas that says what to do next. */
export function CanvasHint() {
  const { circle, pending, tool } = useStore();
  const hint =
    tool === 'line' ? 'Click two points. Escape cancels.'
    : tool === 'path' ? 'Click to add points. Enter or double-click finishes; click the first point to close.'
    : pending ? 'Now choose a matching input port. Escape cancels.'
    : circle.runes.length === 0 ? 'Add a rune from the library, or drag one onto the circle.'
    : 'To connect: output port, then input port. Shift-click or Shift-drag selects several.';
  return <p className="canvas-hint" role="status">{hint}</p>;
}
