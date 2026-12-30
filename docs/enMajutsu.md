# enMajutsu
## Product Vision, Technical Architecture & Development Design Document

**Document version:** 1.0  
**Product:** enMajutsu  
**Category:** Procedural magic-circle editor, magical engineering sandbox and emergent simulation environment  
**Platform:** Browser-based, local-first application  
**Primary objective:** Allow users to construct, experiment with, and invent magical systems through visual programming and simulation.

---

# 1. Product Overview

## 1.1 Vision

enMajutsu is a magical engineering sandbox in which users design magical circles, construct rune-based circuits, define magical laws, manipulate the properties of the world and discover entirely new magical interactions.

The central idea is that magic should behave like an understandable, programmable system.

Users should be able to:

- Construct magical circles using procedural geometry.
- Place runes and connect them into functional circuits.
- Generate, transfer, store and transform magical energy.
- Manipulate elemental, physical, spatial, temporal, biological and informational properties.
- Create their own runes, operations and magical domains.
- Change the fundamental laws governing a world.
- Build complex magical machines and systems.
- Observe the consequences of their designs in a simulated environment.
- Experiment with unusual combinations and discover emergent interactions.
- Save, reproduce, share and extend their magical creations.

The long-term objective is to create a system where users are not limited to a predefined collection of spells.

Instead, they construct the underlying mechanisms from which spells emerge.

## 1.2 Core design philosophy

A magic circle is not simply a decorative drawing.

It is a visual representation of a functional magical circuit.

Runes behave like components, connections behave like pathways, magical laws determine how operations work, and the simulation engine executes the resulting system.

The architecture must support:

1. Composability.
2. Emergent behaviour.
3. Deterministic simulation.
4. Extensibility.
5. User-defined magical physics.
6. Explainable cause and effect.
7. Visual and interactive experimentation.

## 1.3 Product decisions

| Area | Decision |
|---|---|
| Circle creation | Hybrid: procedural templates and manual modification |
| Circuit logic | Hybrid |
| Main purpose | Sandbox |
| Execution | Continuous simulation with event-triggered execution |
| Geometry | Hybrid 2D and 3D |
| Components | Built-in and user-created |
| Domain architecture | Hybrid: predefined and custom domains |
| Discovery | Manual experimentation plus optional research assistance |
| Fundamental laws | Editable world-specific rule systems |
| Application architecture | Modular, local-first |
| Simulation | Deterministic and reproducible |

---

# 2. Core Product Structure

enMajutsu consists of six major functional areas.

### 2.1 Circle Workshop

The main environment for designing magical circles.

Features:
- Procedural circle generation.
- Ring, radial line, polygon and path creation.
- Rune placement.
- Component configuration.
- Circuit connections.
- Snapping and alignment.
- Layers and geometry editing.
- 2D and 3D visualization.
- Simulation controls.

### 2.2 Domain Workshop

The environment for defining magical domains and their capabilities.

Features:
- Create custom domains.
- Define properties.
- Create operations.
- Define domain interactions.
- Configure compatibility.
- Import and export domain packages.

### 2.3 Law Workshop

The environment for editing the rules of a magical universe.

Features:
- Universal laws.
- Domain-specific laws.
- Cross-domain interaction laws.
- Conditions and constraints.
- Resource costs.
- Stability rules.
- World law profiles.
- Conflict detection.

### 2.4 Experiment Lab

The environment for testing magical systems.

Features:
- Free experimentation.
- Controlled experiments.
- Parameter sweeps.
- Stress testing.
- Replay.
- Checkpoints.
- Branching experiments.
- Outcome comparison.

### 2.5 Research Archive

The environment for recording and investigating discoveries.

Features:
- Observation records.
- Interaction history.
- Hypothesis generation.
- Pattern detection.
- Discovery validation.
- Causal graph inspection.
- Reusable discovered configurations.

### 2.6 World Management

The environment for managing simulation universes.

Features:
- World creation.
- World profiles.
- Domain configuration.
- Magical law configuration.
- Simulation settings.
- Project persistence.
- Version management.

---

# 3. Application Architecture

## 3.1 High-level architecture

The application should be divided into the following layers:

1. User interface and editors.
2. Unified circuit and world data model.
3. Domain and property registries.
4. Magical operation and law systems.
5. Interaction and compatibility engines.
6. Continuous and event simulation engines.
7. World simulation and entity management.
8. Causal tracking and research systems.
9. 2D and 3D rendering.

The renderer must never become the authority for magical behaviour. It only visualizes the authoritative simulation state.

## 3.2 Architecture diagram

```text
                    enMajutsu
                         |
              Application Interface
                         |
       +-----------------+-----------------+
       |                 |                 |
 Circle Workshop   Domain Workshop   Law Workshop
       |                 |                 |
       +-----------------+-----------------+
                         |
                Unified Data Model
                         |
       +-----------------+-----------------+
       |                 |                 |
 Property Registry  Domain Registry  Operation Registry
       |                 |                 |
       +-----------------+-----------------+
                         |
                   Law Engine
                         |
                 Interaction Engine
                         |
       +-----------------+-----------------+
       |                                   |
 Continuous Simulation              Event Scheduler
       |                                   |
       +-----------------+-----------------+
                         |
                   World Engine
                         |
              Authoritative World State
                         |
       +-----------------+-----------------+
       |                 |                 |
   Renderer         Causal Engine    Experiment Engine
       |                 |                 |
  SVG / Three.js    Research System    Replay / Analysis
                         |
                  Research Archive
```

All systems operate on shared, versioned definitions and a consistent simulation state.

---

# 4. Magic Circle Geometry

## 4.1 Geometry system

The circle editor should support both procedural generation and direct editing.

Geometry types:

- Circles.
- Rings.
- Radial divisions.
- Polygons.
- Lines.
- Curves.
- Paths.
- Symbols.
- Custom vector shapes.

For radial divisions:

\[
\theta_i = \frac{2\pi i}{n}
\]

\[
x_i = c_x + r\cos(\theta_i)
\]

\[
y_i = c_y + r\sin(\theta_i)
\]

This allows the editor to generate evenly spaced components and geometric patterns.

## 4.2 Templates

Initial templates:

- Basic circle.
- Elemental circle.
- Containment circle.
- Energy circulation circle.
- Complex multi-ring circle.

Templates should remain editable.

## 4.3 Geometry and functionality separation

Decorative geometry and functional circuit logic must be separate data layers.

A line drawn for decoration should not automatically become an energy connection.

A user must explicitly configure functional connections.

## 4.4 Editor capabilities

- Grid and radial snapping.
- Ring snapping.
- Rotation.
- Duplication.
- Distribution.
- Grouping.
- Layer management.
- Undo and redo.
- Zoom and pan.
- Component selection.
- Connection visualization.

---

# 5. Unified Circuit and Component Model

## 5.1 Rune definitions and instances

Separate component definitions from placed instances.

A definition describes a rune's capabilities.

An instance represents a specific rune placed inside a magic circle.

```typescript
interface RuneDefinition {
  id: string;
  name: string;
  category: string;
  version: number;

  ports: PortDefinition[];
  properties: PropertyDefinition[];

  execution: {
    continuous?: boolean;
    eventDriven?: boolean;
  };

  processor: ProcessorDefinition;
}

interface RuneInstance {
  id: string;
  definitionId: string;

  position: {
    x: number;
    y: number;
    rotation: number;
  };

  configuration: Record<string, unknown>;
  enabled: boolean;
}
```

## 5.2 Ports

Initial port types:

- Energy.
- Signal.
- Structural.

```typescript
interface PortDefinition {
  id: string;
  name: string;

  type: "energy" | "signal" | "structural";

  direction: "input" | "output";

  acceptedElements?: string[];
  capacity?: number;
}
```

Ports should support typed inputs and outputs.

An energy port should not automatically accept arbitrary information or spatial relationship data.

Explicit conversion operations can bridge compatible types.

## 5.3 Circuit connections

```typescript
interface CircuitConnection {
  id: string;

  sourceNodeId: string;
  sourcePortId: string;

  targetNodeId: string;
  targetPortId: string;

  type: "energy" | "signal" | "structural";

  enabled: boolean;

  configuration?: {
    flowRate?: number;
    delay?: number;
  };
}
```

Connections may contain flow limits, delays and other configuration.

## 5.4 Magic circle

```typescript
interface MagicCircle {
  id: string;
  name: string;
  version: number;

  geometry: CircleGeometry;

  runes: RuneInstance[];
  connections: CircuitConnection[];

  settings: {
    simulationSpeed: number;
    containmentEnabled: boolean;
  };
}
```

The circuit graph describes what the user constructed. The simulation engine determines what that construction does.

---

# 6. Universal Property System

The property system is one of the most important foundations of enMajutsu.

Instead of giving every rune a completely unique internal data model, the engine should use a shared registry of typed properties.

Properties can belong to:

- Energy packets.
- Materials.
- Entities.
- Runes.
- Regions.
- Magical fields.
- Relationships.
- World state.

## 6.1 Property categories

### Energy properties
- Quantity.
- Intensity.
- Frequency.
- Stability.
- Polarity.
- Purity.
- Elemental composition.

### Physical properties
- Mass.
- Temperature.
- Density.
- Pressure.
- Velocity.
- Momentum.
- Force.

### Spatial properties
- Position.
- Distance.
- Direction.
- Dimensions.
- Curvature.
- Topology.
- Spatial relationships.

### Temporal properties
- Local time.
- Time rate.
- Duration.
- Sequence.
- Age.
- Temporal offset.

### Biological properties
- Vitality.
- Growth rate.
- Metabolism.
- Regeneration.
- Cellular structure.
- Genetic pattern.
- Condition.

### Informational properties
- Identity.
- Memory.
- Pattern.
- Structure.
- State.
- Information integrity.

### Entropic properties
- Entropy.
- Stability.
- Degradation.
- Organization.
- Structural integrity.

### Probability properties
- Randomness.
- Probability.
- Weighted outcomes.
- Uncertainty.

## 6.2 Property types

```typescript
type PropertyValue =
  | number
  | boolean
  | string
  | Vector3
  | Quaternion
  | StructuredValue;

interface PropertyDefinition {
  id: string;
  name: string;

  type: string;
  domain: string;

  unit?: string;
  defaultValue: PropertyValue;

  minimum?: number;
  maximum?: number;

  mutable: boolean;
  description: string;
}
```

The system must distinguish storage types from semantic types.

For example, temperature and time rate may both be numbers but cannot be substituted for each other without an explicitly defined conversion.

---

# 7. Domain Architecture

## 7.1 Domain philosophy

A domain represents a category of magical phenomena and the operations available for manipulating them.

Domains should be independent modules.

The engine should not require changes when a user adds a new domain.

Each domain declares:

- Properties.
- Operations.
- Laws.
- Interactions.
- Compatibility relationships.
- Metadata.

## 7.2 Domain definition

```typescript
interface DomainDefinition {
  id: string;
  name: string;
  version: number;

  description: string;

  properties: string[];
  operations: string[];
  laws: string[];

  compatibleDomains: string[];
  interactions: InteractionDefinition[];

  tags: string[];
  author: string;
}
```

## 7.3 Foundational domains

### Elemental
Fire, water, earth, air and electricity.

Potential interactions:
- Fire and water produce steam.
- Water and cold produce ice.
- Air and heat produce convection.
- Electricity and conductive materials produce electrical transfer.

### Physical
Mass, force, heat, pressure and motion.

Potential interactions:
- Force produces acceleration.
- Pressure influences material deformation.
- Heat changes material states.
- Mass influences inertia.

### Spatial
Position, direction, distance, dimensions, topology and curvature.

Potential operations:
- Translate.
- Rotate.
- Scale.
- Compress.
- Expand.
- Fold.
- Anchor.
- Distort.

### Temporal
Time flow, duration, sequence and temporal relationships.

Potential operations:
- Accelerate.
- Slow.
- Freeze.
- Delay.
- Synchronize.
- Offset.

### Biological
Vitality, growth, regeneration and metabolism.

Potential operations:
- Growth.
- Regeneration.
- Adaptation.
- Metabolism.
- Creation.
- Preservation.

Biological simulation should initially use simplified fictional biological models rather than attempting full real-world biology.

### Informational
Identity, memory, patterns and structures.

Potential operations:
- Store.
- Copy.
- Restore.
- Transfer.
- Modify.
- Recognize.

### Entropic
Decay, stability, dissolution and structural degradation.

Potential operations:
- Degrade.
- Dissolve.
- Sever.
- Preserve.
- Destabilize.
- Restore organization.

Death and entropy must be separate concepts.

Death ends a biological life process. Entropy or degradation changes structural organization and stability.

### Probability
Randomness, uncertainty and weighted outcomes.

Potential operations:
- Weight.
- Bias.
- Sample.
- Stabilize.
- Distort probability distributions.

## 7.4 Custom domains

Custom domains should use the same architecture as built-in domains.

Users should be able to define:

- New property types or semantic subtypes.
- New operations.
- New interaction rules.
- Compatibility conditions.
- Resource costs.
- Stability behaviour.

Three categories of domains:

1. Foundational domains supplied by enMajutsu.
2. Extended domains that specialize or combine existing concepts.
3. Experimental domains that introduce entirely new concepts.

Example custom domains:

- Gravity.
- Sound.
- Dreams.
- Magnetism.
- Dimensionality.
- Resonance.
- Consciousness.

The engine must treat these as domain modules, not special cases.

---

# 8. Magical Operation System

Domains define what can be manipulated. Operations define how it can be manipulated.

Every rune ultimately invokes one or more operations.

## 8.1 Four operation categories

### Property operations

Modify properties.

Examples:
- Increase temperature.
- Reduce stability.
- Change mass.
- Increase time rate.

### Transformation operations

Convert one state or entity into another.

Examples:
- Water to steam.
- Material to energy.
- Damaged structure to restored structure.

### Relationship operations

Change relationships between entities or regions.

Examples:
- Spatial link.
- Anchor.
- Bond.
- Separation.
- Synchronization.

### Rule operations

Modify how the simulation behaves.

Examples:
- Temporal acceleration.
- Delayed execution.
- Localized constraints.
- Conditional execution.

## 8.2 Operation definition

```typescript
interface OperationDefinition {
  id: string;
  name: string;

  domain: string;

  inputs: PortDefinition[];
  outputs: PortDefinition[];

  requiredProperties: string[];
  modifiedProperties: string[];

  executionMode:
    | "continuous"
    | "event"
    | "hybrid";

  operationType: string;

  resourceCost?: ResourceCost;
  stabilityCost?: number;
}
```

Operations must declare valid targets, resource costs, side effects and execution rules.

## 8.3 Custom operations

Users should have two methods of creating custom components:

**Visual builder:** Compose existing operations and components into a reusable composite rune.

**Advanced builder:** Define operations and behaviours using a controlled declarative rule system.

Arbitrary user JavaScript should not be the default extension mechanism.

---

# 9. Magical Law System

## 9.1 Core principle

The magical law system defines the physics of a world.

The simulation engine provides the machinery for executing laws. The active world profile determines which laws apply.

This separation makes the fundamental rules editable without changing the engine itself.

## 9.2 Three law scopes

### Universal laws

Apply across the entire world.

Examples:
- Energy accounting.
- Material accounting.
- Stability constraints.
- Simulation limits.

### Domain laws

Apply to a specific domain.

Examples:
- Temporal stability.
- Biological growth constraints.
- Spatial distortion limits.

### Interaction laws

Apply when different domains interact.

Examples:
- Time affects biological growth.
- Heat changes water state.
- Entropy degrades biological structures.
- Spatial folding changes effective travel distance.

## 9.3 Law definition

```typescript
interface ArcaneLaw {
  id: string;
  name: string;
  version: number;

  scope:
    | "world"
    | "domain"
    | "interaction";

  priority: number;

  conditions: Condition[];
  effects: LawEffect[];
  constraints: LawConstraint[];

  enabled: boolean;
}
```

## 9.4 Declarative rule language

Users should be able to construct laws without unrestricted programming.

Example:

```text
LAW: Temporal Biological Growth

WHEN:
    target has life.vitality > 0
    AND target is inside temporal_field

THEN:
    target.life.growth_rate *= temporal_field.time_rate

COST:
    energy = growth_rate * 2

LIMIT:
    growth_rate <= 10
```

Internally, this should compile into a validated abstract syntax tree.

Supported capabilities:

- Comparisons.
- Boolean conditions.
- Arithmetic expressions.
- Property access.
- Entity and region queries.
- Resource costs.
- Constraints.
- Event generation.
- Delayed effects.

Execution must be sandboxed and resource-limited.

## 9.5 Editable world profiles

```typescript
interface WorldProfile {
  id: string;
  name: string;
  version: number;

  enabledDomains: string[];
  enabledLaws: string[];

  lawOverrides: Record<string, unknown>;

  simulationSettings: {
    globalTimeScale: number;
    energyConservation: boolean;
    stabilityEnabled: boolean;
    deterministicMode: boolean;
  };
}
```

Starting profiles:

- Classical Arcana.
- Unstable Reality.
- Freeform Magic.
- Temporal World.
- Custom World.

Profiles are starting configurations, not restrictions.

Users can change their laws, add new ones and override applicable settings.

---

# 10. Emergent Interaction Engine

## 10.1 Interaction philosophy

The system must not require developers to program every possible spell combination.

Instead, it should evaluate operations against shared properties and active laws.

A spell is an emergent outcome of the operations, interactions and constraints involved.

## 10.2 Interaction definition

```typescript
interface InteractionDefinition {
  id: string;
  name: string;

  participatingDomains: string[];

  conditions: Condition[];
  operations: string[];

  resourceCost?: ResourceCost;
  stabilityCost?: number;

  priority: number;
}
```

## 10.3 Interaction levels

**Direct interaction:** Operations affect the same property or entity.

**Rule-mediated interaction:** A magical law connects operations from different domains.

**Emergent interaction:** A sequence of transformations produces a behaviour that was never explicitly defined as a combined spell.

## 10.4 Dynamic compatibility

Compatibility should be evaluated using:

- Property types.
- Required inputs.
- Applicable laws.
- Valid targets.
- Available resources.
- Domain affinity.
- Stability consequences.

```typescript
interface CompatibilityResult {
  compatible: boolean;

  affinity: number;

  requiredProperties: string[];
  missingProperties: string[];

  applicableLaws: string[];

  estimatedCost: ResourceCost;
  estimatedInstability: number;
}
```

Domain affinity should influence efficiency and stability, not necessarily prohibit unusual combinations.

Unusual combinations should remain possible if the user supplies suitable operations and laws.

---

# 11. Continuous Simulation and Event Engine

## 11.1 Simulation model

enMajutsu uses a hybrid simulation architecture:

- Continuous simulation for ongoing state changes.
- Event-driven simulation for discrete actions and triggers.

Both must share one deterministic scheduler and authoritative world state.

## 11.2 Fixed timestep

Use a fixed simulation timestep, initially:

\[
\Delta t = \frac{1}{60}\text{ seconds}
\]

The simulation runs independently of rendering.

Rendering can interpolate between simulation snapshots.

## 11.3 Energy packets

Energy should be represented as a structured object.

```typescript
interface EnergyPacket {
  quantity: number;
  intensity: number;

  stability: number;
  temperature: number;
  frequency: number;

  composition: Record<string, number>;

  direction?: Vector3;
}
```

Distinguish:

- Quantity: how much energy exists.
- Intensity: energy concentration or strength.
- Flow rate: energy transferred per unit time.
- Stability: how reliably the energy behaves.

## 11.4 Energy transfer

A basic transfer equation:

\[
E_{\text{transfer}}
=
\min(E_{\text{available}},F_{\max}\Delta t)
\]

The system should account for energy, material, transformation costs and stability.

Users may intentionally configure worlds with altered conservation rules, but all such changes must be explicit and observable.

## 11.5 Simulation pipeline

Each simulation tick should:

1. Read a consistent state snapshot.
2. Evaluate energy sources.
3. Evaluate continuous operations.
4. Calculate transfers.
5. Apply transformations.
6. Update storage.
7. Evaluate conditions and thresholds.
8. Generate events.
9. Resolve scheduled events.
10. Validate constraints.
11. Commit state changes.
12. Emit causal records.
13. Publish a render snapshot.

All nodes must read a consistent tick snapshot to avoid accidental execution-order dependence.

## 11.6 Event system

Initial event types:

- Threshold reached.
- Trigger activated.
- Timer completed.
- Elemental reaction.
- Projectile created.
- Barrier activated.
- Overload.
- Stability failure.
- Transformation completed.

Events should use a deterministic priority queue ordered by simulation time and stable tie-breaking rules.

## 11.7 Cycles and feedback

Cycles are allowed, but must be controlled.

A circuit with instantaneous feedback can create infinite processing loops.

Use:
- Explicit delays.
- Buffers.
- Execution limits.
- Cycle detection.
- Stability constraints.

---

# 12. Special Domain Behaviour

## 12.1 Temporal manipulation

Each entity or region can have a local time-rate multiplier.

\[
dt_{\text{local}} = dt_{\text{global}}\times\tau
\]

Examples:

| Time rate | Behaviour |
|---|---|
| 0 | Frozen |
| 0.25 | Quarter speed |
| 0.5 | Half speed |
| 1 | Normal |
| 2 | Double speed |
| 5 | Five times faster |

This supports:
- Acceleration.
- Slowing.
- Stasis.
- Temporal bubbles.
- Accelerated growth.
- Delayed actions.
- Synchronization.

Never change the real application clock to implement time manipulation.

Use local simulation clocks.

Time travel and causality-breaking behaviour should be deferred until the basic temporal scheduler is stable.

## 12.2 Spatial manipulation

Spatial state:

```typescript
interface SpatialState {
  position: Vector3;
  orientation: Quaternion;

  scale: Vector3;

  dimensionality: number;

  regionId: string;
  anchorId?: string;
}
```

Spatial operations:

- Translation.
- Rotation.
- Scaling.
- Compression.
- Expansion.
- Folding.
- Anchoring.
- Distortion.

Spatial folding should modify relationships between regions, not simply teleport an object.

## 12.3 Biological simulation

```typescript
interface BiologicalState {
  vitality: number;

  growthRate: number;
  metabolism: number;
  regenerationRate: number;

  structure: StructuredValue;
  geneticPattern: StructuredValue;

  condition: string;
}
```

Initial biological entities should have simplified growth, resource and structural rules.

Potential interactions:

- Life + Time: accelerated growth.
- Life + Water: hydration.
- Life + Earth: root and structural development.
- Life + Information: pattern restoration.
- Life + Spatial: expanded biological structures.

## 12.4 Entropy and preservation

Entropy and death must remain separate.

Potential operations:

- Decay.
- Degradation.
- Dissolution.
- Severance.
- Preservation.
- Stabilization.
- Restoration.

Time acceleration + Entropy + Containment can create a decay chamber.

Life + Information + Energy can support a restoration mechanism.

---

# 13. Resource, Stability and Conflict Systems

## 13.1 Resource accounting

The simulation should track:

- Energy.
- Material.
- Stability.
- Processing capacity.
- Optional domain-specific resources.

Transformations must declare their costs and consequences.

## 13.2 Stability

Stability is a general simulation property.

Possible consequences:

| Stability | Behaviour |
|---|---|
| High | Predictable operation |
| Moderate | Leakage or reduced efficiency |
| Low | Distorted output or unintended reactions |
| Critical | Containment failure or circuit collapse |

The consequences should themselves be configurable through laws.

## 13.3 Conflict resolution

When multiple laws apply:

1. Validate their inputs and types.
2. Identify applicable scopes.
3. Determine explicit priority and conflict policy.
4. Evaluate resource and conservation constraints.
5. Calculate the combined effects.
6. Reject invalid state transitions or apply configured instability consequences.
7. Record the result.

Law resolution must not depend on arbitrary rune processing order.

---

# 14. Experimentation System

## 14.1 Experiment definition

```typescript
interface Experiment {
  id: string;
  name: string;

  worldProfileId: string;

  initialWorldState: WorldState;

  circuitId: string;

  variables: ExperimentVariable[];

  observations: Observation[];

  repetitions: number;
  randomSeed: number;
}
```

Every experiment should preserve:

- Initial world state.
- Circuit configuration.
- Domain definitions.
- Active laws.
- Resource levels.
- Simulation parameters.
- Random seed.
- Event history.
- Final outcome.

## 14.2 Experiment modes

### Free experimentation

Users can build and modify anything without progression restrictions.

### Controlled experimentation

Users vary specific parameters and compare outcomes.

### Research mode

The system identifies patterns and proposes hypotheses.

### Stress testing

Users push systems beyond normal limits and observe instability, overloads and unexpected reactions.

## 14.3 Parameter sweeps

Users should be able to vary parameters automatically.

Example:

- Time rate: 0.5–10.
- Energy supply: 10–100.
- Biological stability: 0.1–1.
- Containment strength: 0–100.

The system runs controlled experiments and records results.

## 14.4 Replay and branching

Every experiment should support:

- Pause.
- Step.
- Rewind to checkpoint.
- Branch into another experiment.
- Change parameters.
- Compare branches.

Use deterministic checkpoints and ordered input/event logs for reproducibility.

---

# 15. Research and Discovery System

## 15.1 Discovery philosophy

Discovery should be based on observed simulation outcomes.

The system must not claim that an interaction exists merely because two runes are present.

## 15.2 Discovery mechanisms

### Manual discovery

Users experiment and save useful configurations themselves.

### Pattern detection

The system identifies recurring relationships in simulation results.

### Hypothesis generation

The system proposes possible interactions and experiments that could test them.

Hypotheses must be clearly distinguished from verified behaviours.

## 15.3 Discovery records

```typescript
interface Discovery {
  id: string;
  name: string;

  involvedDomains: string[];
  involvedOperations: string[];

  observedConditions: Condition[];
  observedEffects: Effect[];

  stability: number;
  reproducibility: number;

  experimentIds: string[];

  status:
    | "hypothesis"
    | "observed"
    | "reproduced"
    | "validated";
}
```

Discovery statuses:

- Hypothesis: proposed, not observed.
- Observed: occurred once.
- Reproduced: repeated under equivalent conditions.
- Validated: passed defined validation criteria.

## 15.4 Causal graph

The circuit graph describes what the user built.

The causal graph describes what happened and why.

Every operation should record:

- Initiating rune.
- Executed operation.
- Changed properties.
- Applicable laws.
- Applied constraints.
- Resource consumption.
- Resulting events.

Users should be able to select an effect and inspect its causal chain.

---

# 16. Rendering and Visualization

## 16.1 2D rendering

Use SVG for:

- Circle geometry.
- Rune symbols.
- Connections.
- Energy pathways.
- Active states.
- Warnings.
- Selection and editing.

## 16.2 3D rendering

Use Three.js for:

- Projectiles.
- Barriers.
- Lightning.
- Steam.
- Particles.
- Test objects.
- Simple collisions.
- Spatial effects.

## 16.3 Rendering principle

Both renderers consume authoritative simulation snapshots.

Neither calculates magical logic independently.

The simulation remains deterministic even when rendering performance changes.

## 16.4 Interface layout

Initial desktop layout:

- Left: rune library.
- Centre: magic circle editor.
- Right: property and component inspector.
- Bottom: simulation controls and event log.

Views:

- Circle view.
- 3D world view.
- Split view.

Controls:

- Play.
- Pause.
- Step.
- Reset.
- Simulation speed.
- Test trigger.

---

# 17. Custom Rune Creation

Users should be able to create custom runes through two approaches.

## 17.1 Visual composite builder

Users combine existing components into a reusable subgraph.

A composite rune has:

- Exposed inputs.
- Exposed outputs.
- Internal graph.
- Configuration properties.
- Validation rules.
- Visual appearance.

## 17.2 Advanced operation builder

Advanced users define:

- Ports.
- Properties.
- Conditions.
- Operations.
- Costs.
- Constraints.
- Visual representation.

Use the same declarative rule system used by magical laws.

## 17.3 Versioning

Custom runes and domains need versioned definitions.

A saved project must retain enough information to understand which definition and version it uses.

Definition changes must not silently alter old projects.

---

# 18. Persistence and Project Format

enMajutsu should be local-first and support versioned project files.

A project should include:

```typescript
interface EnMajutsuProject {
  id: string;
  name: string;
  version: number;

  world: WorldProfile;

  domains: DomainDefinition[];
  properties: PropertyDefinition[];

  laws: ArcaneLaw[];

  circles: MagicCircle[];

  experiments: Experiment[];
  discoveries: Discovery[];
}
```

The complete format should also include or reference:

- Custom rune definitions.
- Custom operations.
- Composite graphs.
- World state.
- Simulation settings.
- Version information.
- Dependencies.
- Asset references.

Use a versioned JSON project format initially.

Project loading should validate schemas and migrate older project versions where possible.

---

# 19. Technical Stack

Recommended initial stack:

| Area | Technology |
|---|---|
| Language | TypeScript |
| UI | React |
| Build system | Vite |
| State management | Zustand |
| 2D graphics | SVG |
| 3D graphics | Three.js |
| Testing | Vitest |
| Browser testing | Playwright |
| Project format | Versioned JSON |
| Initial persistence | Local-first |
| Simulation execution | Dedicated simulation module |
| Later performance | Web Worker |

The simulation should initially run in a dedicated module with a clear interface. Move it into a Web Worker when performance or responsiveness requires it.

Avoid unnecessary backend dependencies in the first version.

---

# 20. Performance and Determinism

The simulation must be designed for reproducibility.

Requirements:

- Fixed timestep.
- Deterministic scheduling.
- Seeded randomness.
- Consistent state snapshots.
- Explicit operation ordering.
- Controlled numerical calculations.
- Bounded rule execution.
- Checkpoint support.
- Versioned definitions.

Custom rules must have limits on:

- Execution time.
- Operation count.
- Recursion.
- Memory usage.
- Event generation.
- State changes per tick.

The application must remain responsive even when a custom magical system becomes unstable.

---

# 21. Testing Strategy

## 21.1 Core circuit tests

- Generator to output.
- Generator to amplifier to output.
- Generator to reservoir to threshold to trigger.
- Fire and water transformation.
- Composite rune execution.

## 21.2 Emergent system tests

- Temporal acceleration affects biological growth.
- Spatial folding changes region relationships.
- Entropy degrades structural stability.
- Information patterns restore damaged structures.
- Custom domain interacts with a built-in domain.

## 21.3 Law tests

- Energy conservation.
- Modified conservation profiles.
- Conflicting laws.
- Priority resolution.
- Invalid rule detection.
- Constraint enforcement.

## 21.4 Determinism tests

Run identical experiments with identical initial conditions and seeds.

Expected results:
- Identical simulation states.
- Identical event ordering.
- Identical causal records.
- Identical resource consumption.

## 21.5 Persistence tests

- Save and reload projects.
- Restore custom domains.
- Restore world law profiles.
- Restore custom runes.
- Reproduce saved experiments.

---

# 22. Development Roadmap

The original prototype roadmap is expanded to accommodate the emergent architecture.

## Phase 1 — Application foundation

- React and TypeScript project.
- Basic interface.
- Circle geometry.
- Rune registry.
- Unified circuit graph.
- Project structure.

**Milestone:** Users can create and edit a basic magic circle.

## Phase 2 — Universal data foundation

- Property Registry.
- Domain Registry.
- Operation Registry.
- Typed properties.
- Versioned definitions.

**Milestone:** Add a new domain without changing the simulation engine.

## Phase 3 — Fundamental simulation

- Energy packets.
- Energy transfer.
- Storage.
- Continuous simulation.
- Event scheduler.
- Resource accounting.
- Stability system.

**Milestone:** A working circuit generates, transfers and transforms energy.

## Phase 4 — Magical law engine

- Declarative rule language.
- Rule parser.
- Rule compiler.
- Validation.
- World profiles.
- Law scopes and priorities.
- Constraint handling.

**Milestone:** Users can modify world laws and observe different outcomes.

## Phase 5 — Initial magical domains

- Elemental.
- Physical.
- Spatial.
- Temporal.

**Milestone:** Multiple domains interact through shared operations and laws.

## Phase 6 — Rendering and manifestation

- SVG renderer.
- Rune activity feedback.
- Energy pathways.
- Three.js environment.
- Basic 3D effects.
- Simulation visualization.

**Milestone:** A functional circuit produces visible 2D and 3D effects.

## Phase 7 — Advanced domains

- Biological.
- Informational.
- Entropic.
- Probability.

**Milestone:** Complex cross-domain interactions work.

## Phase 8 — Custom domain and rune creation

- Domain editor.
- Custom properties.
- Custom operations.
- Composite rune builder.
- Import and export.

**Milestone:** Users can build new magical systems without modifying application code.

## Phase 9 — Experimentation

- Controlled experiments.
- Parameter sweeps.
- Checkpoints.
- Replay.
- Branching.
- Comparisons.

**Milestone:** Users can run reproducible experiments.

## Phase 10 — Research and discovery

- Observation capture.
- Pattern detection.
- Hypothesis generation.
- Discovery records.
- Causal graph.

**Milestone:** The system can identify and explain previously unrecognized interactions.

## Phase 11 — Persistence and integration

- Versioned projects.
- Save and load.
- Definition migrations.
- Performance optimization.
- Complete workflow integration.

**Milestone:** A complete project can be saved, reopened and reproduced.

## Phase 12 — Advanced creator ecosystem

- Domain packages.
- Rune packages.
- Sharing.
- Dependency management.
- Compatibility checking.
- Extended creator tools.

**Milestone:** Users can share complete magical systems.

---

# 23. Initial Vertical Slice: enMajutsu 0.1

Before implementing the entire emergent architecture, build one working vertical slice.

The first demonstrable system should include:

1. Generate a basic magic circle.
2. Place a fire energy generator.
3. Place an amplifier.
4. Place a reservoir.
5. Place a threshold trigger.
6. Connect the components.
7. Run the simulation.
8. Observe energy transfer.
9. Reach the threshold.
10. Trigger an event.
11. Manifest a visible fireball in the 3D environment.

This must use the actual simulation engine.

The fireball must not be a prerecorded animation pretending to represent circuit execution.

The vertical slice proves that the editor, circuit graph, simulation, events and renderer work together.

---

# 24. Emergent Core 0.2 — First Major Architectural Milestone

After the initial vertical slice, the next major target is Emergent Core 0.2.

It must demonstrate:

- Built-in Elemental, Temporal and Biological domains.
- A user-created Resonance domain.
- Custom typed properties.
- Custom operations.
- Editable world laws.
- A law connecting temporal acceleration to biological growth.
- Resource and stability constraints.
- Reproducible experiments.
- Causal explanations.
- Saving and restoring the complete configuration.

## Acceptance criteria

The milestone is successful when a user can:

1. Create a custom domain without modifying engine code.
2. Define a new property and operation.
3. Change a fundamental world law.
4. Connect operations from two different domains.
5. Observe an interaction not explicitly implemented as a spell.
6. Repeat the experiment and obtain the same result.
7. Inspect why the effect happened.
8. Save and reload the world.
9. Reproduce the result.

This is the central proof of concept for enMajutsu.

---

# 25. Example Emergent Magical Systems

The following examples illustrate the intended creative potential.

## Accelerated Forest

Components:
- Biological growth.
- Temporal acceleration.
- Water source.
- Containment.
- Environmental sensors.

Result: A contained ecosystem that grows rapidly according to local conditions.

## Spatial Artillery

Components:
- Fire generator.
- Projectile formation.
- Spatial fold.
- Direction controller.
- Event trigger.

Result: A projectile enters one spatial region and exits through another.

## Self-Repairing Fortress

Components:
- Structural sensors.
- Earth material.
- Restoration operation.
- Information pattern.
- Energy reservoir.

Result: A structure detects damage and reconstructs itself using stored patterns and resources.

## Temporal Containment Field

Components:
- Spatial boundary.
- Temporal controller.
- Stability regulator.
- Energy reservoir.
- Environmental sensor.

Result: A region whose local time rate is independently controlled.

## Self-Expanding Biological Network

Components:
- Life generator.
- Information pattern.
- Temporal accelerator.
- Spatial fold.
- Resource collector.
- Reproduction controller.
- Stability regulator.

Result: A biological system that grows, reproduces and expands into connected spatial regions.

These are not predefined spell functions. They are combinations of general-purpose operations and laws.

---

# 26. Non-Negotiable Architectural Principles

The following principles should guide every future implementation decision.

1. **No spell-specific hardcoding:** The engine should execute general-purpose operations and laws.
2. **Domain independence:** New domains must not require modifications to core simulation logic.
3. **Composable operations:** Complex behaviours should emerge from simpler operations.
4. **Explicit causality:** Every meaningful state change should be explainable.
5. **Editable magical physics:** World rules belong to world profiles, not hardcoded engine assumptions.
6. **Controlled instability:** Unstable magic should produce modeled consequences, not application crashes.
7. **Deterministic simulation:** Equivalent inputs must produce reproducible results.
8. **Strong typing:** Properties and operations must declare valid types and relationships.
9. **Safe extensibility:** User-defined rules must run in a controlled execution environment.
10. **Renderer independence:** Visual effects must not control simulation behaviour.
11. **Versioned definitions:** Custom domains, operations and laws must be reproducible across project versions.
12. **Evidence-based discovery:** Research suggestions must be distinguished from observed and validated results.

---

# 27. Final Product Definition

enMajutsu is a programmable magical universe and visual magical engineering sandbox.

It combines:

- Procedural magic-circle construction.
- Visual circuit programming.
- General-purpose magical operations.
- Custom domain creation.
- Editable world physics.
- Continuous and event-driven simulation.
- 2D and 3D manifestation.
- Controlled experimentation.
- Emergent interaction discovery.
- Causal explanation and research.

Its defining feature is not the number of runes it contains.

It is the ability for users to create new magical capabilities from the underlying systems.

A user should eventually be able to invent a domain that the developers never anticipated, define how it interacts with existing domains, alter the world's laws to support it, construct a functional circuit around it, and discover behaviours through simulation.

**The ultimate design goal: enMajutsu should not be a game containing a fixed collection of magic. It should be a system in which users can engineer their own forms of magic.**