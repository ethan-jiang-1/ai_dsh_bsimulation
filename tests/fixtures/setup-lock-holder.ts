/**
 * Test fixture: holds `<home>/bizsim/.setup.lock`, reads the existing setup
 * registry, waits for a go file, sleeps, merges one profile entry, and commits
 * atomically so concurrent `writeSetup` calls can be proven serialized.
 *
 * argv: <home> <profile> <hold-ms> <go-file>
 */
import fs from 'node:fs'
import path from 'node:path'
import { withFileLock } from '../../packages/bizsim-pack/src/lib/state.ts'
import { readSetupRegistry, setupPath } from '../../packages/bizsim-pack/src/lib/setup-record.ts'

const [home = '', profile = 'alpha', ms = '500', goFile = ''] = process.argv.slice(2)
const file = setupPath(home)
const dir = path.dirname(file)
fs.mkdirSync(dir, { recursive: true, mode: 0o700 })
const lockFile = path.join(dir, '.setup.lock')

withFileLock(lockFile, () => {
  const registry = readSetupRegistry(home)
  const profiles = Object.create(null) as Record<string, Record<string, unknown>>
  if (registry?.schema === 1) {
    profiles[registry.record.profile] = registry.record
  } else if (registry?.schema === 2) {
    for (const [name, entry] of Object.entries(registry.profiles)) profiles[name] = entry
  }
  process.stdout.write('held\n')
  if (goFile) {
    const deadline = Date.now() + 60_000
    while (!fs.existsSync(goFile) && Date.now() < deadline) {
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10)
    }
  }
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, Number(ms))
  profiles[profile] = {
    home,
    profile,
    installSpec: 'file:/tmp/pack',
    port: 13132,
    pack: { name: 'dsh-bizsim-pack', version: '0.1.6', digest: 'a'.repeat(64) },
  }
  const tmp = path.join(dir, `.setup.fixture.${process.pid}.tmp`)
  fs.writeFileSync(tmp, `${JSON.stringify({ schema: 2, profiles }, null, 2)}\n`, { mode: 0o600 })
  fs.renameSync(tmp, file)
  process.stdout.write('released\n')
}, { subject: 'setup registry' })
