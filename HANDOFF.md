# enMajutsu handoff

**Stage 9** Experiment Lab, version 6 projects and runtime extensions. See docs/stage-9.md for controls, tests and limitations.

**Roadmap 8.7.** Acceptance demonstration. See `docs/stage-8.7.md`.

**Roadmap 8.6.** Packages. See `docs/stage-8.6.md`.

**Roadmap 8.5.** Inspector. See `docs/stage-8.5.md`.

**Roadmap 8.4.** Interaction editor. See `docs/stage-8.4.md`.

**Roadmap 8.3.** Operation editor. See `docs/stage-8.3.md`.

**Roadmap 8.2.** Property editor. See `docs/stage-8.2.md`.

**Roadmap 8.1.** Domain lifecycle and packages. See `docs/stage-8.1.md`.

**Latest: gate fixes.** Project version 3, expression publishing, unit checks. See `docs/stage-gate-fixes.md`.

**Latest: roadmap 7.7.** `engine/diagnostics.ts`, `engine/dependencies.ts`, transactional `Catalog.load()`, and structured `loadProjectDetailed()`. See `docs/stage-7.7.md` for scope and the domain-version boundary.

**Roadmap 7.6.** `engine/world.ts`, `docs/state-model.md`.

**Roadmap 7.5.** `engine/interaction.ts` and `definitions/interactions.json`; Fire + Water makes steam energy. Reactions run at release, are not user-editable and not saved in projects.

**Roadmap 7.4.** `model/expression.ts` and the Expression lab on the Domains tab (tree editor, inspector, tests). Not yet publishable as an operation; laws keep their own parser; no unit algebra.

**Roadmap 7.3.** Properties have a scope; `model/meaning.ts` checks operation meanings; `state.owned` keeps entity, region and world values. Laws are not meaning-checked yet.

**Roadmap 7.2.** No named behaviour kinds: operations are data slots (source, capacity, steps, report, fire, discharge). 7.3 not started.

**Roadmap 7.2 first pass.** `behaviour.kind: program` runs data instructions (`model/program.ts`, `engine/sim/program.ts`); amplify is now one. emit, store, threshold, release are still engine primitives.

**Roadmap 7.1.** See `docs/baseline-7.1.md`.

**Stage 7c.** Law properties come from the property registry (`laws/vocab.ts`); leak and distortion have simulation tests.

**Stage 7b.** `engine/compat.ts` and the Domains tab report compatibility; releases leak (moderate) or distort (low).
Missing: simulation tests for leak and distortion, e2e for steam and growth.

**Stage 7.** `definitions/domains.json` and `laws.json` add domains, generators, time, growth and steam.
Missing: compatibility report, leakage and distortion outcomes, e2e for new domains.

**Stage 6b.** Project version 2 stores laws and profile (migration from 1). `SCOPE: domain x` and `interaction x y` match domains of the releasing rune and everything feeding it.

---

**Stage 6 (laws), core only.** `src/engine/laws/law.ts`, applied at release. Laws and profile live in localStorage.
Missing: project-file storage and migration, OR/NOT, properties beyond intensity/stability, events and delays, per-domain targeting, e2e for the law done-when.

---

# enMajutsu handoff

**Stage 9** Experiment Lab, version 6 projects and runtime extensions. See docs/stage-9.md for controls, tests and limitations.

**Latest: build-prompt stage 5 (vertical slice, v0.1).**
- `src/state/sim.ts` steps the engine; `src/ui/useClock.ts` is the only wall-clock read. A circuit change resets the run; moving runes does not.
- `src/render3d/Scene3D.tsx` draws releases from `energy-released` events in the log, coloured by element.
- Test trigger pulses every trigger rune (`testTrigger` in the engine, marked `test-trigger` in records).
- Causal records are not retained yet (stage 9).
- Next: stage 6 (laws).

---

**Latest: build-prompt stage 4 (headless simulation). Done-when check passes.** Not yet connected to the UI (stage 5).
- `src/engine/sim/`: compile (circle to plan), simulate (`step`, `run`), packet, queue, rng.
- Behaviour is data on operation definitions: emit, amplify, store, threshold, release.
- Integers in thousandths; each hop takes at least one tick; energy ledger always balances.
- A release with no signal link is an open channel; with one, it opens on a pulse and emits `energy-released`.
- `step` returns that tick's causal records and keeps none; the caller decides what to retain.
- Stability and overload are reported only; laws (stage 6) give them consequences.

---

**Latest: build-prompt stage 3 (data model and registries). Done-when checks pass.**
- Definitions are JSON packages in `src/model/definitions/`; `src/engine/registry.ts` validates and registers them.
- `src/engine/project.ts` is the project format (version 1) and migration hook; `src/state/persistence.ts` does autosave and files.
- A port without a `semantic` accepts any meaning of its port type. No conversion rune ships yet.
- Changing the format means bumping `PROJECT_VERSION` and adding a `MIGRATIONS` step.
- Next: stage 4 (headless simulation). Propose the numeric and ordering strategy before coding.

---


**Latest: build-prompt stage 2 (circle editor). Done-when check passes.**
Added: multi-select, groups, rotate/duplicate selection, spacing, line and path tools, shape visibility and order, Anchor and Seal runes (structural ports).

**Build-prompt stage 1 is now complete:** tab bar, dock, 300px pinned or auto-hidden panels, empty states,
`src/model`, `src/render2d`, `src/render3d`. Proposed resolutions: panels default to auto-hide below 1100px;
gutters are 12px beside a pinned panel and 36px (holding the show button) beside a hidden one;
zoom sits on the canvas and snapping in a menu so the toolbar stays 42px.
Stages here are numbered as in the build prompts; the notes below use the brief's "phases".

---

# enMajutsu handoff

**Stage 9** Experiment Lab, version 6 projects and runtime extensions. See docs/stage-9.md for controls, tests and limitations.

**Stage:** Phase 1, application foundation (brief §22). **Status: complete**, milestone met: a basic circle can be created and edited.

## Resume
Unzip, `npm install`, `npm test`, `npm run test:e2e`, `npm run dev`. Read CLAUDE.md first.

## Where things are
| Path | Contents |
|---|---|
| src/model/types.ts | Circle, rune, port, connection, geometry types |
| src/engine/graph.ts | All editing operations and connection rules |
| src/engine/registry.ts, builtins.ts, src/model/definitions | Versioned registries and built-in definitions |
| src/engine/geometry.ts, templates.ts | Radial maths, snapping, five templates |
| src/state/store.ts | Selection, undo/redo, toast |
| src/ui/ | App, SidePanel, Dock, Library, Inspector (editor is in src/render2d) |
| tests/ | engine, state (Vitest), e2e (Playwright) |

## Not done in Phase 1
- Editor items from brief §4.4: multi-select, grouping, distribution; layers are show/hide only.
- Freehand lines, curves, paths and custom shapes (§4.1).
- Editing a connection's flow rate, delay or enabled flag.
- Save/load (Phase 11), simulation and event log (Phase 3), 3D (Phase 6).
- Tested in Chromium only. Screen readers not tested.

## Decisions proposed where the brief was silent
- Geometry = rings, spokes, polygons centred on (0,0), separate from the circuit.
- Runes: fire generator, amplifier, reservoir, threshold trigger, output.
- Runes record `definitionVersion`; `processor` is added in Phase 3.
- `PropertyDefinition` is limited to number/boolean until the Phase 2 property registry.

## Next: Phase 2 (universal data foundation)
Property, domain and operation registries; typed properties; versioned definitions.
Milestone: add a new domain without changing the engine. Start by moving `RuneDefinition.properties`
onto the property registry and defining the elemental domain as data.
Open question: bring a basic save/load forward so work survives a reload?
