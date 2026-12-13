import '../../checks/test/preload.ts'
import { afterAll, expect } from 'vitest'
import { shouldCollectChildCoverage } from '../../checks/test/child-coverage.ts'

declare global {
  var __BSIM_REGISTER_CLEANUP__: ((fn: () => void) => void) | undefined
}

globalThis.__BSIM_REGISTER_CLEANUP__ = (fn: () => void) => {
  afterAll(fn)
}

// The host coverage baseline must keep the lines a spawned CLI executes. The
// runner sets this directory only for coverage runs; children inherit it and
// `checks/test/child-coverage.ts` converts their V8 JSON after the run. Limit
// forwarding to `.e2e` / `.entry` suites so policy/gate suites (`tests/checks/`)
// spawning `tsc`/`oxlint`/`vitest`/`bash` do not pollute `child-v8/`.
const childCoverageDir = process.env.BSIM_CHILD_COVERAGE_DIR
if (childCoverageDir && shouldCollectChildCoverage(expect.getState().testPath)) {
  process.env.NODE_V8_COVERAGE = childCoverageDir
} else if (childCoverageDir) {
  delete process.env.NODE_V8_COVERAGE
}
