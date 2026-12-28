/** Stable, machine-readable diagnostics shared by package, project and circuit validation. */
export type DiagnosticSeverity = 'error' | 'warning' | 'info';
export interface Diagnostic {
  code: string;
  severity: DiagnosticSeverity;
  location: string;
  reference?: { id: string; version?: number };
  explanation: string;
  remediation: string;
}

export function diagnostic(code: string, location: string, explanation: string, remediation: string, reference?: Diagnostic['reference']): Diagnostic {
  return { code, severity: 'error', location, ...(reference ? { reference } : {}), explanation, remediation };
}

/** Convert legacy validation errors into stable codes without exposing parser wording as an API. */
export function fromError(error: unknown, fallbackLocation = 'project'): Diagnostic {
  const message = error instanceof Error ? error.message : 'The operation could not be completed.';
  const lower = message.toLowerCase();
  const code = lower.includes('unknown') || lower.includes('not available') ? 'reference.unresolved'
    : lower.includes('already registered') || lower.includes('differs') || lower.includes('new version') ? 'definition.version_conflict'
    : lower.includes('json') ? 'project.invalid_json'
    : lower.includes('newer') || lower.includes('migration') ? 'project.version_unsupported'
    : lower.includes('cycle') ? 'circuit.invalid_cycle'
    : lower.includes('cost') || lower.includes('resource') ? 'simulation.resource_insufficient'
    : 'validation.failed';
  const location = message.includes(':') ? message.slice(0, message.indexOf(':')).trim() || fallbackLocation : fallbackLocation;
  const remediation = code === 'reference.unresolved' ? 'Install or include the exact referenced definition version, then try again.'
    : code === 'definition.version_conflict' ? 'Publish the changed definition as a new version; do not overwrite an existing version.'
    : code === 'project.version_unsupported' ? 'Open this project with a compatible app version or add the missing migration.'
    : code === 'project.invalid_json' ? 'Check that the file is complete, valid JSON, and has not been truncated.'
    : 'Review the referenced item and its inputs, correct the issue, and retry.';
  return diagnostic(code, location, message, remediation);
}
