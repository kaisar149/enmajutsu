# Stage 8.3: visual operation and mathematics editor

## Built
- `engine/operationDraft.ts`: compiles a draft to the existing program steps, and reads them back for a new version.
- `ui/OperationEditor.tsx`: inputs, intermediate values, conditions, outputs, energy and stability costs, sample test, limits.
- The node editor gained "convert meaning" and shows negative intermediate values.
- Disabled `.btn` buttons now look disabled.

## Decisions
- "Visual" is the nested node tree from the Expression lab, not a wired node canvas.
- Publishing an operation also publishes a Transforms rune with the same id.
- A failing operation changes nothing and the energy passes on.
- Programs the editor could not have written are kept as references and not edited.

## Limits
- Numbers only (conditions are 0 or 1). No vector or string maths.
- Operations transform passing energy: no sources, storage, triggers or events.
- Outputs are the packet's intensity, stability, temperature and frequency. They cannot write properties.
- Only number properties with rune scope can be read.
- Test samples are not saved as test cases. Intermediate values show in real units.
- Resource effects are energy only.
