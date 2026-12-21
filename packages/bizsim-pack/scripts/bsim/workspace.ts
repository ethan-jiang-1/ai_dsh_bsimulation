/** Workspace/run-set resolution lives with the libraries; this path keeps the CLI imports stable. */
export * from '../../src/lib/workspace.ts'

/**
 * `BSIM_CASES` was removed in 0.3.0. Every write entry (init/setup/ingest/adopt)
 * must refuse it before it creates a run set or a deployment record; the read
 * path already refuses it in `resolveWorkspace`.
 */
export function assertNoLegacyCasesEnv(): void {
  if ((process.env.BSIM_CASES || '').trim() !== '') {
    throw new Error('BSIM_CASES was removed in 0.3.0; pass --workspace <project directory>')
  }
}
