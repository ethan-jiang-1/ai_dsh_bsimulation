/**
 * Test fixture: a workspace-settings writer that holds the workspace-level
 * `_run-settings.json` lock, reads its snapshot, waits for the parent's go
 * file, sleeps, then commits that snapshot merged with one field. Another
 * process trying to write in that window must wait for the lock; without the
 * lock it would overwrite this writer's stale snapshot and lose its own update.
 *
 * argv: <workspace> <field> <value> <hold-ms> <go-file>
 */
import fs from 'node:fs'
import { withFileLock } from '../../packages/bizsim-pack/src/lib/state.ts'
import {
  normalizeRunSettings,
  readRunSettingsResult,
  runSettingsLockPath,
  runSettingsPath,
} from '../../packages/bizsim-pack/src/lib/run-settings.ts'

const [workspace = '', field = 'pace', value = 'fast', ms = '600', goFile = ''] = process.argv.slice(2)

withFileLock(runSettingsLockPath(workspace), () => {
  const before = readRunSettingsResult(workspace)
  if (!before.ok) {
    process.stderr.write('settings unreadable\n')
    process.exitCode = 1
    return
  }
  process.stdout.write('held\n')
  // Wait for the parent to know we hold the lock (and to start its write).
  if (goFile) {
    const deadline = Date.now() + 60_000
    while (!fs.existsSync(goFile) && Date.now() < deadline) {
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10)
    }
  }
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, Number(ms))
  const next = normalizeRunSettings({ ...before.settings, [field]: value, updatedAt: new Date().toISOString() })
  // The stale snapshot lands while this process still owns the lock; a real
  // writer must do its read→merge→write inside the same critical section.
  fs.writeFileSync(runSettingsPath(workspace), `${JSON.stringify(next, null, 2)}\n`)
  process.stdout.write('released\n')
})
