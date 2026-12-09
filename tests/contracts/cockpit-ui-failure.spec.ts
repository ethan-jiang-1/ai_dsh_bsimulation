import { test } from 'vitest'
import assert from 'node:assert/strict'
import { hooksRuntime, settle } from '../helpers/client-hooks.ts'
import { findNode } from '../helpers/cockpit-client-fixture.ts'
import { textOf } from '../helpers/client-bundle.ts'
import { briefDocument, gateFileNames } from '../../packages/bizsim-pack/src/client/decision/brief.tsx'
import { EvidenceFooter, FinalLink } from '../../packages/bizsim-pack/src/client/contract/primitives.tsx'
import { deriveCaseViewModel } from '../../packages/bizsim-pack/src/client/contract/view-model.ts'
import type { ProjectionData, Translator } from '../../packages/bizsim-pack/src/client/contract/types.ts'

const t: Translator = key => key

/** One minimal ready projection; the error lists are what each case varies. */
function projection(errors: readonly string[], readErrors: readonly string[]): ProjectionData {
  return {
    run: {
      id: 'case-a',
      path: '/ws/runs/case-a',
      type: 'decision_review',
      phase: 'validated',
      question: 'Should the plan hold?',
      iteration: 0,
      schema: 11,
      updated_at: '2026-12-10T00:00:00Z',
      as_of: '2026-12-10T00:00:00Z',
    },
    readiness: { state: 'ready_with_gaps' },
    brief: {
      call: {
        recommendation: 'conditional_go',
        confidence: 'medium',
        confidence_reason: 'arithmetic only',
        owner: 'owner',
        clock: 'M24',
        reversibility: 'one_way',
        review_date: '2027-07-01',
      },
      crux: [],
      gaps: [],
      against: { dissent: [] },
      ask: { question: 'Proceed?', options: [], recommended: null },
    },
    process: { level: 'decision', steps: [{ id: 'basis', state: 'ran' }] },
    ask: { hitl: null },
    final: { path: 'deliverables/FINAL.md', exists: true },
    errors,
    readErrors,
  }
}

test('BUG-711: evidence links surface open failures and the brief banner separates read failures from gate errors', async () => {
  // 1) A refused viewer click is visible, not a dead button.
  const runtime = hooksRuntime()
  const footerProps = {
    t,
    sessionId: 'session-1',
    runPath: '/ws/runs/case-a',
    finalExists: false,
    finalLabel: 'final',
    steps: [{ id: 'basis', state: 'ran' }],
    openDocument: () => false,
  }
  const before = await settle(runtime, EvidenceFooter, footerProps)
  assert.doesNotMatch(textOf(before), /doc\.openFailed/, 'no failure text before the click')
  const basisButton = findNode(before, node => typeof node.props?.onClick === 'function' && textOf(node) === 'doc.basis')
  assert.ok(basisButton, 'the evidence button renders')
  await basisButton.props?.onClick?.({})
  const after = await settle(runtime, EvidenceFooter, footerProps)
  assert.match(textOf(after), /doc\.openFailed/, 'a refused open shows the refusal at the click site')

  // 2) The read banner names only real read failures; gate errors get their own line.
  const gateOnly = deriveCaseViewModel({ p: projection(['human/FEEDBACK.md: G12: table has no delimiter row'], []) })
  assert.equal(gateOnly.degraded, false, 'gate errors alone are not a read failure')
  assert.deepEqual(gateOnly.errors.gate, ['human/FEEDBACK.md: G12: table has no delimiter row'])
  assert.deepEqual(gateOnly.errors.read, [])

  const withRead = deriveCaseViewModel({ p: projection(['basis/BASIS.md: EACCES'], ['basis/BASIS.md: EACCES']) })
  assert.equal(withRead.degraded, true, 'a read failure degrades the view')
  assert.deepEqual(withRead.errors.read, ['basis/BASIS.md: EACCES'])

  assert.equal(
    gateFileNames(['human/FEEDBACK.md: G12: one', 'human/FEEDBACK.md: G12: two', 'decisions/DECISIONS.md: EACCES']),
    'human/FEEDBACK.md · decisions/DECISIONS.md',
    'gate banners name each artifact once, in order',
  )

  // 3) The brief renders the matching banner, never the wrong one.
  const gateRuntime = hooksRuntime()
  const gateBrief = await settle(gateRuntime, briefDocument, {
    t,
    p: projection(['human/FEEDBACK.md: G12: table has no delimiter row'], []),
    cwd: '/ws',
    sessionId: 'session-1',
    openDocument: () => true,
  })
  const gateText = textOf(gateBrief)
  assert.match(gateText, /brief\.gateErrors/, 'a gate-only projection gets the gate line')
  assert.doesNotMatch(gateText, /brief\.degraded/, 'a gate-only projection never claims a read failure')

  const readRuntime = hooksRuntime()
  const readBrief = await settle(readRuntime, briefDocument, {
    t,
    p: projection(['basis/BASIS.md: EACCES'], ['basis/BASIS.md: EACCES']),
    cwd: '/ws',
    sessionId: 'session-1',
    openDocument: () => true,
  })
  const readText = textOf(readBrief)
  assert.match(readText, /brief\.degraded/, 'a read failure keeps the read banner')
  assert.doesNotMatch(readText, /brief\.gateErrors/, 'a read failure does not claim a gate error')

  // 4) The FINAL link never falls back to the raw route when the viewer refuses.
  const finalRuntime = hooksRuntime()
  const finalProps = {
    finalExists: true,
    sessionId: 'session-1',
    runPath: '/ws/runs/case-a',
    label: 'final',
    failedLabel: 'doc.openFailed',
    openDocument: () => false,
  }
  const finalTree = await settle(finalRuntime, FinalLink, finalProps)
  const anchor = findNode(finalTree, node => node.type === 'a')
  assert.ok(anchor, 'the FINAL link renders')
  let prevented = false
  anchor.props?.onClick?.({ preventDefault: () => { prevented = true } })
  assert.equal(prevented, true, 'the click is owned instead of navigating to the raw route')
  const finalAfter = await settle(finalRuntime, FinalLink, finalProps)
  assert.match(textOf(finalAfter), /doc\.openFailed/, 'the refused FINAL click shows the refusal')
})

test('BUG-711: a document-open that throws degrades like a refusal, never a dead click (fault injection)', async () => {
  const throwingOpen = (): boolean => { throw new Error('viewer crashed') }

  // 1) FinalLink: a throwing viewer is caught, warned, and shown as a refusal.
  const finalRuntime = hooksRuntime()
  const finalProps = {
    finalExists: true,
    sessionId: 'session-1',
    runPath: '/ws/runs/case-a',
    label: 'final',
    failedLabel: 'doc.openFailed',
    openDocument: throwingOpen,
  }
  const finalTree = await settle(finalRuntime, FinalLink, finalProps)
  const anchor = findNode(finalTree, node => node.type === 'a')
  assert.ok(anchor, 'the FINAL link renders')
  let prevented = false
  anchor.props?.onClick?.({ preventDefault: () => { prevented = true } })
  assert.equal(prevented, true, 'the click is still owned when the viewer throws')
  const finalAfter = await settle(finalRuntime, FinalLink, finalProps)
  assert.match(textOf(finalAfter), /doc\.openFailed/, 'a throwing viewer shows the refusal, not a blank pane')

  // 2) EvidenceFooter: a throwing evidence open marks the clicked document failed.
  const evidenceRuntime = hooksRuntime()
  const evidenceProps = {
    t,
    sessionId: 'session-1',
    runPath: '/ws/runs/case-a',
    finalExists: false,
    finalLabel: 'final',
    steps: [{ id: 'basis', state: 'ran' }],
    openDocument: throwingOpen,
  }
  const evidenceBefore = await settle(evidenceRuntime, EvidenceFooter, evidenceProps)
  const evidenceButton = findNode(evidenceBefore, node => typeof node.props?.onClick === 'function' && textOf(node) === 'doc.basis')
  assert.ok(evidenceButton, 'the evidence button renders')
  await evidenceButton.props?.onClick?.({})
  const evidenceAfter = await settle(evidenceRuntime, EvidenceFooter, evidenceProps)
  assert.match(textOf(evidenceAfter), /doc\.openFailed/, 'a throwing evidence open shows the refusal alert')
})

test('BUG-711: the projection keeps a parse failure out of readErrors and a real read failure in it', async () => {
  const fs = await import('node:fs')
  const os = await import('node:os')
  const nodePath = await import('node:path')
  const { buildProjection } = await import('../../packages/bizsim-pack/src/cockpit/projection.ts')
  const { initRun } = await import('../../packages/bizsim-pack/src/lib/init.ts')
  const { BP } = await import('../helpers/paths.ts')

  // A content-gate (G12) makes the feedback document unparseable; that is not a read failure.
  const gateDir = fs.mkdtempSync(nodePath.join(os.tmpdir(), 'bsim-711-gate-'))
  initRun({ runDir: gateDir, bpPath: BP, runType: 'quick_review' })
  fs.writeFileSync(nodePath.join(gateDir, 'human/FEEDBACK.md'), '# Feedback\n\n| a | b |\n| x | y |\n', 'utf8')
  const gateProjection = buildProjection(gateDir)
  assert.deepEqual(gateProjection.readErrors, [], 'a parse failure never claims a read failure')
  assert.ok(gateProjection.errors.some(line => line.includes('human/FEEDBACK.md')), 'the gate error still names the file')

  // A directory where a table file is expected is an fs read failure, not a gate.
  const readDir = fs.mkdtempSync(nodePath.join(os.tmpdir(), 'bsim-711-read-'))
  initRun({ runDir: readDir, bpPath: BP, runType: 'quick_review' })
  fs.rmSync(nodePath.join(readDir, 'logs/checks.md'), { force: true })
  fs.mkdirSync(nodePath.join(readDir, 'logs/checks.md'))
  const readProjection = buildProjection(readDir)
  assert.ok(readProjection.readErrors.length > 0, 'an unreadable artifact lands in readErrors')
  for (const line of readProjection.readErrors) assert.ok(readProjection.errors.includes(line), 'readErrors stays a subset of errors')
})

test('BUG-711: the gate banner interpolates the offending file name', async () => {
  const runtime = hooksRuntime()
  const translator = (key: string) => key === 'brief.gateErrors' ? 'gate=({files})' : key
  const tree = await settle(runtime, briefDocument, {
    t: translator,
    p: projection(['human/FEEDBACK.md: G12: x'], []),
    cwd: '/ws',
    sessionId: 'session-1',
    openDocument: () => true,
  })
  const text = textOf(tree)
  assert.match(text, /gate=\(human\/FEEDBACK\.md\)/, 'the banner names the file')
})
