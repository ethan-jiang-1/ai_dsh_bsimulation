import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

test('trace gate rejects catalogued child with unreadable or missing log', async () => {
  const repo = '/Users/bowhead/ai_dsh_bsimulation'
  const lib = `${repo}/packages/bizsim-pack/src/lib`
  const { initRun } = await import(`${lib}/init.ts`)
  const { runGate } = await import(`${lib}/check.ts`)
  const { attachSession } = await import(`${lib}/trace.ts`)
  const { withHome, bsim } = await import(`${repo}/tests/helpers/bundle/env.ts`)
  const { BP } = await import(`${repo}/tests/helpers/paths.ts`)

  const leadId = 'session-lead-0001'
  const analystId = 'session-analyst-0001'
  const criticId = 'session-critic-0001'
  const TOOLS = ['ask_user_question', 'present', 'analyst', 'critic', 'panelist', 'validator'].map(name => ({ name }))

  type Extra = { id: string; kind: 'healthy' | 'empty-dir' | 'corrupt-zstd' | 'chmod000' | 'unknown-preset' }

  function leadEvents(catalogs: string[]): unknown[] {
    return [
      { type: 'session', id: leadId, agentPreset: 'lead', cwd: '' },
      ...catalogs.map(childId => ({ type: 'subagent/catalog', data: { version: 0, childId, childCreatedAt: 1, mode: 'one-shot' } })),
      { type: 'request/header', data: { header: { tools: TOOLS } } },
      { type: 'assistant/message', data: { message: { role: 'assistant', content: [{ type: 'text', text: 'OK' }] } } },
      { type: 'turn/end' },
    ]
  }

  function childEvents(id: string, preset: string): unknown[] {
    return [
      { type: 'session', id, agentPreset: preset, cwd: '', parentSession: leadId, origin: 'subagent', delegationDepth: 1 },
      { type: 'assistant/message', data: { message: { role: 'assistant', content: [{ type: 'text', text: `${preset} done` }] } } },
      { type: 'turn/end' },
    ]
  }

  function fillPaths(events: unknown[], workspace: string, runDir: string): string {
    const out = events.map((event) => {
      const rec = event as Record<string, unknown>
      if (rec.type === 'session') return { ...rec, cwd: workspace }
      return rec
    })
    // insert the working-directory binding right after the header event
    out.splice(1, 0, { type: 'working-directory/change', data: { cwd: runDir } })
    return `${out.map(event => JSON.stringify(event)).join('\n')}\n`
  }

  function sessionDir(home: string, id: string): string {
    return path.join(home, 'sessions', '--group--', id)
  }

  function seed(extras: Extra[]): { root: string; runDir: string; home: string } {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-r4-gates3-trace-'))
    const runDir = path.join(root, 'runs', 'case-trace')
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-r4-gates3-home-'))
    initRun({ runDir, bpPath: BP, runType: 'quick_review', question: 'Should we launch the pilot?', language: 'en' })
    // Link while no DSH_HOME is configured (same pattern as the existing trace tests).
    withHome(undefined, () => attachSession(runDir, leadId))
    const workspace = root
    const allChildIds = [analystId, criticId, ...extras.map(e => e.id)]
    const leadDir = sessionDir(home, leadId)
    fs.mkdirSync(leadDir, { recursive: true })
    fs.writeFileSync(path.join(leadDir, 'session.v4.jsonl'), fillPaths(leadEvents(allChildIds), workspace, runDir))
    for (const [id, preset] of [[analystId, 'analyst'], [criticId, 'critic']] as const) {
      const dir = sessionDir(home, id)
      fs.mkdirSync(dir, { recursive: true })
      fs.writeFileSync(path.join(dir, 'session.v4.jsonl'), fillPaths(childEvents(id, preset), workspace, runDir))
    }
    for (const extra of extras) {
      const dir = sessionDir(home, extra.id)
      fs.mkdirSync(dir, { recursive: true })
      if (extra.kind === 'empty-dir') continue
      if (extra.kind === 'corrupt-zstd') {
        fs.writeFileSync(path.join(dir, 'session.v4.jsonl.zstd'), Buffer.from('not a zstd frame\n'))
      } else if (extra.kind === 'chmod000') {
        const file = path.join(dir, 'session.v4.jsonl')
        fs.writeFileSync(file, fillPaths(childEvents(extra.id, 'analyst'), workspace, runDir))
        fs.chmodSync(file, 0o000)
      } else {
        const preset = extra.kind === 'unknown-preset' ? 'mystery' : 'analyst'
        fs.writeFileSync(path.join(dir, 'session.v4.jsonl'), fillPaths(childEvents(extra.id, preset), workspace, runDir))
      }
    }
    return { root, runDir, home }
  }

  function show(label: string, seeded: { root: string; runDir: string; home: string }): void {
    const res = withHome(seeded.home, () => runGate(seeded.runDir, 'trace'))
    console.log(JSON.stringify({ label, ok: res.ok, errors: res.errors, note: res.note, legacy: res.legacy }))
  }

  const base = seed([])
  show('baseline healthy analyst+critic', base)

  const unknown = seed([{ id: 'session-extra-0001', kind: 'unknown-preset' }])
  show('control: healthy child with unknown preset', unknown)

  const empty = seed([{ id: 'session-extra-0001', kind: 'empty-dir' }])
  show('catalogued child, session dir with NO log file', empty)

  const corrupt = seed([{ id: 'session-extra-0001', kind: 'corrupt-zstd' }])
  show('catalogued child, corrupt zstd log', corrupt)

  const chmod = seed([{ id: 'session-extra-0001', kind: 'chmod000' }])
  show('catalogued child, chmod 000 log', chmod)

  const extraDir = sessionDir(corrupt.home, 'session-extra-0001')
  console.log(JSON.stringify({ label: 'corrupt child on disk', dir: extraDir, files: fs.readdirSync(extraDir) }))
  const cli = bsim(['check', corrupt.runDir, '--gate', 'trace'], { DSH_HOME: corrupt.home })
  console.log(JSON.stringify({ label: 'CLI bsim check --gate trace over corrupt-child case', status: cli.status, stdout: cli.stdout, stderr: cli.stderr }))
  for (const [label, seeded] of [['empty', empty], ['corrupt', corrupt], ['chmod', chmod]] as const) {
    const check = withHome(seeded.home, () => runGate(seeded.runDir, 'trace'))
    assert.equal(check.ok, false, `${label} unreadable child must fail`)
    assert.match(check.errors.join('; '), /session-extra-0001.*unavailable/)
  }
})
