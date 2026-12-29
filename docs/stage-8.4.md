# Stage 8.4: interaction editor

## Built
- `engine/interaction.ts`: reactions can now name participant domains, required properties, laws, operations, a failure outcome and a conflict policy.
- `engine/interactionDraft.ts`: compiles a draft, with the same program steps as an operation.
- `ui/InteractionEditor.tsx`: inside a domain draft, with a sample test that uses the engine's `react`.
- Definition packages take an optional `interactions` list. Domain export carries them.
- Project version 5: `rules.interactions` pins the versions a project uses.

## Decisions (proposed; the roadmap is silent)
- Participants are domains present at the release (its rune or any feeding it). Elements are optional.
- A required property is a number, rune-scoped property that exactly one value among the feeding runes supplies. Differing values make the interaction unavailable.
- "Applicable laws" means laws that must be switched on. Laws still constrain the result afterwards.
- Activating a domain version moves the open project's pins to it. Importing a newer version does not move existing pins; a new interaction is picked up.

## Limits
- Interactions run only at release, and write only packet values.
- Called operations must read no rune properties.
- Deprecating a domain does not stop its interactions.
- The log note appears only for triggered releases; open channels show results in causal records, which have no inspector yet (stage 9).
