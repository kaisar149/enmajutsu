# Stage 8.2: property editor

## Built
- `engine/propertyDraft.ts`: builds property definitions from a domain draft, with per-field diagnostics.
- `ui/PropertyEditor.tsx`: storage type, meaning, unit, scope, default, range, mutability, description; reuse of other domains' properties.

## Decisions
- A property is published with its domain. Its id is `domain.name` and stays through later renames.
- A changed property gets a new version; an unchanged one is reused.
- A meaning that already has a unit must be used with the same dimension.
- "Constraints" means the range; "dependencies" means reused properties. The schema has no other form of either.

## Limits
- No operation reads an authored property until 8.3.
- Laws cannot name authored properties.
- Packets cannot carry custom values, and operations can read only rune-scoped properties.
- Mutability only stops edits to a rune setting; no rune can use an authored property until 8.3.
- Runes and operations keep the property version they were published with.
