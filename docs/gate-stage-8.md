# Stage 8 readiness gate (29 Dec 2026, after fixes)

**Verdict: ready for Stage 8, with the limits below.** All 12 criteria pass. This is my own check of my own fixes; nobody else has reviewed them.

## Test results
| Check | Before | After |
| --- | --- | --- |
| `tsc --noEmit` and build | fail | pass (chunk-size warning remains) |
| Vitest | 76 passed | 88 passed |
| Playwright | cannot start | 28 passed (Chromium only) |

## Criteria
| # | Criterion | Shown by | Limit |
| --- | --- | --- | --- |
| 1 | New operation as data | Browser test: custom rune opens and survives reload | |
| 2 | Visual expression as a new transformation | Browser test: publish, wire, run | Writes one of intensity, stability, temperature, frequency |
| 3 | Typed, bounded, deterministic, headless | Unit tests | |
| 4 | Meaning, unit and scope declared | Unit tests | Laws are not unit-checked; old files may carry unit `?` |
| 5 | Packet, entity, region scopes | Unit tests | Packet values are a fixed set |
| 6 | Explicit interactions | Unit tests | Not editable or registered as definitions |
| 7 | Cross-domain interaction end to end | State-level test, checked in the app before the fixes | It is an interaction-scope law; state shows only as log text |
| 8 | Resource and stability changes recorded | Unit tests | No viewer for records until stage 9; region clock ticks are not recorded |
| 9 | Deterministic global and local time | Unit tests | Laws read property defaults, not stored values |
| 10 | Versions preserve reproducibility | Unit tests | Fixed engine constants (such as 10% leakage) are not versioned |
| 11 | Atomic, actionable import | Unit tests | The UI shows the explanation and next step as a toast |
| 12 | Stage 5 vertical slice green | Browser tests | |

The roadmap asks for each capability to be shown in the running app and in tests. Criteria 4, 5 and 8 to 11 are shown mainly by tests.

## What changed
1. Registries now keep their identity when a package loads, which fixes the blank page.
2. Removed `src/ui/CircleEditor.tsx`, `src/ui/layout.ts` and `src/engine/types.ts`; updated the old test selectors.
3. Releases store only what a law wrote; entity, region, resource, reaction and law-cost changes are recorded.
4. Project format 3 pins built-in laws, reactions and property versions, and upgrades older files.
5. The Expression lab can publish a rune.
6. Numbers need a unit, properties need a scope, and operations are unit-checked.
7. `loadProject` registers nothing if any check fails, and errors say what to do.

## Compatibility risks
- A version 2 custom operation that mixes units it had declared is now rejected. Its autosave is set aside, not deleted.
- Two browsers can publish different runes with the same name and version. Opening such a file is rejected.

## Still open
`src/ui/Domains.tsx` has raw hex colours, against `CLAUDE.md`. Stage 8's per-domain colour should replace them.
