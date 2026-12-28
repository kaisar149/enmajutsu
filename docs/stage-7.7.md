# Stage 7.7 — Diagnostics, versioning and integration hardening

## Implemented

- Added a shared diagnostic contract: stable `code`, `severity`, `location`, optional exact definition `reference`, user-facing `explanation`, and actionable `remediation`.
- Added `Catalog.loadDetailed()` and `loadProjectDetailed()` while retaining the legacy APIs and their result shapes for existing callers.
- Made package loading transactional: a complete scratch catalog validates the current custom set plus the incoming package; live registries are replaced only after the staged load succeeds.
- Added exact-version dependency manifests and deterministic dependency resolution. Missing exact versions and duplicate entries are reported as structured diagnostics; there is no implicit latest-version fallback.
- Existing registries reject changed content under an already-published `(id, version)` and preserve older versions. Project format v2 continues to record exact versions of domains, properties, operations and runes used by a circle.

## Important model boundary

The current definition model stores `domain` as a domain ID on properties and operations, not as a `{id, version}` reference. Project `uses.domains` records the resolved domain version at save time, but a property/operation cannot independently pin a domain version yet. Changing those fields would require a project/definition schema migration and coordinated updates to the authoring UI; it is intentionally not hidden inside this hardening stage.

## Verification still required

The package and project APIs have focused unit tests. Full Stage 7 acceptance also requires running the existing engine suite, production build, and browser tests. This stage does not add a package marketplace, cloud sharing, or research archive.
