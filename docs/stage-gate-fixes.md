# Gate fixes (29 Dec 2026)

## Decisions made while fixing the gate
- **Project format 3.** Stores `rules`: the built-in laws and reactions, and the version of each property laws can name. Version 2 files get the version 2 rules (`definitions/rules-v1.json`, never edit it).
- **Local time.** Only a property that a law wrote is stored, so a region's rate lasts until replaced. A law still reads property defaults, not the stored value.
- **Publishing.** The Expression lab publishes a rune that sets one packet value (intensity, stability, temperature or frequency). Each input is a rune setting or a packet value. A changed publication is a new version.
- **Units.** Numbers need a unit and every property a scope. Operations and published expressions are dimension-checked; laws are not. Units are not converted or scaled. `?` marks an unknown unit from an old file and is not checked. `as` clears meaning and unit.

## Limits
- Two browsers can publish different runes under one name and version; opening such a file is rejected rather than renamed.
- A version 2 custom operation that mixes units it had declared is now rejected, and its autosave is set aside.
- Packet properties are still a fixed set. Reactions and laws are pinned per project but not editable as definitions.
- Causal records are kept (last 2000) but have no viewer until stage 9.
