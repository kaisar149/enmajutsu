/** Built-in runes as data. The engine never branches on any of these ids. */
import type { PropertyDefinition, RuneDefinition } from '../model/types';

const num = (
  id: string, name: string, domain: string, defaultValue: number,
  minimum: number, maximum: number, description: string, unit?: string,
): PropertyDefinition => ({ id, name, type: 'number', domain, defaultValue, minimum, maximum, mutable: true, description, unit });

export const BUILT_IN_RUNES: readonly RuneDefinition[] = [
  {
    id: 'core.fire-generator', name: 'Fire generator', category: 'Sources', version: 1,
    description: 'Produces fire energy.', colour: '#e58f72',
    glyph: 'M8 2c1 3 4 4 4 8a4 4 0 0 1-8 0c0-2 1-3 2-4 0 2 1 2 2 2 0-2-1-4 0-6z',
    ports: [{ id: 'out', name: 'Energy out', type: 'energy', direction: 'output', acceptedElements: ['fire'] }],
    properties: [num('output-rate', 'Output rate', 'elemental', 10, 0, 1000, 'Energy produced each second.', 'E/s')],
    execution: { continuous: true },
  },
  {
    id: 'core.amplifier', name: 'Amplifier', category: 'Transforms', version: 1,
    description: 'Raises the strength of energy passing through.', colour: '#e5b567',
    glyph: 'M3 13L8 3l5 10zM8 8v3',
    ports: [
      { id: 'in', name: 'Energy in', type: 'energy', direction: 'input' },
      { id: 'out', name: 'Energy out', type: 'energy', direction: 'output' },
    ],
    properties: [num('gain', 'Gain', 'energy', 2, 0, 10, 'Multiplier applied to intensity.', '×')],
    execution: { continuous: true },
  },
  {
    id: 'core.reservoir', name: 'Reservoir', category: 'Storage', version: 1,
    description: 'Stores energy and reports its level.', colour: '#8fb8e6',
    glyph: 'M3 4h10v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 9h10',
    ports: [
      { id: 'in', name: 'Energy in', type: 'energy', direction: 'input' },
      { id: 'out', name: 'Energy out', type: 'energy', direction: 'output' },
      { id: 'level', name: 'Level', type: 'signal', direction: 'output' },
    ],
    properties: [num('capacity', 'Capacity', 'energy', 100, 1, 100000, 'Most energy it can hold.', 'E')],
    execution: { continuous: true },
  },
  {
    id: 'core.threshold-trigger', name: 'Threshold trigger', category: 'Control', version: 1,
    description: 'Signals when its input reaches a threshold.', colour: '#bba9e6',
    glyph: 'M2 12h5V4h7M2 8h2M6 8h2M10 8h2',
    ports: [
      { id: 'level', name: 'Level', type: 'signal', direction: 'input' },
      { id: 'fired', name: 'Fired', type: 'signal', direction: 'output' },
    ],
    properties: [num('threshold', 'Threshold', 'energy', 50, 0, 100000, 'Level at which it fires.', 'E')],
    execution: { eventDriven: true },
  },
  {
    id: 'core.output', name: 'Output', category: 'Outputs', version: 1,
    description: 'Releases stored energy when triggered.', colour: '#8dd0c4',
    glyph: 'M8 2a6 6 0 1 0 0 12A6 6 0 0 0 8 2zM8 6a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
    ports: [
      { id: 'in', name: 'Energy in', type: 'energy', direction: 'input' },
      { id: 'release', name: 'Release', type: 'signal', direction: 'input' },
    ],
    properties: [],
    execution: { eventDriven: true },
  },
  {
    id: 'core.anchor', name: 'Anchor', category: 'Structure', version: 1,
    description: 'Gives a fixed point to brace against.', colour: '#a9c8a0',
    glyph: 'M8 3v10M4 9a4 4 0 0 0 8 0M6 5h4',
    ports: [{ id: 'hold', name: 'Hold', type: 'structural', direction: 'output' }],
    properties: [],
    execution: {},
  },
  {
    id: 'core.seal', name: 'Seal', category: 'Structure', version: 1,
    description: 'A containment point held by an anchor.', colour: '#e39aa6',
    glyph: 'M3 3h10v10H3zM6 6h4v4H6z',
    ports: [{ id: 'brace', name: 'Brace', type: 'structural', direction: 'input' }],
    properties: [],
    execution: {},
  },
];
