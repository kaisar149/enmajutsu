# Stage 8.7: Resonance acceptance demonstration

`tests/e2e/resonance.spec.ts` builds Resonance through the interface, runs it, repeats it, exports it, refuses a broken copy and runs the import in a fresh browser.

Added: "Last release" in the event log, showing energy used, property changes, stability and interaction results.

| Item | Evidence |
|---|---|
| No engine changes for the new behaviour | UI-only test |
| Declarative operation | Exported package; no user JavaScript path |
| Interaction changes inspectable state | 300 K in log and Last release |
| Costs and stability applied and recorded | Last release |
| Inspect inputs, intermediate values, output, failures | Operation test line and node values; failure reasons covered by unit tests only |
| Export and import preserve behaviour | Same release line in a fresh browser |
| Invalid package rejected without partial changes | e2e and `package.test.ts` |
| Repeatable runs | Same release line after Reset |

Still open: the roadmap's Stage 8 readiness gate was not re-audited here. Records are not saved (stage 9).
