import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { cleanRuntime, inspectRuntime } from '../../../tools/dev/runtime-clean.ts'
import { tempRoot, write } from '../../helpers/paths.ts'

interface CleanRuntimeResult {
  apply: boolean
  removed: string[]
  skipped: Array<{ path: string }>
}

interface CleanRuntimeOptions {
  apply?: boolean
  keepLogs?: number
  ttlDays?: number
  stripExploreHomes?: boolean
  e2eSandbox?: boolean
  orphans?: boolean
  allTmp?: boolean
  force?: boolean
  now?: number
}

const runCleanRuntime = cleanRuntime as (root: string, opts?: CleanRuntimeOptions) => CleanRuntimeResult

function seedSlotRegistry(root: string): void {
  write(root, 'docs/engineering/repo-hygiene.md', [
    '# Repo hygiene',
    '',
    '## Runtime slot registry',
    '',
    '| Slot | Class | Owner | Retention |',
    '|---|---|---|---|',
    '| `harness-home/` | `persistent` | `tools/dev` | keep |',
    '| `default-bsim-workspace/` | `workspace` | `tools/dev` | keep |',
    '| `workspaces/` | `workspace` | `tools/dev` | keep |',
    '| `gui.state` | `session` | `tools/dev` | keep |',
    '| `gui.log` | `rolling` | `tools/dev` | keep |',
    '| `cache/` | `disposable` | `probes/e2e` | wipe |',
    '| `e2e/` | `evidence` | `probes/e2e` | manual |',
    '| `logs/` | `rolling` | `tools/dev` | ttl |',
    '| `tmp/` | `disposable` | `tools/backlog` | ttl |',
    '| `explore/` | `task` | `openspec` | task |',
    '',
  ].join('\n'))
}

test('inspectRuntime classifies registered slots, orphans, citations, and locked dirs without crashing', () => {
  const root = tempRoot()
  seedSlotRegistry(root)
  write(root, 'runtime/harness-home/.credentials.yaml', 'secret: 1\n')
  write(root, 'runtime/cache/chrome/shot-1/cache.bin', '123456')
  write(root, 'runtime/wild-orphan/file.txt', 'orphan')
  write(root, 'runtime/cited-orphan/note.txt', 'cited')
  write(root, '_backlog/issues/2026-12-03-sample.md', 'Evidence: `runtime/cited-orphan/note.txt`\n')

  const status = inspectRuntime(root)
  assert.equal(status.orphanCount, 2)
  const byName = new Map(status.entries.map(entry => [entry.name, entry]))
  const harnessHome = byName.get('harness-home')
  const cacheEntry = byName.get('cache')
  const wildOrphan = byName.get('wild-orphan')
  const citedOrphan = byName.get('cited-orphan')
  assert.ok(harnessHome && cacheEntry && wildOrphan && citedOrphan)
  assert.equal(harnessHome.protected, true)
  assert.equal(cacheEntry.registered, true)
  assert.equal(wildOrphan.registered, false)
  assert.deepEqual(citedOrphan.citedBy, ['_backlog/issues/2026-12-03-sample.md'])
})

test('cleanRuntime is dry-run by default and safely prunes cache, legacy chrome, stale tmp, old logs, and chmod-locked explore homes on --apply', () => {
  const root = tempRoot()
  seedSlotRegistry(root)
  const now = Date.now()
  const tenDaysAgo = new Date(now - 10 * 86400000)

  write(root, 'runtime/harness-home/sessions/keep.jsonl', 'keep')
  write(root, 'runtime/default-bsim-workspace/runs/case-1/state.json', '{}')
  write(root, 'runtime/workspaces/e2e-operator/project/runs/r.json', '{}')
  write(root, 'runtime/gui.state', `GUI_PID=${process.pid}\n`)
  write(root, 'runtime/gui.log', 'live gui log\n')
  write(root, 'runtime/cache/chrome/shot-1/data.bin', 'abcdef')
  write(root, 'runtime/e2e/chrome-shot-old/Cache.bin', 'legacy-chrome')
  write(root, 'runtime/e2e/report.json', '{"ok":true}\n')
  write(root, 'runtime/tmp/fresh.txt', 'keep-fresh')
  const staleTmp = write(root, 'runtime/tmp/old-dir/scratch.txt', 'old')
  fs.utimesSync(staleTmp, tenDaysAgo, tenDaysAgo)
  fs.utimesSync(path.dirname(staleTmp), tenDaysAgo, tenDaysAgo)

  const logs: string[] = []
  for (let i = 0; i < 5; i += 1) {
    const file = write(root, `runtime/logs/run-${i}.log`, `log-${i}\n`)
    const ts = new Date(now - (i < 2 ? 1 : 10 + i) * 86400000)
    fs.utimesSync(file, ts, ts)
    logs.push(file)
  }

  write(root, 'runtime/explore/c3-2026-12-02/SESSION.md', '# session\n')
  const lockedDir = path.join(root, 'runtime/explore/c3-2026-12-02', 'home', 'bad', 'sessions', '--locked--')
  fs.mkdirSync(lockedDir, { recursive: true })
  fs.writeFileSync(path.join(lockedDir, 'x.txt'), 'locked')
  if (process.platform !== 'win32') fs.chmodSync(lockedDir, 0o000)

  write(root, 'runtime/uncited-orphan/junk.txt', 'drop')
  write(root, 'runtime/cited-orphan/keep.txt', 'keep')
  write(root, 'docs/ref.md', 'See `runtime/cited-orphan/keep.txt`.\n')

  try {
    const dry = runCleanRuntime(root, { apply: false, keepLogs: 2, ttlDays: 7, stripExploreHomes: true, orphans: true, now })
    assert.equal(dry.apply, false)
    assert.equal(dry.removed.length, 0)
    assert.equal(fs.existsSync(path.join(root, 'runtime/cache/chrome/shot-1/data.bin')), true)
    assert.equal(dry.skipped.some(item => item.path === 'runtime/cited-orphan'), true)

    const applied = runCleanRuntime(root, { apply: true, keepLogs: 2, ttlDays: 7, stripExploreHomes: true, orphans: true, now })
    assert.equal(applied.apply, true)
    assert.equal(fs.existsSync(path.join(root, 'runtime/cache/chrome')), false)
    assert.equal(fs.existsSync(path.join(root, 'runtime/e2e/chrome-shot-old')), false)
    assert.equal(fs.existsSync(path.join(root, 'runtime/e2e/report.json')), true)
    assert.equal(fs.existsSync(path.join(root, 'runtime/tmp/fresh.txt')), true)
    assert.equal(fs.existsSync(path.join(root, 'runtime/tmp/old-dir')), false)
    const [log0, log1, , , log4] = logs
    assert.ok(log0 && log1 && log4)
    assert.equal(fs.existsSync(log0), true)
    assert.equal(fs.existsSync(log1), true)
    assert.equal(fs.existsSync(log4), false)
    assert.equal(fs.existsSync(path.join(root, 'runtime/explore/c3-2026-12-02/SESSION.md')), true)
    assert.equal(fs.existsSync(path.join(root, 'runtime/explore/c3-2026-12-02/home')), false)
    assert.equal(fs.existsSync(path.join(root, 'runtime/uncited-orphan')), false)
    assert.equal(fs.existsSync(path.join(root, 'runtime/cited-orphan/keep.txt')), true)

    // Hard-protected slots survive even --all-tmp --orphans --force
    const forced = runCleanRuntime(root, { apply: true, allTmp: true, orphans: true, force: true, now })
    assert.equal(fs.existsSync(path.join(root, 'runtime/harness-home/sessions/keep.jsonl')), true)
    assert.equal(fs.existsSync(path.join(root, 'runtime/default-bsim-workspace/runs/case-1/state.json')), true)
    assert.equal(fs.existsSync(path.join(root, 'runtime/workspaces/e2e-operator/project/runs/r.json')), true)
    assert.equal(fs.existsSync(path.join(root, 'runtime/gui.log')), true)
    assert.equal(forced.removed.includes('runtime/cited-orphan'), true)
    assert.equal(fs.existsSync(path.join(root, 'runtime/cited-orphan')), false)
  } finally {
    if (process.platform !== 'win32' && fs.existsSync(lockedDir)) {
      try { fs.chmodSync(lockedDir, 0o700) } catch { /* ignore */ }
    }
  }
})

test('cleanRuntime skips nested Chrome profiles under runtime/cache/chrome/<profile> with a live SingletonLock PID and fails closed on --orphans without registry', () => {
  if (process.platform === 'win32') return
  const root = tempRoot()
  seedSlotRegistry(root)
  const activeProfile = path.join(root, 'runtime/cache/chrome/active-shot')
  const staleProfile = path.join(root, 'runtime/cache/chrome/stale-shot')
  fs.mkdirSync(activeProfile, { recursive: true })
  fs.mkdirSync(staleProfile, { recursive: true })
  write(root, 'runtime/cache/chrome/active-shot/cache.bin', 'live')
  write(root, 'runtime/cache/chrome/stale-shot/cache.bin', 'stale')
  fs.symlinkSync(`localhost-${process.pid}`, path.join(activeProfile, 'SingletonLock'))

  const status = inspectRuntime(root)
  const cacheStatus = status.entries.find(e => e.name === 'cache')
  assert.ok(cacheStatus)
  assert.equal(cacheStatus.registered, true)
  assert.equal(cacheStatus.inUsePid, process.pid)

  const res = runCleanRuntime(root, { apply: true })
  assert.equal(res.skipped.some(item => item.path === 'runtime/cache/chrome/active-shot'), true)
  assert.equal(fs.existsSync(path.join(activeProfile, 'cache.bin')), true)
  assert.equal(fs.existsSync(staleProfile), false)

  fs.rmSync(path.join(root, 'docs/engineering/repo-hygiene.md'))
  assert.throws(() => runCleanRuntime(root, { orphans: true, apply: true }), /refusing orphan cleanup/)
})

test('cleanRuntime removes the marker-owned E2E sandbox only on explicit request and keeps the rest of workspaces', () => {
  const root = tempRoot()
  seedSlotRegistry(root)
  const sandbox = path.join(root, 'runtime/workspaces/e2e-sandbox')
  const marker = path.join(sandbox, '.bsim-e2e.json')
  write(root, 'runtime/workspaces/e2e-sandbox/.bsim-e2e.json', JSON.stringify({ schema: 1, kind: 'bizsim-e2e-sandbox' }))
  write(root, 'runtime/workspaces/e2e-sandbox/e2e/runs/case-e2e-one/state.json', '{}')
  write(root, 'runtime/workspaces/e2e-sandbox/home/user-data.txt', 'test-owned')
  write(root, 'runtime/workspaces/user-project/runs/case-real/state.json', '{}')

  const dry = runCleanRuntime(root, { e2eSandbox: true, apply: false })
  assert.equal(fs.existsSync(sandbox), true)
  assert.equal(dry.removed.length, 0)

  const applied = runCleanRuntime(root, { e2eSandbox: true, apply: true })
  assert.equal(fs.existsSync(sandbox), false)
  assert.equal(fs.existsSync(path.join(root, 'runtime/workspaces/user-project/runs/case-real/state.json')), true)
  assert.equal(applied.removed.includes('runtime/workspaces/e2e-sandbox'), true)

  write(root, 'runtime/workspaces/e2e-sandbox/.bsim-e2e.json', JSON.stringify({ schema: 1, kind: 'not-ours' }))
  write(root, 'runtime/workspaces/e2e-sandbox/e2e/runs/case-e2e-two/state.json', '{}')
  const foreign = runCleanRuntime(root, { e2eSandbox: true, apply: true })
  assert.equal(fs.existsSync(sandbox), true)
  assert.equal(foreign.removed.includes('runtime/workspaces/e2e-sandbox'), false)
  assert.equal(foreign.skipped.some(item => item.path === 'runtime/workspaces/e2e-sandbox'), true)

  fs.rmSync(marker, { force: true })
  const unmarked = runCleanRuntime(root, { e2eSandbox: true, apply: true })
  assert.equal(fs.existsSync(sandbox), true)
  assert.equal(unmarked.skipped.some(item => item.path === 'runtime/workspaces/e2e-sandbox'), true)

  write(root, 'runtime/workspaces/e2e-sandbox/.bsim-e2e.json', JSON.stringify({ schema: 1, kind: 'bizsim-e2e-sandbox' }))
  write(root, 'runtime/workspaces/e2e-sandbox/gui.state', `GUI_PID=${process.pid}\n`)
  const live = runCleanRuntime(root, { e2eSandbox: true, apply: true })
  assert.equal(fs.existsSync(sandbox), true)
  assert.equal(live.skipped.some(item => item.path === 'runtime/workspaces/e2e-sandbox'), true)
})

test('rejects empty or non-integer --ttl-days and --keep-logs flags', async () => {
  const { spawnSync } = await import('node:child_process')
  const { ROOT } = await import('../../helpers/paths.ts')
  for (const args of [['--ttl-days', ''], ['--keep-logs', ''], ['--ttl-days', '1.5'], ['--keep-logs', '-1']]) {
    const res = spawnSync(process.execPath, [path.join(ROOT, 'tools/dev/runtime-clean.ts'), ...args], {
      cwd: ROOT,
      encoding: 'utf8',
    })
    assert.notEqual(res.status, 0, `expected refusal for ${JSON.stringify(args)}`)
    assert.match(res.stderr + res.stdout, /invalid number/)
  }
})
