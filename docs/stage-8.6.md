# Stage 8.6: package import and export

## Already there (8.1, 8.4)
Metadata, definitions, expression programs, operations, interactions, dependency manifest, atomic registration, built-in ids reserved.

## Added
- Packages carry the author's laws that are scoped to the domain or required by its interactions.
- Imported laws are added switched off. Identical text is not added twice.
- Refused before anything is registered: unreadable laws, undeclared dependencies, and changed definitions under an installed version (all named).

## Limits
- Conflicts are refused, not merged or renamed.
- A law with the same name as one of yours but different text is added beside it.
- Built-in laws are not exported.
