import { test } from 'vitest'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { ROOT } from '../../helpers/paths.ts'

const SCRIPT = path.join(ROOT, 'tools/dev/run-silent.sh')

test('run-silent.sh uses LF endings, strict bash mode, and executable permissions', () => {
  const raw = fs.readFileSync(SCRIPT, 'utf8')
  assert.doesNotMatch(raw, /\r/, 'run-silent.sh must use LF line endings')
  assert.match(raw, /set -euo pipefail/)
  if (process.platform !== 'win32') {
    const mode = fs.statSync(SCRIPT).mode & 0o111
    assert.notEqual(mode, 0, 'run-silent.sh must be executable')
  }
})

test('green run emits one summary line to stdout and captures full log to RUN_SILENT_LOG_DIR', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'run-silent-ok-'))
  try {
    const res = spawnSync(
      'bash',
      [SCRIPT, 'noisy-ok', 'node', '-e', 'for (let i = 1; i <= 250; i++) console.log("line-" + i);'],
      { cwd: ROOT, env: { ...process.env, RUN_SILENT_LOG_DIR: tmp }, encoding: 'utf8' },
    )
    assert.equal(res.status, 0)
    assert.match(res.stdout, /^✓ noisy-ok \(\d+s\)\n$/)
    assert.equal(res.stderr, '')
    const logBody = fs.readFileSync(path.join(tmp, 'noisy-ok.log'), 'utf8')
    assert.match(logBody, /line-1\n/)
    assert.match(logBody, /line-250\n/)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('failing run preserves non-zero exit code, bounds stderr <= 40 lines, and records full log', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'run-silent-fail-'))
  try {
    const res = spawnSync(
      'bash',
      [SCRIPT, 'noisy-fail', 'node', '-e', 'for (let i = 1; i <= 120; i++) console.error("err-" + i); process.exit(42);'],
      { cwd: ROOT, env: { ...process.env, RUN_SILENT_LOG_DIR: tmp }, encoding: 'utf8' },
    )
    assert.equal(res.status, 42)
    assert.equal(res.stdout, '')
    const stderrLines = res.stderr.trimEnd().split('\n')
    assert.ok(stderrLines.length <= 40, `stderr exceeded 40 lines (${stderrLines.length})`)
    assert.match(res.stderr, /noisy-fail\.log/)
    assert.match(res.stderr, /err-120/)
    assert.doesNotMatch(res.stderr, /\berr-1\n/)
    const fullLog = fs.readFileSync(path.join(tmp, 'noisy-fail.log'), 'utf8')
    assert.match(fullLog, /err-1\n/)
    assert.match(fullLog, /err-120\n/)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('rejects unsafe path-traversal labels cleanly without writing outside RUN_SILENT_LOG_DIR', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'run-silent-bad-'))
  try {
    const bad = spawnSync('bash', [SCRIPT, '../escape', 'true'], {
      cwd: ROOT,
      env: { ...process.env, RUN_SILENT_LOG_DIR: tmp },
      encoding: 'utf8',
    })
    assert.equal(bad.status, 2)
    assert.match(bad.stderr, /invalid label/)

    const dashDash = spawnSync('bash', [SCRIPT, 'dash-ok', '--', 'true'], {
      cwd: ROOT,
      env: { ...process.env, RUN_SILENT_LOG_DIR: tmp },
      encoding: 'utf8',
    })
    assert.equal(dashDash.status, 0)
    assert.match(dashDash.stdout, /^✓ dash-ok \(\d+s\)\n$/)

    const help = spawnSync('bash', [SCRIPT, '--help'], { cwd: ROOT, encoding: 'utf8' })
    assert.equal(help.status, 0)
    assert.match(help.stdout, /Usage:/)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('run-silent --timeout stops the whole process group', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'run-silent-timeout-'))
  const pidFile = path.join(tmp, 'grandchild.pid')
  let pid = 0
  try {
    const res = spawnSync(
      'bash',
      [SCRIPT, '--timeout', '1', 'timeout-group', 'sh', '-c', 'sleep 30 & echo $! > "$GRANDCHILD_PIDFILE"; wait'],
      {
        cwd: ROOT,
        env: { ...process.env, RUN_SILENT_LOG_DIR: tmp, GRANDCHILD_PIDFILE: pidFile },
        encoding: 'utf8',
      },
    )
    assert.equal(res.status, 124, `run-silent --timeout must exit 124: ${res.stderr}`)
    assert.match(res.stderr, /exceeded 1s and was stopped/)
    pid = Number(fs.readFileSync(pidFile, 'utf8').trim())
    assert.ok(Number.isInteger(pid) && pid > 0, 'the grandchild must have recorded its pid')
    let alive = true
    for (let attempt = 0; attempt < 30 && alive; attempt += 1) {
      try {
        process.kill(pid, 0)
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100)
      } catch {
        alive = false
      }
    }
    assert.equal(alive, false, `grandchild pid ${pid} is still alive after run-silent returned 124`)
  } finally {
    if (pid > 0) {
      try {
        process.kill(pid, 'SIGKILL')
      } catch {
        // Already gone: the timeout killed the whole group.
      }
    }
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('run-silent watchdog exits cleanly without orphaning sleep or converting exit 1 into 124', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'run-silent-watchdog-'))
  const listWatchdogSleeps = (): number[] => {
    const ps = spawnSync('ps', ['-ax', '-o', 'pid,command='], { encoding: 'utf8' })
    // Some sandboxes refuse the setuid `ps` binary (EPERM); `pgrep` still lists
    // the process table, so fall back to it rather than reading empty stdout.
    const listing = ps.error
      ? spawnSync('pgrep', ['-fl', 'sleep 47'], { encoding: 'utf8' }).stdout ?? ''
      : ps.stdout ?? ''
    return listing
      .split('\n')
      .map(line => line.trim())
      .filter(line => /\bsleep 47$/.test(line))
      .map(line => Number(line.split(/\s+/)[0]))
      .filter(pid => Number.isInteger(pid) && pid > 0)
  }
  const before = new Set(listWatchdogSleeps())
  let leaked: number[] = []
  try {
    const fast = spawnSync('bash', ['tools/dev/run-silent.sh', '--timeout', '47', 'fast-pass', 'true'], {
      cwd: ROOT,
      env: { ...process.env, RUN_SILENT_LOG_DIR: tmp },
      encoding: 'utf8',
    })
    assert.equal(fast.status, 0, fast.stderr)
    leaked = listWatchdogSleeps().filter(pid => !before.has(pid))
    assert.deepEqual(leaked, [], `watchdog sleep child must not be orphaned after fast exit: ${leaked.join(', ')}`)

    // Align exit-1 just past the next wall-clock second boundary so old `elapsed >= timeout_s`
    // misclassified a natural exit 1 as timeout 124 while the 1s watchdog has not fired yet.
    const race = spawnSync(
      'bash',
      [
        'tools/dev/run-silent.sh',
        '--timeout',
        '1',
        'exit-one',
        'node',
        '-e',
        'const wait = Math.min(850, 1020 - (Date.now() % 1000)); setTimeout(() => process.exit(1), wait)',
      ],
      {
        cwd: ROOT,
        env: { ...process.env, RUN_SILENT_LOG_DIR: tmp },
        encoding: 'utf8',
      },
    )
    assert.equal(race.status, 1, `expected legitimate exit 1 (not 124): ${race.stderr}`)
  } finally {
    for (const pid of leaked) {
      try {
        process.kill(pid, 'SIGKILL')
      } catch {
        // Already exited.
      }
    }
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})
