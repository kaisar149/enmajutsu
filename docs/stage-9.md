# Stage 9 ? Experiment Lab

Open Lab with a wired circle. Choose a seed, tick count, initial local time rate and source multiplier. Run experiment records from tick zero. Sweep compares half, nominal and one-and-a-half times the selected output. Source rates must stay within 0?10 times normal. Select Compare on any saved run to put its ledger beside the current one.

For a growth example, wire Life generator and Time generator into Output. Run 120 ticks. Search for growth and select a stored effect. Follow its numbered release parent to see Living growth and Quickened growth. Follow earlier links to the supplying runes. Effects show thousandths converted to display units. Raw state uses engine integers.

Rewind filters events and effects. Inspect state at tick reconstructs that tick in the comparison pane. Save checkpoint bookmarks the tick. Branch replays the prefix, pulses test triggers and applies the new source multiplier for the additional tick count. Select Replay to verify a run after reopening the project.

## Data and limits

Project format 6 accepts empty experiment lists from version 5. Each run contains the project without sibling runs, built-in definitions, seed, initial time rate, source schedule, trigger ticks, checkpoints, event history and final state. Replay compiles against an isolated catalog. Verification compares serialized events and final state. Causal records and checkpoint states are regenerated. Engine code itself is not archived.

Runs execute on the main thread. Limits are 3600 ticks, 100000 records, 128 branch adjustments and 128 trigger ticks. Recording checks for a project below 4.9 MB. Browser storage quotas can be lower. Export before removing old runs. The inspector shows the most recent 500 search matches through the selected tick.

## Runtime changes and readiness review

- Stage 8.8 adds numeric namespaced packet properties. Split preserves values. Mixing weights by energy, with zero for a missing value and integer truncation. Rune inputs are settings. Region and world outputs replace values. Entity outputs accumulate as created resources.
- Stage 8.9 adds arrival and release interactions, numeric runtime inputs, and semantic and unit checks for custom property expressions in laws. Existing built-in laws retain implicit conversions.
- Stage 8.10 links merges, reactions, energy costs and trigger signals to subsequent effects. File opening clears circle history. Experiment snapshots freeze the catalog. Ordinary property and operation definitions still identify their domain by ID.
- Tests cover authored operations, packet mixing, a custom packet feeding an entity law, replay after import, release ancestry, branching, sweeps and growth inspection. See tests/state/experiment.test.ts, tests/state/pipeline.test.ts and tests/e2e/lab.spec.ts.
- The original gate's broad versioning and resource criteria remain qualified. There is no arbitrary non-energy resource spending, multi-entity targeting or independently versioned domain field on each property. The Lab varies source output and local time, not every configuration field. The live Circle log remains bounded. Archive is future work.
