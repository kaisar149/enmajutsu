import type { Expr, Step } from './program';
import type { Reaction } from '../engine/interaction';
/** Core data model (brief §5). Pure data: everything here is JSON-serialisable. */
export type PortType = 'energy' | 'signal' | 'structural';
export type PortDirection = 'input' | 'output';

export interface PortDefinition {
  id: string;
  name: string;
  type: PortType;
  direction: PortDirection;
  acceptedElements?: string[];
  capacity?: number;
  /** When both ends of a link declare one, they must match. */
  semantic?: string;
}

export interface Vector3 { x: number; y: number; z: number }
export type StorageType = 'number' | 'boolean' | 'string' | 'vector3';
export type PropertyValue = number | boolean | string | Vector3;

/** A versioned definition is addressed by both, so old projects keep their meaning. */
export interface Ref { id: string; version: number }

export type PropertyScope = 'packet' | 'rune' | 'entity' | 'region' | 'world';

export interface PropertyDefinition {
  id: string;
  version: number;
  name: string;
  /** How the value is stored. */
  type: StorageType;
  /** What the value means. Equal storage types are not interchangeable if this differs. */
  semantic: string;
  domain: string;
  /** Required for numbers. */
  unit?: string;
  /** Which object holds the value. */
  scope: PropertyScope;
  defaultValue: PropertyValue;
  minimum?: number;
  maximum?: number;
  mutable: boolean;
  description: string;
}

export interface OperationDefinition {
  id: string;
  version: number;
  name: string;
  domain: string;
  inputs: PortDefinition[];
  outputs: PortDefinition[];
  requiredProperties: Ref[];
  modifiedProperties: Ref[];
  executionMode: 'continuous' | 'event' | 'hybrid';
  operationType: 'property' | 'transformation' | 'relationship' | 'rule';
  behaviour?: Behaviour;
  resourceCost?: { energy: number };
  stabilityCost?: number;
}

/**
 * What an operation does, entirely as data. The slots combine freely; the engine never asks which
 * operation it is running. Expressions may read the rune's numeric settings and held `quantity`.
 */
export interface Behaviour {
  kind: 'program';
  /** Energy created each second. */
  source?: Expr;
  /** Most energy this rune holds. */
  capacity?: Expr;
  /** Run on each arriving packet. */
  steps?: Step[];
  /** Value sent along signal links each tick. */
  report?: Expr;
  /** Pulses when this turns true; may read `signal`, the sum of incoming signals. */
  fire?: Expr;
  /** Consumes held energy, under the laws, when triggered. */
  discharge?: boolean;
}

/** A domain's note that it meets another. `version` names the executable definition, if there is one. */
export interface InteractionDefinition { id: string; withDomain: string; description: string; version?: number }

export interface DomainDefinition {
  id: string;
  version: number;
  name: string;
  description: string;
  properties: Ref[];
  operations: Ref[];
  laws: string[];
  compatibleDomains: string[];
  interactions: InteractionDefinition[];
  tags: string[];
  author: string;
  /** The user's own colour, stored unchanged. */
  colour?: string;
}

/** A rune's use of a registered property, optionally with its own default and range. */
export interface PropertyUse extends Ref { defaultValue?: PropertyValue; minimum?: number; maximum?: number }

export interface RuneDefinition {
  id: string;
  name: string;
  category: string;
  version: number;
  description: string;
  /** Stored unchanged; adjusted only at display time. */
  colour: string;
  /** SVG path on a 16x16 grid. Appearance only. */
  glyph: string;
  ports: PortDefinition[];
  properties: PropertyDefinition[];
  execution: { continuous?: boolean; eventDriven?: boolean };
  operations: Ref[];
  // `processor` (brief §5.1) arrives with the simulation.
}

/** A rune as stored in a package or project: properties are references. */
export type RuneSource = Omit<RuneDefinition, 'properties'> & { properties: PropertyUse[] };

/** Definitions as data. Built-in and custom content use the same shape. */
export interface DefinitionPackage {
  domains: DomainDefinition[];
  properties: PropertyDefinition[];
  operations: OperationDefinition[];
  runes: RuneSource[];
  /** Optional, so packages from before the interaction editor stay valid. */
  interactions?: Reaction[];
}

export interface RuneInstance {
  id: string;
  definitionId: string;
  definitionVersion: number;
  position: { x: number; y: number; rotation: number };
  configuration: Record<string, PropertyValue>;
  enabled: boolean;
}

export interface CircuitConnection {
  id: string;
  sourceNodeId: string;
  sourcePortId: string;
  targetNodeId: string;
  targetPortId: string;
  type: PortType;
  enabled: boolean;
  configuration?: { flowRate?: number; delay?: number };
}

/** Decorative geometry. Centred on (0,0). Never creates a functional connection. */
export type Shape =
  | { id: string; hidden?: boolean; kind: 'path'; points: { x: number; y: number }[]; closed: boolean }
  | { id: string; hidden?: boolean; kind: 'ring'; radius: number }
  | { id: string; hidden?: boolean; kind: 'spokes'; count: number; inner: number; outer: number; rotation: number }
  | { id: string; hidden?: boolean; kind: 'polygon'; sides: number; radius: number; rotation: number };

export interface CircleGeometry {
  shapes: Shape[];
}

export interface MagicCircle {
  id: string;
  name: string;
  version: number;
  geometry: CircleGeometry;
  runes: RuneInstance[];
  connections: CircuitConnection[];
  /** Editing convenience only: grouped runes are selected together. No effect on the circuit. */
  groups: { id: string; runeIds: string[] }[];
  settings: { simulationSpeed: number; containmentEnabled: boolean };
}
