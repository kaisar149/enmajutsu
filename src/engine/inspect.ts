/**
 * Compatibility and validation inspector (roadmap 8.5). Reads definitions and tries each operation
 * and interaction once on a sample of 100 E. It changes nothing.
 */
import { meaningProblem } from '../model/meaning';
import { programProblem } from '../model/program';
import type { DomainDefinition, PropertyDefinition, RuneDefinition } from '../model/types';
import { dimension, same, UNKNOWN_UNIT } from '../model/units';
import { react, type Reaction } from './interaction';
import type { Catalog } from './registry';
import { empty } from './sim/packet';
import { runProgram } from './sim/program';
import { stabilityLevel } from './sim/simulate';

export type Severity = 'problem' | 'warning' | 'note';
export interface Finding { severity: Severity; subject: string; explanation: string; remediation: string }
export interface Setup {
  /** Names of the laws switched on. */
  laws: readonly string[];
  /** Interaction versions the open project runs. */
  pins: readonly { id: string; version: number }[];
}

const SAMPLE = { quantity: 100_000, intensity: 1000, stability: 1000, temperature: 293_000, frequency: 1000 };
const CONSEQUENCE = { high: '', moderate: 'About a tenth of the energy would leak.', low: 'Intensity would be halved.', critical: 'Containment may fail.' };
const ORDER: Severity[] = ['problem', 'warning', 'note'];

const defaultsOf = (runes: RuneDefinition[], id: string): number[] => [...new Set(runes.flatMap((r) =>
  r.properties.flatMap((p) => (p.id === id && typeof p.defaultValue === 'number' ? [Math.round(p.defaultValue * 1000)] : []))))];

export function inspect(catalog: Catalog, selected: readonly DomainDefinition[], setup: Setup): Finding[] {
  const domains = [...new Map(selected.map((d) => [d.id, d])).values()];
  const ids = domains.map((d) => d.id);
  const name = (id: string) => catalog.domains.get(id)?.name ?? id;
  const found: Finding[] = [];
  const add = (severity: Severity, subject: string, explanation: string, remediation = '') => {
    if (!found.some((f) => f.subject === subject && f.explanation === explanation)) found.push({ severity, subject, explanation, remediation });
  };
  const runes = catalog.runes.list();
  const elements = new Set(runes.filter((r) => r.operations.some((o) => ids.includes(catalog.operations.get(o.id, o.version)?.domain ?? '')))
    .flatMap((r) => r.ports.flatMap((p) => (p.direction === 'output' ? p.acceptedElements ?? [] : []))));

  const meaningsOf = (properties: PropertyDefinition[]) => [
    Object.fromEntries(properties.map((p) => [p.id, p.semantic])),
    Object.fromEntries(properties.flatMap((p) => (p.unit === undefined ? [] : [[p.id, p.unit]]))),
  ] as const;

  const all: PropertyDefinition[] = [];
  const interactions = new Set<string>();
  for (const d of domains) {
    for (const ref of d.properties) {
      const p = catalog.properties.get(ref.id, ref.version);
      if (p) all.push(p);
      else add('problem', d.name, `Property ${ref.id}@${ref.version} is missing.`, 'Import the package that provides this version.');
    }
    for (const other of [...d.compatibleDomains, ...d.interactions.map((x) => x.withDomain)]) {
      if (!catalog.domains.get(other)) add('problem', d.name, `It refers to the domain ${other}, which is not installed.`, 'Import that domain.');
    }
    d.interactions.forEach((x) => { if (x.version !== undefined) interactions.add(x.id); });

    for (const ref of d.operations) {
      const op = catalog.operations.get(ref.id, ref.version);
      if (!op) { add('problem', d.name, `Operation ${ref.id}@${ref.version} is missing.`, 'Import the package that provides this version.'); continue; }
      const properties = op.requiredProperties.flatMap((r) => {
        const p = catalog.properties.get(r.id, r.version);
        if (!p) add('problem', op.name, `It needs property ${r.id}@${r.version}, which is missing.`, 'Import the package that provides it.');
        return p ? [p] : [];
      });
      const rune = runes.find((r) => r.operations.some((o) => o.id === op.id && o.version === op.version));
      if (!rune) add('warning', op.name, 'No rune runs this version, so it cannot be placed in a circuit.', 'Activate a new version of the domain to publish a rune.');
      const steps = op.behaviour?.steps;
      if (!steps || properties.length !== op.requiredProperties.length) continue;
      const why = programProblem(steps, properties.map((p) => p.id)) || meaningProblem(steps, [], ...meaningsOf(properties));
      if (why) { add('problem', op.name, `Its expression is invalid: ${why}.`, 'Correct it in a new version of the domain.'); continue; }
      const params = Object.fromEntries(properties.flatMap((p) => {
        const [value] = rune ? defaultsOf([rune], p.id) : [];
        return value === undefined ? [] : [[p.id, value]];
      }));
      const effect = runProgram(steps, SAMPLE, params);
      if (effect.failed) { add('warning', op.name, `On the sample packet it fails: ${effect.failed}.`, 'Check its conditions and default values.'); continue; }
      if (effect.consumed) add('note', op.name, `Uses ${effect.consumed / 1000} E of a 100 E packet.`);
      const level = stabilityLevel(effect.writes.stability ?? SAMPLE.stability);
      if (level !== 'high') add('warning', op.name, `Leaves stability ${level}. ${CONSEQUENCE[level]}`, 'Lower its stability cost.');
    }
  }

  // The same meaning must measure the same thing on both sides.
  for (const [i, a] of all.entries()) {
    for (const b of all.slice(i + 1)) {
      if (a.semantic !== b.semantic || !a.unit || !b.unit || a.unit === UNKNOWN_UNIT || b.unit === UNKNOWN_UNIT) continue;
      if (!same(dimension(a.unit), dimension(b.unit))) add('problem', `${a.name} and ${b.name}`, `Both mean ${a.semantic}, but one is in ${a.unit} and the other in ${b.unit}.`, 'Use one unit, or give them different meanings.');
    }
  }

  for (const id of [...interactions].sort()) {
    const newest = catalog.interactions.get(id);
    const pin = setup.pins.find((p) => p.id === id);
    const i: Reaction | undefined = catalog.interactions.get(id, pin?.version);
    if (!i || !newest) { add('problem', id, 'Its definition is missing.', 'Import the package that provides it.'); continue; }
    if (i.version !== newest.version) add('warning', i.name, `This project runs version ${i.version}; version ${newest.version} is installed.`, 'Activate a new version of the domain to move the project.');
    const absent = (i.domains ?? []).filter((d) => !ids.includes(d));
    if (absent.length) { add('note', i.name, `Also needs ${absent.map(name).join(', ')}, so it is not tried here.`, 'Compare with that domain.'); continue; }
    let blocked = false;
    const block = (severity: Severity, explanation: string, remediation: string) => { blocked = true; add(severity, i.name, explanation, remediation); };
    for (const law of i.laws ?? []) if (!setup.laws.includes(law)) block('warning', `The law ${law} is not switched on.`, 'Switch it on in Laws.');
    for (const e of i.participants) if (!elements.has(e)) block('warning', `Neither domain emits ${e}.`, `Add a source of ${e} to the circuit.`);
    const supplied: Record<string, number[]> = {};
    for (const r of i.requires ?? []) {
      const label = catalog.properties.get(r.id, r.version)?.name ?? r.id;
      const values = defaultsOf(runes, r.id);
      if (!values.length) block('problem', `No rune carries ${label}.`, 'Add an operation that reads it, which gives its rune that setting.');
      else {
        supplied[r.id] = [values[0]!];
        if (values.length > 1) add('note', i.name, `Runes have different defaults for ${label}; feeding runes must agree.`, 'Set the same value on each.');
      }
    }
    if (blocked) continue;
    const share = i.participants.length ? SAMPLE.quantity / i.participants.length : 0;
    const composition = i.participants.length ? Object.fromEntries(i.participants.map((e) => [e, share])) : { raw: SAMPLE.quantity };
    const operations = Object.fromEntries((i.operations ?? []).flatMap((r) => {
      const steps = catalog.operations.get(r.id, r.version)?.behaviour?.steps;
      return steps ? [[`${r.id}@${r.version}`, steps]] : [];
    }));
    const trial = react([i], { ...empty(), ...SAMPLE, composition }, { domains: ids, laws: setup.laws, supplied, operations });
    const result = trial.outcomes[0]!;
    if (result.status !== 'applied') add('warning', i.name, `On the sample packet it is ${result.status}: ${result.reason}. ${trial.lost ? 'The energy would be lost.' : ''}`.trim(), 'Check its conditions and default values.');
    else {
      add('note', i.name, `Can run. Uses ${result.consumed / 1000} E of a 100 E packet.`);
      const level = stabilityLevel(trial.packet.stability);
      if (level !== 'high') add('warning', i.name, `Leaves stability ${level}. ${CONSEQUENCE[level]}`, 'Lower its stability cost.');
    }
  }
  return found.sort((a, b) => ORDER.indexOf(a.severity) - ORDER.indexOf(b.severity));
}
