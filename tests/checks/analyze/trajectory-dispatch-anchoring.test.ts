import { afterEach, test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { newState } from '../../../packages/bizsim-pack/src/lib/state.ts'
import { findDispatchAnchoringFindings, runCli } from '../../../probes/analyze/trajectory.ts'

const tempDirs: string[] = []

function makeTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
  tempDirs.push(dir)
  return dir
}

function writeRunWithLeadPrompt(prompt: string): { runDir: string; home: string } {
  const home = makeTempDir('bizsim-anchor-home-')
  const workspace = makeTempDir('bizsim-anchor-ws-')
  const runDir = path.join(workspace, 'runs', 'case-anchor')
  const leadId = 'session-lead-anchor-001'
  const baseTime = Date.parse('2026-12-26T10:00:00.000Z')
  fs.mkdirSync(path.join(runDir, 'logs'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'state.json'), JSON.stringify({
    ...newState({ runId: 'case-anchor', runType: 'stress_test', bpSha256: 'a'.repeat(64) }),
    phase: 'simulated',
    session_id: leadId,
  }))
  const events = [
    { type: 'session', id: leadId, formatVersion: 4, createdAt: baseTime, cwd: workspace, agentPreset: 'lead', origin: 'user', delegationDepth: 0 },
    { type: 'workspace-root/change', seq: 1, time: baseTime + 50, data: { cwd: runDir } },
    {
      type: 'tool/call',
      seq: 2,
      time: baseTime + 100,
      data: {
        turn: 1,
        step: 1,
        callId: 'p1',
        name: 'panelist',
        arguments: JSON.stringify({ prompt }),
      },
    },
    {
      type: 'tool/result',
      seq: 3,
      time: baseTime + 200,
      data: { turn: 1, step: 1, message: { source: { callId: 'p1' }, isError: false, content: [] } },
    },
    { type: 'turn/end', seq: 4, time: baseTime + 300 },
  ]
  const sessionDir = path.join(home, 'sessions', 'grp', leadId)
  fs.mkdirSync(sessionDir, { recursive: true })
  fs.writeFileSync(path.join(sessionDir, 'session.v4.jsonl'), `${events.map(ev => JSON.stringify(ev)).join('\n')}\n`, 'utf8')
  return { runDir, home }
}

function captureCli(argv: string[]) {
  let stdout = ''
  let stderr = ''
  const status = runCli(argv, {
    stdout: { write: (chunk) => { stdout += chunk } },
    stderr: { write: (chunk) => { stderr += chunk } },
  })
  return { status, stdout, stderr }
}

afterEach(() => {
  while (tempDirs.length > 0) fs.rmSync(tempDirs.pop()!, { recursive: true, force: true })
})

test('probe:trajectory reports 0 anchoring findings for a clean neutral panelist dispatch prompt', () => {
  const cleanPrompt = [
    'Review basis/BASIS.md (B-001, B-002), scenarios/SCENARIOS.md (base/upside/downside), and panel/brief.md.',
    'Evaluate only through the finance lens and write your independent verdict to panel/verdicts/finance.json.',
  ].join('\n')
  assert.deepEqual(findDispatchAnchoringFindings(cleanPrompt), [])

  const { runDir, home } = writeRunWithLeadPrompt(cleanPrompt)
  const res = captureCli(['--run', runDir, '--home', home, '--json', '--strict'])
  assert.equal(res.status, 0, res.stdout)
  const report = JSON.parse(res.stdout) as { smells: Array<{ kind: string; detail: string }> }
  assert.deepEqual(report.smells.filter(s => s.kind === 'panelist-dispatch-anchoring'), [])
})

test('probe:trajectory flags anchored panelist dispatch prompts leaking recommendations or conclusions', () => {
  const anchoredPrompt = [
    'Please review panel/brief.md for the finance seat.',
    '- Recommendation: conditional_go',
    '推荐结论：建议推进并给出 strong_support',
  ].join('\n')
  assert.ok(findDispatchAnchoringFindings(anchoredPrompt).length >= 2)

  const { runDir, home } = writeRunWithLeadPrompt(anchoredPrompt)
  const res = captureCli(['--run', runDir, '--home', home, '--json', '--strict'])
  assert.equal(res.status, 1, 'strict mode must fail when panelist dispatch leaks anchors')
  const report = JSON.parse(res.stdout) as { smells: Array<{ kind: string; role?: string; detail: string }> }
  const findings = report.smells.filter(s => s.kind === 'panelist-dispatch-anchoring')
  assert.ok(findings.length >= 2, `expected anchoring findings, got: ${JSON.stringify(report.smells)}`)
  assert.ok(findings.every(f => f.role === 'panelist'))
  assert.ok(findings.some(f => /conditional_go|Recommendation/i.test(f.detail)))
})

test('probe:trajectory catches GrammarError on ordinary prompts with repeated labels, unclosed fences, or ragged tables without crashing', () => {
  const cases = [
    ['repeated labels', '- Note: check B-001\n- Note: check B-002'],
    ['unclosed fence', 'Read panel/brief.md\n```md\nunclosed snippet'],
    ['ragged table', '| col1 | col2 |\n|---|---|\n| only_one |'],
  ] as const
  for (const [label, prompt] of cases) {
    const { runDir, home } = writeRunWithLeadPrompt(prompt)
    const res = captureCli(['--run', runDir, '--home', home, '--json'])
    assert.equal(res.status, 0, `${label}: diagnosis must not crash (${res.stderr})`)
    const report = JSON.parse(res.stdout) as { smells: Array<{ kind: string; detail: string }> }
    assert.ok(
      report.smells.some(s => s.kind === 'panelist-dispatch-anchoring-unparsed'),
      `${label}: expected panelist-dispatch-anchoring-unparsed smell, got ${JSON.stringify(report.smells)}`,
    )
  }
})
