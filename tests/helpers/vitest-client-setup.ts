import '../../checks/test/preload.mjs'
import { afterAll, beforeEach } from 'vitest'
import { setDshPrimitives } from '../../packages/bizsim-pack/src/client/contract/dsh-primitives.tsx'

declare global {
  var __BSIM_REGISTER_CLEANUP__: ((fn: () => void) => void) | undefined
}

globalThis.__BSIM_REGISTER_CLEANUP__ = (fn) => {
  afterAll(fn)
}

setDshPrimitives(null)

beforeEach(() => {
  setDshPrimitives(null)
})
