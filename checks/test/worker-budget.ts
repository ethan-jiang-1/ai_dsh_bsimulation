import os from 'node:os'

/** Hard ceiling: one fork may itself spawn bsim CLI / git / host children. */
const MAX_TEST_WORKERS = 4

/**
 * Vitest defaults to `availableParallelism() - 1` forks. That assumes one
 * runnable thread per core; these suites spawn child process trees, so an
 * uncapped pool puts dozens of runnable processes behind ten cores and starves
 * the dev host and browser. Keep the pool at half the cores (max four) and let
 * BSIM_TEST_WORKERS opt into another budget deliberately.
 */
export function vitestWorkerBudget(
  env: NodeJS.ProcessEnv = process.env,
  parallelism: number = os.availableParallelism(),
): number {
  const raw = env.BSIM_TEST_WORKERS?.trim()
  if (raw) {
    const override = Number(raw)
    if (Number.isInteger(override) && override >= 1) return override
  }
  const cores = Number.isFinite(parallelism) ? Math.max(1, Math.floor(parallelism)) : 1
  return Math.max(1, Math.min(MAX_TEST_WORKERS, Math.floor(cores / 2)))
}
