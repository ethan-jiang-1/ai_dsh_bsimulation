/**
 * Test-only preload: every test file/process gets its own empty DSH home.
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { TEST_HOME_ENV } from './home.ts'

const EXIT_REGISTERED_KEY = Symbol.for('bsim.preload.exitRegistered')
const CREATED_HOMES_KEY = Symbol.for('bsim.preload.createdHomes')
const globalStore = globalThis as Record<symbol, unknown>

const createdHomes = (globalStore[CREATED_HOMES_KEY] as Set<string> | undefined) ?? new Set<string>()
globalStore[CREATED_HOMES_KEY] = createdHomes

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-test-home-'))
createdHomes.add(home)
process.env.DSH_HOME = home
process.env[TEST_HOME_ENV] = home
process.env.BSIM_INHERIT_CREDENTIALS = '0'
for (const key of Object.keys(process.env)) {
  if (key.endsWith('_API_KEY')) Reflect.deleteProperty(process.env, key)
}

if (!globalStore[EXIT_REGISTERED_KEY]) {
  globalStore[EXIT_REGISTERED_KEY] = true
  process.on('exit', () => {
    for (const dir of createdHomes) {
      try {
        fs.rmSync(dir, { recursive: true, force: true })
      } catch {
        /* a leaked temp dir is harmless; the OS reclaims it */
      }
    }
  })
}
