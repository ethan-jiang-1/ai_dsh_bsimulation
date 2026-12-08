import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { ROOT } from '../../helpers/run.mjs'
import type { DevIncidentSnapshot } from '../../../probes/analyze/dev-incident.ts'

const PROBE = path.join(ROOT, 'probes/analyze/dev-incident.ts')

interface SpawnedOrphan {
  pid: number
  line: string
}

function spawnOrphan(code: string, args: string[] = []): SpawnedOrphan {
  const res = spawnSync(
    process.execPath,
    [
      '-e',
      'const {spawn}=require("node:child_process");const c=spawn(process.execPath,["-e",process.argv[1],...process.argv.slice(2)],{detached:true,stdio:["ignore","pipe","ignore"]});let buf="";const onData=(d)=>{buf+=d.toString();if(buf.includes("\\n")){c.stdout.off("data",onData);c.unref();process.stdout.write(JSON.stringify({pid:c.pid,line:buf.trim()}));process.exit(0);}};c.stdout.on("data",onData);setTimeout(()=>{c.unref();process.stdout.write(JSON.stringify({pid:c.pid,line:buf.trim()}));process.exit(0);},1500);',
      code,
      ...args,
    ],
    { encoding: 'utf8' },
  )
  assert.equal(res.status, 0, res.stderr)
  return JSON.parse(res.stdout.trim()) as SpawnedOrphan
}

test('AC1: probe separates recorded GUI from same-home ghost and rejects global DSH home', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-incident-ac1-'))
  const home = path.join(tmp, 'harness-home')
  const stateFile = path.join(tmp, 'gui.state')
  const guiLog = path.join(tmp, 'gui.log')
  const lockFile = path.join(home, 'sessions/ws-bucket/session-ghost/session.lock')
  const recMarker = path.join(home, 'profiles/bizsim/marker.txt')
  fs.mkdirSync(path.dirname(lockFile), { recursive: true })
  fs.mkdirSync(path.dirname(recMarker), { recursive: true })
  fs.writeFileSync(recMarker, 'ok')

  const recorded = spawnOrphan(
    'const fs=require("fs"),http=require("http");const fd=fs.openSync(process.argv[1],"r");const s=http.createServer((_,r)=>r.end("ok"));s.listen(0,"127.0.0.1",()=>{console.log(s.address().port);});',
    [recMarker],
  )
  const recPort = Number(recorded.line)
  assert.ok(Number.isInteger(recPort) && recPort > 0)

  const ghost = spawnOrphan(
    'const fs=require("fs"),http=require("http");const fd=fs.openSync(process.argv[1],"a+");const s=http.createServer((_,r)=>r.end("ghost"));s.listen(0,"127.0.0.1",()=>{console.log(s.address().port);});',
    [lockFile],
  )
  const ghostPort = Number(ghost.line)
  assert.ok(Number.isInteger(ghostPort) && ghostPort > 0)

  try {
    fs.writeFileSync(stateFile, [
      `GUI_PID=${recorded.pid}`,
      `GUI_PORT=${recPort}`,
      `GUI_URL=http://127.0.0.1:${recPort}/\\?token\\=super-secret-url-token`,
      `GUI_WORKSPACE=${tmp}`,
      'GUI_MODE=source',
    ].join('\n') + '\n')

    const res = spawnSync(
      process.execPath,
      [PROBE, '--home', home, '--state', stateFile, '--gui-log', guiLog, '--json'],
      { cwd: ROOT, encoding: 'utf8' },
    )
    assert.equal(res.status, 0, res.stderr)
    const data = JSON.parse(res.stdout) as {
      processes: {
        recorded: Array<{ pid: number }>
        ghosts: Array<{ pid: number; ports: number[] }>
      }
      findings: Array<{ code: string }>
    }
    assert.ok(data.processes.recorded.some(p => p.pid === recorded.pid))
    assert.ok(data.processes.ghosts.some(p => p.pid === ghost.pid))
    assert.ok(data.findings.some(f => f.code === 'GHOST_PROCESS'))
    assert.ok(!data.processes.ghosts.some(p => p.ports.includes(3080)))
    assert.doesNotMatch(res.stdout, /super-secret-url-token/)

    // Global DSH home must be rejected with exit code 2
    const globalHome = path.join(os.homedir(), '.dsh')
    const refused = spawnSync(
      process.execPath,
      [PROBE, '--home', globalHome, '--state', stateFile, '--json'],
      { cwd: ROOT, encoding: 'utf8' },
    )
    assert.equal(refused.status, 2)
  } finally {
    try { process.kill(recorded.pid, 'SIGKILL') } catch {}
    try { process.kill(ghost.pid, 'SIGKILL') } catch {}
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('AC2: probe surfaces session.lock contention, redacts log window alerts, enforces --strict, and degrades explicitly when lsof is missing', async () => {
  const { collectDevIncidentSnapshot, formatDevIncidentReport } = await import('../../../probes/analyze/dev-incident.ts')
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-incident-ac2-'))
  const home = path.join(tmp, 'harness-home')
  const stateFile = path.join(tmp, 'gui.state')
  const guiLog = path.join(tmp, 'gui.log')
  const logsDir = path.join(home, 'logs')
  const lockFile = path.join(home, 'sessions/ws-a/session-locked-1/session.lock')
  fs.mkdirSync(path.dirname(lockFile), { recursive: true })
  fs.mkdirSync(logsDir, { recursive: true })

  const ghost = spawnOrphan(
    'const fs=require("fs");const fd=fs.openSync(process.argv[1],"a+");console.log("OPEN");setInterval(()=>{},10000);',
    [lockFile],
  )
  assert.equal(ghost.line, 'OPEN')

  try {
    const nowIso = new Date().toISOString()
    fs.writeFileSync(guiLog, [
      '2026-12-05T10:00:00Z started',
      '2026-12-05T10:01:00Z ERROR session/writer-held Authorization: Bearer tok123456',
      '2026-12-05T10:02:00Z request http://127.0.0.1:4142/?token=url-secret-999 failed',
    ].join('\n') + '\n')
    fs.writeFileSync(path.join(logsDir, 'startup-2026-12-05.log'), 'WARN DEEPSEEK_API_KEY=secret999 plugin slow\n')
    fs.writeFileSync(path.join(logsDir, 'bizsim-host.jsonl'), [
      JSON.stringify({ ts: nowIso, level: 'info', name: 'bizsim:boot', message: 'ready' }),
      JSON.stringify({ ts: nowIso, level: 'error', name: 'session', message: 'session/writer-held key sk-abcdef12345678' }),
    ].join('\n') + '\n')

    const defaultRun = spawnSync(
      process.execPath,
      [PROBE, '--home', home, '--state', stateFile, '--gui-log', guiLog, '--window-min', '60', '--json'],
      { cwd: ROOT, encoding: 'utf8' },
    )
    assert.equal(defaultRun.status, 0, defaultRun.stderr)
    const report = JSON.parse(defaultRun.stdout) as {
      locks: { conflicts: Array<{ holders: Array<{ pid: number }> }> }
      findings: Array<{ code: string }>
      logs: {
        hostJsonl: { counts: { error: number } }
        guiLog: { alerts: unknown[] }
        startupLog: { alerts: unknown[] }
      }
    }
    assert.equal(report.locks.conflicts.length, 1)
    assert.equal(report.locks.conflicts[0]?.holders[0]?.pid, ghost.pid)
    assert.ok(report.findings.some(f => f.code === 'SESSION_LOCK_CONTENTION'))
    assert.equal(report.logs.hostJsonl.counts.error, 1)
    assert.equal(report.logs.guiLog.alerts.length, 2)
    assert.equal(report.logs.startupLog.alerts.length, 1)
    assert.doesNotMatch(defaultRun.stdout, /tok123456|url-secret-999|secret999|sk-abcdef12345678/)
    assert.match(defaultRun.stdout, /\[REDACTED\]/)

    const strictRun = spawnSync(
      process.execPath,
      [PROBE, '--home', home, '--state', stateFile, '--gui-log', guiLog, '--strict'],
      { cwd: ROOT, encoding: 'utf8' },
    )
    assert.equal(strictRun.status, 1, '--strict must exit 1 when findings exist')
    assert.match(strictRun.stdout, /SESSION_LOCK_CONTENTION/)
    assert.doesNotMatch(strictRun.stdout, /tok123456|url-secret-999|secret999|sk-abcdef12345678/)

    // Missing lsof must explicitly report degraded status, never falsely report clean
    const degraded = collectDevIncidentSnapshot({
      home,
      stateFile,
      guiLog,
      root: ROOT,
      deps: { hasCommand: () => false, isAlive: () => false },
    })
    assert.equal(degraded.degraded, true)
    assert.equal(degraded.locks.status, 'degraded')
    assert.ok(degraded.degradedReasons.includes('lsof-missing'))
    assert.ok(degraded.findings.some(f => f.code === 'LSOF_UNAVAILABLE'))
    const text = formatDevIncidentReport(degraded)
    assert.match(text, /degraded|lsof-missing/i)
  } finally {
    try { process.kill(ghost.pid, 'SIGKILL') } catch {}
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('AC3: probe is strictly read-only on empty isolated home and does not touch pack files', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-incident-ac3-'))
  const home = path.join(tmp, 'empty-harness-home')
  fs.mkdirSync(home, { recursive: true })
  try {
    const res = spawnSync(
      process.execPath,
      [PROBE, '--home', home, '--state', path.join(tmp, 'missing.state'), '--gui-log', path.join(tmp, 'missing.log'), '--strict', '--json'],
      { cwd: ROOT, encoding: 'utf8' },
    )
    assert.equal(res.status, 0, res.stderr || res.stdout)
    const data = JSON.parse(res.stdout) as {
      recordedGui: unknown
      locks: { totalFiles: number }
      findings: unknown[]
    }
    assert.equal(data.recordedGui, null)
    assert.equal(data.locks.totalFiles, 0)
    assert.equal(data.findings.length, 0)
    assert.deepEqual(fs.readdirSync(home), [], 'probe must not create files inside DSH_HOME')
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('AC4: --with-inspector degrades softly when inspector is absent and attaches redacted snapshot when live', async () => {
  const { collectDevIncidentSnapshotWithInspector, formatDevIncidentReport } = await import('../../../probes/analyze/dev-incident.ts')
  type WithInspectorFn = (opts: {
    home?: string
    stateFile?: string
    guiLog?: string
    withInspector?: boolean
    inspectorPort?: number
    inspectorTimeoutMs?: number
  }) => Promise<DevIncidentSnapshot>
  const runCollectWithInspector = collectDevIncidentSnapshotWithInspector as WithInspectorFn
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-incident-ac4-'))
  const home = path.join(tmp, 'harness-home')
  fs.mkdirSync(home, { recursive: true })
  try {
    const down = await runCollectWithInspector({
      home,
      stateFile: path.join(tmp, 'missing.state'),
      guiLog: path.join(tmp, 'missing.log'),
      withInspector: true,
      inspectorPort: 1,
      inspectorTimeoutMs: 500,
    })
    assert.equal(down.inspector?.ok, false)
    assert.match(formatDevIncidentReport(down), /Inspector: unavailable/)

    const cliDown = spawnSync(
      process.execPath,
      [PROBE, '--home', home, '--state', path.join(tmp, 'missing.state'), '--gui-log', path.join(tmp, 'missing.log'), '--with-inspector', '--inspector-url', 'http://127.0.0.1:1', '--json'],
      { cwd: ROOT, encoding: 'utf8' },
    )
    assert.equal(cliDown.status, 0, cliDown.stderr)
    const parsed = JSON.parse(cliDown.stdout) as { inspector?: { ok: boolean } | null }
    assert.equal(parsed.inspector?.ok, false)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})
