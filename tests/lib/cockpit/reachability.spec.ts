import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import * as React from 'react'
import { createRoot } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'

import {
  RECOMMENDATIONS,
  validateBrief,
} from '../../../packages/bizsim-pack/src/lib/brief-core.ts'
import { briefStatus } from '../../../packages/bizsim-pack/src/lib/brief-readiness.ts'
import {
  EVIDENCE_VALUES,
  OUTPUT_VALUES,
  PACE_VALUES,
  POSTURE_MAP,
  postureFromSettings,
  readRunSettingsResult,
  validateRunSettingsInput,
} from '../../../packages/bizsim-pack/src/lib/run-settings.ts'
import { buildProcessDetail } from '../../../packages/bizsim-pack/src/cockpit/process.ts'
import { buildProjection } from '../../../packages/bizsim-pack/src/cockpit/projection.ts'
import { readCases } from '../../../packages/bizsim-pack/src/cockpit/cases.ts'
import { EN } from '../../../packages/bizsim-pack/src/client/contract/dictionaries-en.ts'
import { ZH } from '../../../packages/bizsim-pack/src/client/contract/dictionaries-zh.ts'
import { Brief } from '../../../packages/bizsim-pack/src/client/decision/brief.tsx'
import { ProcessTab } from '../../../packages/bizsim-pack/src/client/process/process.tsx'
import { CaseCard } from '../../../packages/bizsim-pack/src/client/cases/case-card.tsx'
import { Cases } from '../../../packages/bizsim-pack/src/client/cases/cases.tsx'
import { SettingsTab } from '../../../packages/bizsim-pack/src/client/settings/settings.tsx'
import { loadClientBundle } from '../../helpers/client-bundle.ts'
import { BP } from '../../helpers/run.ts'
import { at, tempDir, writeFile } from '../../helpers/paths.ts'
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.ts'
import { deriveCompass, phaseSkill } from '../../../packages/bizsim-pack/src/lib/navigation.ts'
import { checkStructure } from '../../../packages/bizsim-pack/src/lib/gates/structure.ts'
import { writeExhaustedCandidate } from './fixtures.ts'
import type { RunState } from '../../../packages/bizsim-pack/src/lib/state.ts'

const VALID_BRIEF = at('tests/fixtures/brief/valid.json')
const EN_T = (key: string) => EN[key] ?? key

function stripHtml(html: string): string {
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
}

function renderHtml(node: React.ReactElement): string {
  return stripHtml(renderToStaticMarkup(node))
}

async function mountReal(node: React.ReactElement) {
  const prevAct: unknown = Reflect.get(globalThis, 'IS_REACT_ACT_ENVIRONMENT')
  Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true)
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  await React.act(async () => { root.render(node) })
  return {
    container,
    text: () => container.textContent ?? '',
    unmount: async () => {
      await React.act(async () => { root.unmount() })
      container.remove()
      Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', prevAct)
    },
  }
}

function seedCase({ schema = 11, status = 'draft_by_agent', phase = 'simulated' }: { schema?: number; status?: RunState['status']; phase?: RunState['phase'] } = {}) {
  const dir = tempDir('bsim-reach-')
  const runDir = path.join(dir, 'project', 'runs', 'case-reach')
  initRun({ runDir, bpPath: BP, runType: 'quick_review' })
  const statePath = path.join(runDir, 'state.json')
  const state = JSON.parse(fs.readFileSync(statePath, 'utf8')) as RunState
  state.run_schema_version = schema
  state.status = status
  state.phase = phase
  fs.writeFileSync(statePath, `${JSON.stringify(state, null, 2)}\n`, 'utf8')
  return { root: dir, workspace: path.join(dir, 'project'), runDir, state }
}

test('Brief validator and renderer align across recommendations, empty recommended, closed_unpublished, and degraded states', () => {
  const { exported } = loadClientBundle()
  const baseBrief = JSON.parse(fs.readFileSync(VALID_BRIEF, 'utf8')) as { call: { recommendation?: unknown }; ask: { recommended?: unknown } }

  for (const recommendation of RECOMMENDATIONS) {
    const brief = structuredClone(baseBrief)
    brief.call.recommendation = recommendation
    const validated = validateBrief(brief, { runType: 'quick_review' })
    assert.deepEqual(validated.errors, [], `recommendation=${recommendation} passes validateBrief`)

    const { runDir } = seedCase({ status: 'closed_unpublished', phase: 'closed' })
    writeFile(path.join(runDir, 'assessment/DECISION.json'), JSON.stringify(brief, null, 2))
    const projection = buildProjection(runDir)
    assert.equal(projection.readiness.state, 'ready_with_gaps')
    const rendered = renderHtml(exported.briefDocument({ t: EN_T, p: projection, cwd: runDir, sessionId: null }))
    assert.ok(rendered.includes(EN[`recommendation.${recommendation}`] ?? ''), `renders ${recommendation}`)
  }

  for (const emptyRec of ['', null, undefined]) {
    const brief = structuredClone(baseBrief)
    if (emptyRec === undefined) delete brief.ask.recommended
    else brief.ask.recommended = emptyRec
    assert.deepEqual(validateBrief(brief, { runType: 'quick_review' }).errors, [], `ask.recommended=${String(emptyRec)} validates`)

    const { runDir } = seedCase({ status: 'accepted_working_view', phase: 'closed' })
    writeFile(path.join(runDir, 'assessment/DECISION.json'), JSON.stringify(brief, null, 2))
    const status = briefStatus(runDir)
    assert.equal(status.readiness.completeness, 'complete')
    const projection = buildProjection(runDir)
    const rendered = renderHtml(exported.briefDocument({ t: EN_T, p: projection, cwd: runDir, sessionId: null }))
    assert.ok(!rendered.includes((EN['brief.unreadable'] ?? '')), 'empty ask.recommended renders cleanly')
  }

  // Blocked HITL branch reaches briefDocument next-step banner
  const { runDir: blockedDir } = seedCase({ status: 'blocked', phase: 'reviewed' })
  writeFile(path.join(blockedDir, 'assessment/DECISION.json'), JSON.stringify(baseBrief, null, 2))
  writeExhaustedCandidate(blockedDir)
  const existingDecs = fs.readFileSync(path.join(blockedDir, 'decisions/DECISIONS.md'), 'utf8')
  fs.writeFileSync(
    path.join(blockedDir, 'decisions/DECISIONS.md'),
    existingDecs.replace(
      '| DEC-001 | candidate_selection | reviewed | select | C1 | user | confirmed | |',
      '| DEC-001 | review_route | reviewed | candidates | none | user | confirmed | |\n| DEC-002 | candidate_selection | reviewed | select | C1 | user | confirmed | |',
    ),
    'utf8',
  )
  const blockedProj = buildProjection(blockedDir)
  assert.equal(blockedProj.ask.hitl?.type, 'blocked')
  const blockedText = renderHtml(
    exported.briefDocument({ t: EN_T, p: blockedProj, cwd: blockedDir, sessionId: null }),
  )
  assert.ok(blockedText.includes((EN['hitl.blocked'] ?? '')), 'blocked state renders hitl.blocked')

  // Reverse reachability: corrupt/null DECISION.json -> unreadable:brief -> briefNotReady unreadable branch
  const { runDir: badDir } = seedCase()
  writeFile(path.join(badDir, 'assessment/DECISION.json'), 'null\n')
  const badProjection = buildProjection(badDir)
  assert.equal(badProjection.readiness.state, 'not_ready')
  assert.equal(badProjection.readiness.completeness, 'unreadable:brief')
  const badText = renderHtml(exported.briefNotReady({ t: EN_T, p: badProjection, cwd: badDir, sessionId: null }))
  assert.ok(badText.includes((EN['brief.unreadable'] ?? '')))
  assert.ok(badText.includes((EN['brief.unreadableHint'] ?? '')))

  // No-workspace branch in Brief surface
  const noWsText = renderHtml(React.createElement(Brief, { t: EN_T }))
  assert.ok(noWsText.includes((EN['brief.noWorkspace'] ?? '')))
})

test('Process projection scopes, blocked exceptions, and truncation reach ProcessTab and processDocument branches', () => {
  const { exported } = loadClientBundle()

  const scopeCases = [
    {
      name: 'simulated',
      decisions: '| DEC-001 | frame_run | intake | confirm | none | operator | confirmed | sim |\n',
      status: 'accepted_working_view',
      expectLabel: (EN['process.scopeSimulated'] ?? ''),
    },
    {
      name: 'human',
      decisions: '| DEC-001 | frame_run | intake | confirm | none | user | confirmed | human |\n',
      status: 'accepted_working_view',
      expectLabel: (EN['process.scopeHuman'] ?? ''),
    },
    {
      name: 'mixed',
      decisions: [
        '| DEC-001 | frame_run | intake | confirm | none | operator | confirmed | sim |',
        '| DEC-002 | basis_authorize | basis | approve | none | user | confirmed | human |',
      ].join('\n'),
      status: 'blocked',
      expectLabel: (EN['process.scopeMixed'] ?? '').replace('{o}', '1').replace('{u}', '1'),
    },
    {
      name: 'unknown',
      decisions: '',
      status: 'draft_by_agent',
      expectLabel: (EN['process.scopeUnknown'] ?? ''),
    },
  ] as const

  for (const scenario of scopeCases) {
    const phase = scenario.status === 'accepted_working_view' ? 'closed' : 'reviewed'
    const { runDir, state } = seedCase({ status: scenario.status, phase })
    const checkRows = ['| timestamp | gate | result | detail |', '|---|---|---|---|']
    for (let i = 0; i < 205; i += 1) {
      const hh = String(Math.floor(i / 60)).padStart(2, '0')
      const mm = String(i % 60).padStart(2, '0')
      checkRows.push(`| 2026-11-23T${hh}:${mm}:00.000Z | check:frame | PASS | row ${i} |`)
    }
    writeFile(path.join(runDir, 'logs/checks.md'), `${checkRows.join('\n')}\n`)
    writeFile(
      path.join(runDir, 'decisions/DECISIONS.md'),
      `| decision_id | type | node | option | candidate_id | owner | status | note |\n|---|---|---|---|---|---|---|---|\n${scenario.decisions}`,
    )
    const projection = buildProjection(runDir)
    const detail = buildProcessDetail(runDir, state)
    assert.equal(detail.scope.kind, scenario.name)
    assert.equal(detail.truncated, true, `${scenario.name} triggers truncated check indicator`)
    if (scenario.status === 'blocked') {
      assert.ok(detail.phases.some(p => p.exception?.key === 'blocked'))
    }
    const rendered = renderHtml(exported.processDocument({ t: EN_T, p: projection, d: detail, cwd: runDir }))
    assert.ok(rendered.includes(scenario.expectLabel), `expected ${scenario.expectLabel} in rendered output`)
    assert.ok(rendered.includes((EN['process.truncated'] ?? '')))
    if (scenario.status === 'blocked') {
      assert.ok(rendered.includes((EN['process.exceptionTitle'] ?? '')))
    }
  }

  const noWs = renderHtml(React.createElement(ProcessTab, { t: EN_T }))
  assert.ok(noWs.includes((EN['brief.noWorkspace'] ?? '')))
})

test('Cases reader and CaseCard render corrupt/unreadable rows as disabled unreadable and expose empty/error states', async () => {
  loadClientBundle()
  const dir = tempDir('bsim-cases-reach-')
  const ws = path.join(dir, 'workspace')
  const goodRun = path.join(ws, 'runs', 'case-good')
  const badRun = path.join(ws, 'runs', 'case-corrupt')
  initRun({ runDir: goodRun, bpPath: BP, runType: 'quick_review' })
  initRun({ runDir: badRun, bpPath: BP, runType: 'quick_review' })
  fs.writeFileSync(path.join(badRun, 'state.json'), '{broken json', 'utf8')

  const [wsView] = readCases([ws])
  assert.equal(wsView!.isWorkspace, true)
  const goodRow = wsView!.runs.find(r => r.slug === 'case-good')
  const badRow = wsView!.runs.find(r => r.slug === 'case-corrupt')
  assert.ok(goodRow && goodRow.error === null)
  assert.ok(badRow && typeof badRow.error === 'string' && badRow.error.length > 0)

  const goodView = await mountReal(React.createElement(CaseCard, { t: EN_T, row: goodRow as never, workspace: { title: 'ws' }, busy: false } as never))
  try {
    const goodButtons = goodView.container.querySelectorAll('button')
    assert.equal(goodButtons.length, 1)
    assert.equal(goodButtons[0]!.disabled, false)
  } finally {
    await goodView.unmount()
  }

  const badView = await mountReal(React.createElement(CaseCard, { t: EN_T, row: badRow as never, workspace: { title: 'ws' }, busy: false } as never))
  try {
    const badText = badView.text()
    assert.ok(badText.includes((EN['cases.unreadable'] ?? '')))
    assert.ok(badText.includes((EN['cases.unreadableHint'] ?? '')))
    const badButtons = badView.container.querySelectorAll('button')
    assert.equal(badButtons.length, 1)
    assert.equal(badButtons[0]!.disabled, true, 'corrupt case Open button must stay disabled')
  } finally {
    await badView.unmount()
  }

  const [legacyRunView] = readCases([goodRun])
  assert.equal(legacyRunView!.legacyRun, true)
  assert.equal(legacyRunView!.isWorkspace, false)

  const noServiceText = renderHtml(React.createElement(Cases, { t: EN_T, workspaces: null as never }))
  assert.ok(noServiceText.includes((EN['cases.noService'] ?? '')))
})

test('RunSettings enums align with POSTURE_MAP and unreadable settings reach SettingsTab and settingsEntryLabel error branches', () => {
  const { exported } = loadClientBundle()

  for (const pace of PACE_VALUES) {
    for (const evidence of EVIDENCE_VALUES) {
      for (const output of OUTPUT_VALUES) {
        const payload = {
          pace,
          pace_text: pace === 'custom' ? 'tight deadline' : '',
          evidence,
          evidence_text: evidence === 'custom' ? 'internal ERP log' : '',
          output,
          output_text: output === 'custom' ? 'board appendix' : '',
        }
        assert.equal(validateRunSettingsInput(payload), true)
        const posture = postureFromSettings(payload)
        assert.equal(posture.run_type, POSTURE_MAP.pace[pace])
        assert.equal(posture.evidence, POSTURE_MAP.evidence[evidence])
        assert.equal(posture.output, POSTURE_MAP.output[output])
      }
    }
  }

  const dir = tempDir('bsim-settings-reach-')
  const ws = path.join(dir, 'ws')
  fs.mkdirSync(path.join(ws, 'runs'), { recursive: true })
  fs.writeFileSync(path.join(ws, 'runs', '_run-settings.json'), '{bad json', 'utf8')
  const badSettings = readRunSettingsResult(ws)
  assert.equal(badSettings.ok, false)
  assert.equal(badSettings.code, 'settings-unreadable')

  const unreadLabel = exported.settingsEntryLabel(EN_T, {
    error: badSettings.error,
    settings: null,
  } as never)
  assert.equal(unreadLabel, (EN['settings.entryUnread'] ?? '').replace('{entry}', EN['settings.entry'] ?? ''))

  const localeLostLabel = exported.settingsEntryLabel(EN_T, {
    settings: { pace: 'fast' },
    localeError: 'write failed',
  } as never)
  assert.equal(localeLostLabel, (EN['settings.entryLocaleLost'] ?? '').replace('{entry}', EN['settings.entry'] ?? ''))

  assert.ok(renderHtml(React.createElement(SettingsTab, { t: EN_T })).includes((EN['settings.noWorkspace'] ?? '')))
})

test('readRunSettingsResult rejects null, array, and symlinked _run-settings.json as settings-unreadable', () => {
  const dir = tempDir('bsim-settings-bug234-')
  const ws = path.join(dir, 'ws')
  const runsDir = path.join(ws, 'runs')
  fs.mkdirSync(runsDir, { recursive: true })
  const settingsFile = path.join(runsDir, '_run-settings.json')

  for (const payload of ['null\n', '[]\n', '"fast"\n']) {
    fs.writeFileSync(settingsFile, payload, 'utf8')
    const res = readRunSettingsResult(ws)
    assert.equal(res.ok, false, `expected ${payload.trim()} to fail`)
    assert.equal(res.code, 'settings-unreadable')
  }

  const outside = path.join(dir, 'outside-settings.json')
  fs.writeFileSync(outside, JSON.stringify({ v: 1, pace: 'slow', evidence: 'auto', output: 'auto', locale: 'en' }), 'utf8')
  fs.rmSync(settingsFile, { force: true })
  fs.symlinkSync(outside, settingsFile)
  const symRes = readRunSettingsResult(ws)
  assert.equal(symRes.ok, false, 'symlinked _run-settings.json must be rejected')
  assert.equal(symRes.code, 'settings-unreadable')

  // Boundary: missing file remains absent: true with defaults.
  fs.rmSync(settingsFile, { force: true })
  const absentRes = readRunSettingsResult(ws)
  assert.equal(absentRes.ok, true)
  assert.equal(absentRes.absent, true)
})

test('SettingsTab and ProcessTab render without throwing when settings or readiness is null', async () => {
  const prevFetch = globalThis.fetch
  globalThis.fetch = async (input) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    if (url.includes('detail=process')) return new Response('null', { status: 200, headers: { 'content-type': 'application/json' } })
    if (url.includes('run-settings')) return new Response(JSON.stringify({ settings: null }), { status: 200, headers: { 'content-type': 'application/json' } })
    return new Response(JSON.stringify({ run: { id: 'case-1', as_of: null }, readiness: null }), { status: 200, headers: { 'content-type': 'application/json' } })
  }
  try {
    const settingsView = await mountReal(React.createElement(SettingsTab, { t: EN_T, locale: 'en' }))
    await settingsView.unmount()
    const processView = await mountReal(React.createElement(ProcessTab, { t: EN_T, sessionId: 's1', useSessions: s => s({ byId: { s1: { cwd: '/ws' } } }) }))
    await processView.unmount()
  } finally {
    globalThis.fetch = prevFetch
  }
})

test('CaseCard distinguishes unreadable decisions/DECISIONS.md from state.json', () => {
  loadClientBundle()
  const ZH_T = (key: string) => ZH[key] ?? key
  const dir = tempDir('bsim-cases-bad-decisions-')
  const ws = path.join(dir, 'workspace')
  const badDecRun = path.join(ws, 'runs', 'case-bad-decisions')
  const badStateRun = path.join(ws, 'runs', 'case-bad-state')
  initRun({ runDir: badDecRun, bpPath: BP, runType: 'quick_review' })
  initRun({ runDir: badStateRun, bpPath: BP, runType: 'quick_review' })
  fs.rmSync(path.join(badDecRun, 'decisions/DECISIONS.md'), { force: true })
  fs.mkdirSync(path.join(badDecRun, 'decisions/DECISIONS.md'))
  fs.writeFileSync(path.join(badStateRun, 'state.json'), '{', 'utf8')

  const [wsView] = readCases([ws])
  const badDecRow = wsView!.runs.find(r => r.slug === 'case-bad-decisions')
  const badStateRow = wsView!.runs.find(r => r.slug === 'case-bad-state')
  assert.match(badDecRow!.error ?? '', /^decisions\/DECISIONS\.md:/)
  assert.ok(typeof badStateRow!.error === 'string' && badStateRow!.error.length > 0)

  const dicts: Array<[string, (key: string) => string, Record<string, string>]> = [['en', EN_T, EN], ['zh', ZH_T, ZH]]
  for (const [label, tFn, dict] of dicts) {
    const decBody = renderHtml(React.createElement(CaseCard, { t: tFn, row: badDecRow, workspace: { title: 'ws' }, busy: false } as never))
    assert.equal(typeof dict['cases.unreadableDecisionsHint'], 'string', `${label} defines cases.unreadableDecisionsHint`)
    assert.ok(decBody.includes(dict['cases.unreadableDecisionsHint'] ?? ''), `${label} CaseCard shows decisions/DECISIONS.md hint`)
    assert.ok(!decBody.includes('state.json'), `${label} CaseCard must not blame state.json for bad decisions/DECISIONS.md`)

    const stateBody = renderHtml(React.createElement(CaseCard, { t: tFn, row: badStateRow, workspace: { title: 'ws' }, busy: false } as never))
    assert.ok(stateBody.includes(dict['cases.unreadableHint'] ?? ''), `${label} CaseCard keeps state.json hint for bad state.json`)
  }
})

// BUG-1010 regression
test('phaseSkill and reviewedGate return terminal none when routeExhausted is true', () => {
  const { runDir, state } = seedCase({ status: 'human_review_needed', phase: 'reviewed' })
  state.run_type = 'decision_review'
  assert.equal(phaseSkill(state, { reviewRoute: 'candidates', routeExhausted: false }), 'candidate')
  assert.equal(phaseSkill(state, { reviewRoute: 'candidates', routeExhausted: true }), null)

  fs.writeFileSync(path.join(runDir, 'state.json'), `${JSON.stringify(state, null, 2)}\n`)
  writeExhaustedCandidate(runDir)
  const existingDecs = fs.readFileSync(path.join(runDir, 'decisions/DECISIONS.md'), 'utf8')
  fs.writeFileSync(
    path.join(runDir, 'decisions/DECISIONS.md'),
    existingDecs.replace(
      '| DEC-001 | candidate_selection | reviewed | select | C1 | user | confirmed | |',
      '| DEC-001 | review_route | reviewed | candidates | none | user | confirmed | |\n| DEC-002 | candidate_selection | reviewed | select | C1 | user | confirmed | |',
    ),
  )
  const compass = deriveCompass(runDir, state)
  assert.match(compass, /- Gate: none \(decision step; see `reference\/PHASES\.md`\)/)
  fs.writeFileSync(path.join(runDir, 'CURRENT.md'), compass)
  const struct = checkStructure(runDir)
  assert.ok(!struct.errors.some(err => /Gate line/.test(err)), struct.errors.join('; '))
})
