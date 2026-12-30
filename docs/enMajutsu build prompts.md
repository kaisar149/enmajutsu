# enMajutsu build prompts

Staged prompts from the product brief, the Enwriter design system and the UI kit · 27 Dec 2026

## How to use these

Save the standing instructions as `CLAUDE.md` (or your coding tool’s equivalent) in the repository root. Put the brief in `docs/brief.md`, the design system in `docs/design-system.pdf` and the unzipped kit in `docs/enwriter-ui/`. Then run one stage per session, in order, and move on only when its “Done when” checks pass.

## Decisions built into the prompts

The brief and the design system disagree in places. These are proposed resolutions, so change any you dislike before you start.

| Tension | Resolution |
| --- | --- |
| Design system says no framework or network; brief uses React, Zustand and Three.js | Keep the brief’s stack for logic and 3D. No UI component or CSS libraries, web fonts or CDNs. |
| Brief puts simulation controls and event log at the bottom; design has a section tab bar there | A dock under the canvas holds controls and log. The 46px tab bar switches between the six workshops. |
| Nothing bounces or loops | Applies to the interface. Canvas and 3D motion is allowed only when it reflects simulation state. |
| Brief’s version 0.1 needs events and 3D before the roadmap reaches them | Build the thin vertical slice first. |
| Core 0.2 needs biology, custom domains, experiments and saving, which sit in later roadmap phases | Pull minimal versions of each forward to stages 6 to 10. |

## Standing instructions (CLAUDE.md)

```text
Project: enMajutsu, a browser-based, local-first magical engineering sandbox. docs/brief.md is the source of truth for behaviour; docs/design-system.pdf and docs/enwriter-ui/ for look and feel. If they conflict or are silent, say so and propose an answer before building.

Stack: TypeScript (strict), React, Vite, Zustand, SVG, Three.js, Vitest, Playwright. No backend. No UI component libraries, CSS frameworks, web fonts or CDN requests.

Architecture rules:
- src/engine is pure TypeScript with no React, DOM or Three.js imports.
- Renderers only read simulation snapshots. They never decide magical behaviour.
- No spell-specific or domain-specific branches in the engine. Domains, properties, operations and laws are versioned data in registries.
- Fixed timestep 1/60 s, seeded randomness, stable ordering. No Math.random or wall-clock reads in the engine.
- Every state change emits a causal record.
- Never execute user-supplied JavaScript.
- Decorative geometry never creates a functional connection.

Design rules:
- Quiet, dense desktop tool. Grey, small chrome; the user's circle gets the space and the colour.
- Start from the kit's tokens.css, components.css and theme.js (keep its MIT licence notice). Load theme.js as a blocking script in <head>.
- Components use named tokens only; no raw hex outside tokens. Dark is default, light must work.
- Sans for controls; serif for anything the user writes or names (circles, runes, laws, domains, experiments).
- One user-chosen accent: selection, focus, primary actions, drop targets.
- Flat surfaces split by 1px lines; shadows only on floating things. Radius 4/6/8/pill.
- 2px dotted outline means "add here". Undo via toast instead of confirm dialogs.
- Secondary actions appear on hover or focus and remain in tab order.
- User and domain colours are stored unchanged and displayed with color-mix(in srgb, var(--c) var(--hue-mix), var(--ink)).
- Inline SVG icons, 16x16, 1.4 stroke. Minimum window 900x520; no mobile layouts.
- Keyboard reachable, visible focus, ARIA state drives styling, role="status" for status messages, respect reduced motion (including canvas effects).

Working rules: state a short plan first; keep to the current stage; add tests with each feature; finish by running tests and reporting what passed, what failed and what you left out.
```

## Stage 1: Foundation and app shell

```text
Set up the project and the empty app shell.
- Folders: src/engine, src/model, src/state, src/ui, src/render2d, src/render3d.
- Port the kit's tokens, components and theme switching.
- Shell: 30px menu bar; 300px rune library (left); gutter; centre column; gutter; 300px inspector (right); 46px tab bar with Circle, Domains, Laws, Lab, Archive, World.
- Centre: 42px toolbar with serif circle title, canvas on --page, and a collapsible dock for simulation controls and event log. Unlike the text editor, the canvas may use all the space between the side panels.
- Side panels can be pinned or auto-hidden (close 300ms after the pointer leaves, unless a field inside has focus).
- Theme and accent setting, and empty states that say what to do next.
Done when: both themes render at 900x520 and 1280x820 with no page scroll, all controls work by keyboard, and a Playwright smoke test passes.
```

## Stage 2: Circle editor

```text
Build the SVG circle editor (brief sections 4 and 5).
- Templates: basic, elemental, containment, energy circulation, multi-ring. All stay editable.
- Rings, radial divisions, polygons, lines and paths; grid, radial and ring snapping.
- Select, move, rotate, duplicate, group, distribute, layers, zoom, pan, undo and redo.
- Place runes from the library by drag and drop or keyboard. Connect typed ports (energy, signal, structural) and reject invalid links with a plain explanation.
- Keep geometry and circuit as separate data layers.
- Design: hairline geometry in --ink-soft, accent only for selection and drop targets, serif rune names, port types distinguishable by shape or line style as well as colour. Inspector edits apply immediately.
Done when: I can create a basic circle, place four runes, connect them, undo everything and redo it.
```

## Stage 3: Data model and registries

```text
Implement the versioned data model (brief sections 5 to 8 and 18).
- Property, Domain, Operation and Rune registries, with runtime schema validation.
- Semantic types distinct from storage types: temperature cannot feed time rate without an explicit conversion.
- Move the stage 2 runes into registry definitions.
- Versioned JSON project format with save, load and a migration hook. Projects record the definition versions they use.
Done when: a test adds a new domain from a JSON fixture with no engine code changes, and a project survives a save and reload unchanged.
```

## Stage 4: Simulation core

```text
Build the headless engine (brief sections 11 and 13).
- Energy packets, sources, transfer with flow limits, storage, amplification with explicit energy cost, resource accounting and stability.
- The 13-step tick pipeline, with all nodes reading the same snapshot.
- Deterministic priority event queue; thresholds and triggers.
- Feedback loops need delays or buffers; enforce per-tick execution and event limits.
- Causal record for every change.
Propose the numeric and ordering strategy for determinism before coding.
Done when: Vitest covers generator > output, generator > amplifier > output, generator > reservoir > threshold > trigger, a feedback cycle, and two identical runs producing identical state, events and causal records.
```

## Stage 5: Vertical slice (version 0.1)

```text
Connect editor, engine and renderers (brief section 23).
- Dock controls: play, pause, step, reset, speed, test trigger. Event log below, with tabular numbers.
- 2D feedback: active runes and energy flow driven by snapshots.
- Three.js view with circle, 3D and split modes; scene background follows --page.
- A fire generator > amplifier > reservoir > threshold circuit launches a fireball from the emitted event.
Done when: a Playwright test builds or loads that circuit, runs it and sees the event; disconnecting any link prevents the fireball.
```

## Stage 6: Law engine and world profiles

```text
Build the law system (brief section 9 and 13.3).
- Declarative WHEN / THEN / COST / LIMIT language: parser to a validated syntax tree, bounded interpreter, no eval.
- World, domain and interaction scopes, priority, conflict detection and constraint handling.
- Profiles: Classical Arcana, Unstable Reality, Freeform Magic, Temporal World, Custom.
- Law Workshop as master and detail: 320px law list, detail card up to 980px. Errors appear inline with line and reason. Law text is serif, as user writing.
Done when: changing a law changes the outcome of the same circuit, invalid rules are rejected, and results do not depend on rune order.
```

## Stage 7: First domains and interactions

```text
Add Elemental, Temporal and Biological domains purely as definitions and laws (brief sections 7, 10 and 12).
- Local time rate per region; never alter the application clock.
- Simplified fictional biology: vitality and growth.
- Compatibility results that explain missing properties, cost and instability.
- Stability outcomes: high, moderate (leakage), low (distortion), critical (containment failure).
Then add basic Physical and Spatial definitions.
Done when: temporal acceleration speeds biological growth through a law, fire and water make steam, and no engine file names a specific domain.
```

## Stage 8: Domain Workshop

```text
Let users create domains in the app (brief sections 7.4 and 8).
- Forms for properties, operations, interactions, costs, stability and compatibility, using the stage 6 rule language.
- Import and export domain packages with validation.
- Each domain gets a user-chosen colour, shown with the --hue-mix rule. Creation buttons are dotted slots.
Done when: I can create a Resonance domain entirely in the UI, use its rune in a circuit and have it interact with a built-in domain.
```

## Stage 9: Experiments and causality

```text
Build the Experiment Lab and causal inspector (brief sections 14 and 15.4).
- Store initial state, circuit, definitions, laws, resources, settings, seed and event history.
- Checkpoints, replay, rewind, branching, side-by-side comparison, parameter sweeps.
- Select any effect and walk back its causal chain to the runes, operations and laws responsible.
- Toolbar-and-canvas layout; run sweeps in a Web Worker if the interface stutters.
Done when: replaying an experiment reproduces it exactly and I can answer "why did this grow?" from the interface.
```

## Stage 10: Complete Emergent Core 0.2

```text
Do not add features. Verify the nine acceptance criteria in brief section 24 end to end, with one Playwright test per criterion where practical. Include save and reload of custom domains, laws, experiments and definition versions, with migrations. Audit both themes, keyboard use, contrast and reduced motion against the design system. Report each criterion as pass or fail with evidence, then fix the failures.
Done when: all nine pass.
```

## Stage 11: Remaining domains

```text
Add Informational, Entropic and Probability domains and complete Physical and Spatial, as definitions and laws only. Keep death and entropy separate. Spatial folding changes relationships between regions rather than teleporting. All probability uses the experiment seed.
Done when: the emergent tests in brief section 21.2 pass. If any needs an engine change, explain the missing general capability first.
```

## Stage 12: Composite and advanced runes

```text
Build the visual composite builder and the declarative operation builder (brief section 17): exposed ports, internal graph, configuration, validation, appearance and versioning. Editing a definition must never silently change an existing project.
Done when: a saved composite behaves the same as its expanded graph, and old projects still reproduce after it is edited.
```

## Stage 13: Research Archive

```text
Build observation records, pattern detection, hypothesis suggestions and discovery records (brief section 15), using local, rule-based analysis with no external AI service. Label status clearly: hypothesis, observed, reproduced, validated, using text as well as colour. Propose the validation criteria before coding.
Done when: nothing is marked observed without a simulation run behind it, and each discovery links to its experiments.
```

## Stage 14: Sharing and hardening

```text
Add domain and rune packages with dependency and compatibility checks, shared as files. Profile large circuits and unstable custom rules, move the simulation to a Web Worker if measurements justify it, and confirm limits keep the app responsive.
Done when: a package exported from one fresh profile imports and reproduces its results in another.
```

## Review prompt, after any stage

```text
Review this stage as a critic, without changing code. Check the diff against CLAUDE.md, the brief sections named for the stage and the design system. List violations in order of severity with file and line, say what is untested, and say which "Done when" checks you actually ran.
```
