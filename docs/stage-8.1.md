# Stage 8.1: domain identity and lifecycle

## Built
- `engine/domainLife.ts`: draft checks, activation, new versions, package export and atomic import.
- `state/domains.ts` and `ui/DomainForm.tsx`: Draft, Validated, Invalid, Active and Deprecated on the Domains tab.
- Optional domain `colour`. Project version 4 (migration from 3 changes nothing).

## Decisions
- Drafts and deprecation marks are stored in this browser only. Project files and packages do not carry them.
- Deprecation is a mark on one version. It does not block use.
- Built-in domains are read only. `user` belongs to the Expression lab.
- Published versions cannot be deleted.

## Limits
- Properties, operations and interactions cannot be authored yet (8.2 to 8.4).
- Packages do not include laws (8.6).
- Properties and operations name a domain without a version (see stage-7.7.md).
- Opening a project file does not apply the package import's built-in id guard.
