# Stage 7.1 baseline (28 Dec 2026)

Revision: no git repository; based on the stage 7c package (sha256 df9b751cf9ad…). Node 22.24.0.

## Results
| Command | Result |
| --- | --- |
| `npx tsc --noEmit` | clean |
| `npx vitest run` | 61 passed, 12 files |
| `npm run build` | builds; warns that a chunk is over 500 kB |
| `npx playwright test` | 25 passed |

## Domains
| Domain | Status | What it does |
| --- | --- | --- |
| Energy (core) | implemented | amplify, store, threshold, release |
| Elemental | partial | fire and water sources; steam is a label |
| Temporal | partial | source; a law sets `time` for one release |
| Biological | partial | source; a law sets `growth` for one release |
| Physical | placeholder | stone source only |
| Spatial | placeholder | space source only |

Anchor and Seal (core) declare no executable behaviour.

## Pipeline
Editor circle (store) → `compile` plus domain and user laws (`state/sim.ts`) → `simulate` → snapshots and events → 2D editor, 3D scene, dock log.

- Fire → Amplifier → Reservoir → Threshold → Release: covered end to end by `tests/e2e/stage5.spec.ts`, including broken links.
- Steam and growth: `tests/state/pipeline.test.ts` runs them from a circle through the app's plan. No browser test (checked by hand by the author).

## Gaps and assumptions
- Operations are a closed set: emit, amplify, store, threshold, release. (7.2)
- Steam does not change the energy: composition stays fire and water. (7.5)
- Growth and time rate are not stored on any entity or region; they exist only in the release note. Growth is per release, whatever its quantity. (7.3, 7.6)
- A release without a signal link emits no event, so its notes never show in the log. (7.7)
- Built-in domain laws are not recorded in the project's `uses`, so changing them changes old projects' results. (7.7)
- A misspelled domain in `SCOPE` is silently ignored. (7.7)
- The compatibility report has no element mix, so it cannot show steam.
- Stability thresholds, 10% leakage and halved intensity are fixed in the engine.
- Law edits are not undoable.
