import '../../checks/test/preload.ts'
import { afterAll } from 'vitest'

declare global {
  var __BSIM_REGISTER_CLEANUP__: ((fn: () => void) => void) | undefined
}

globalThis.__BSIM_REGISTER_CLEANUP__ = (fn: () => void) => {
  afterAll(fn)
}

// The host coverage baseline must keep the lines a spawned CLI executes. The
// runner sets this directory only for coverage runs; children inherit it and
// `checks/test/child-coverage.ts` converts their V8 JSON after the run.
const childCoverageDir = process.env.BSIM_CHILD_COVERAGE_DIR
if (childCoverageDir) process.env.NODE_V8_COVERAGE = childCoverageDir
