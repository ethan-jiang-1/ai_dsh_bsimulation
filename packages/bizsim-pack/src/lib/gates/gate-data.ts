import { GrammarError } from '../document.ts'
import { isArtifactReadError } from '../read.ts'
import { errorMessageOf } from '../value.ts'
import type { GateCheckResult } from './read-state.ts'

/**
 * Run a gate body so malformed artifact reads are data, not exceptions: a
 * GrammarError or an ArtifactReadError becomes one `{ok:false, errors}` row.
 * Anything else is a programming error and still throws.
 */
export function gateData(run: () => GateCheckResult): GateCheckResult {
  try {
    return run()
  } catch (error) {
    if (error instanceof GrammarError) return { ok: false, errors: [error.message] }
    if (isArtifactReadError(error)) return { ok: false, errors: [errorMessageOf(error)] }
    throw error
  }
}
