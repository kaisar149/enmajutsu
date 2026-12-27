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
}

export interface PropertyDefinition {
  id: string;
  name: string;
  type: 'number' | 'boolean';
  domain: string;
  unit?: string;
  defaultValue: number | boolean;
  minimum?: number;
  maximum?: number;
  mutable: boolean;
  description: string;
}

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
  // `processor` (brief §5.1) arrives with the simulation in Phase 3.
}

export interface RuneInstance {
  id: string;
  definitionId: string;
  definitionVersion: number;
  position: { x: number; y: number; rotation: number };
  configuration: Record<string, number | boolean>;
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
