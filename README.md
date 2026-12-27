# enMajutsu

    npm install
    npm run dev        # http://localhost:5173
    npm test           # engine and store unit tests
    npm run test:e2e   # browser tests (first: npx playwright install chromium)
    npm run build

**Using the editor:** click or drag a rune from the left. To connect, choose an output port, then an input port.
Arrows move the selected rune (Shift for bigger steps), R rotates, Ctrl+D duplicates, Delete removes,
Ctrl+Z / Ctrl+Shift+Z undo and redo. Scroll to zoom, drag the background to pan.

`src/engine` is pure TypeScript, `src/state` holds editor state, `src/ui` renders it.
UI kit (tokens, components, theme.js) is MIT licensed: `public/enwriter-ui-LICENSE.txt`.

Work autosaves in the browser. Save and Open (top bar) write and read `.enmajutsu.json` project files.
