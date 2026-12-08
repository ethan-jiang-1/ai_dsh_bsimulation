import '../../checks/test/preload.ts'
import { afterAll } from 'vitest'

declare global {
  var __BSIM_REGISTER_CLEANUP__: ((fn: () => void) => void) | undefined
}

globalThis.__BSIM_REGISTER_CLEANUP__ = (fn: () => void) => {
  afterAll(fn)
}
