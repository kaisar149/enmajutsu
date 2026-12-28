# State model (stage 7.6)

| State | Owner | Holds |
| --- | --- | --- |
| Circuit | editor store, compiled to `Plan` | runes, links, laws, reactions; unchanged by a run |
| Packet | `SimState.nodes`, `inFlight` | energy and its qualities |
| Entity | `SimState.world.entities` | accumulating properties (growth) |
| Region | `SimState.world.regions` | conditions, containment, local clock |
| World | `SimState.world.properties` | world-wide conditions |
| Scheduled | `SimState.events` (global ticks), `world.pending` (local time) | future events |
| Presentation | UI and renderers | never read back by the engine |

**Resources.** Energy is conserved through `SimState.ledger` (unit E). Entity totals are listed in `world.resources` with rule `created`. Mana, matter and similar are reserved, not implemented.

**Time.** The global tick (1/60 s) is the only scheduler. Each region adds its rate to its local time every tick; 1000 means one tick. A rate set by a release applies from the next tick and lasts until replaced. Local events fire once local time reaches their due value, ordered by due time, region id, then scheduling order. No operation schedules them yet, and entities have no clock of their own: they use their region's.

**References.** Every release targets `entity-1` in `region-1`. Choosing targets is not built.
