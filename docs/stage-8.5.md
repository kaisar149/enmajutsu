# Stage 8.5: compatibility and validation inspector

## Built
- `engine/inspect.ts`: findings (problem, warning, note) for the selected domains, each with a suggested fix where there is one.
- Domains tab, Compare view: the findings list. Choose the same domain twice to check it alone.

## Checks
Missing properties, operations, domains and interaction definitions; operations with no rune; invalid expressions; one meaning in two units; laws, elements and properties an interaction lacks; outdated pins; energy use and stability on a sample packet.

## Limits
- Trials use one 100 E packet and rune default values, not the open circuit.
- Published domains only; drafts use Validate.
- Laws are not applied to the trial, and are not meaning-checked.
