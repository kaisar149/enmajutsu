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
