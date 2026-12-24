/**
 * Structured client-side degradation diagnostics.
 *
 * Replaces silent ad-hoc `console.warn` calls with a bounded in-memory ring
 * buffer mirrored onto `globalThis.__BIZSIM_CLIENT_WARNINGS__` so devtools,
 * E2E probes, and unit tests can inspect client fallbacks deterministically
 * while keeping the browser console warning intact.
 */

export interface ClientWarningRecord {
  readonly at: string
  readonly scope: string
  readonly message: string
}

const MAX_CLIENT_WARNINGS = 50
const warnings: ClientWarningRecord[] = []

function mirrorDiagnostics(): void {
  const host = globalThis as { __BIZSIM_CLIENT_WARNINGS__?: readonly ClientWarningRecord[] }
  host.__BIZSIM_CLIENT_WARNINGS__ = warnings.slice()
}

function formatError(error: unknown): string {
  if (error instanceof Error) return error.message || error.name
  if (typeof error === 'string') return error
  if (error === null || error === undefined) return String(error)
  try {
    const serialized = JSON.stringify(error)
    if (typeof serialized === 'string') return serialized
  } catch {
    // fall through to the string forms
  }
  return Object.prototype.toString.call(error)
}

/** Record one client degradation warning in the bounded ring buffer and console. */
export function reportClientWarn(scope: string, error: unknown): void {
  warnings.push({
    at: new Date().toISOString(),
    scope,
    message: formatError(error),
  })
  if (warnings.length > MAX_CLIENT_WARNINGS) warnings.shift()
  mirrorDiagnostics()
  if (typeof console !== 'undefined' && typeof console.warn === 'function') {
    console.warn(`bizsim: ${scope}`, error)
  }
}

/** Return a snapshot of recorded client degradation warnings (oldest first). */
export function readClientWarnings(): readonly ClientWarningRecord[] {
  return warnings.slice()
}

/** Clear recorded warnings on Cordis client fiber disposal. */
export function resetClientWarnings(): void {
  warnings.length = 0
  mirrorDiagnostics()
}
