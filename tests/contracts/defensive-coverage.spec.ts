import { test, vi } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'

import { BP, tempDir, write } from '../helpers/paths.ts'

import { calc } from '../../packages/bizsim-pack/scripts/bsim/commands/calc.ts'
import { doctor } from '../../packages/bizsim-pack/scripts/bsim/commands/doctor.ts'
import { removeSetup, writeSetup } from '../../packages/bizsim-pack/scripts/bsim/env.ts'
import { readCases } from '../../packages/bizsim-pack/src/cockpit/cases.ts'
import { buildStudioDetail } from '../../packages/bizsim-pack/src/cockpit/studio.ts'
import { installPresentReceipts } from '../../packages/bizsim-pack/src/host/receipts.ts'
import { installSessionLink } from '../../packages/bizsim-pack/src/host/session-link.ts'
import {
  enterSession,
  resolveRunForSession,
  resolveStartupWorkspace,
  retirePriorViewers,
  sessionOwnerOf,
} from '../../packages/bizsim-pack/src/host/workspace.ts'
import { REGION_END, REGION_START } from '../../packages/bizsim-pack/src/lib/brief-core.ts'
import { writeBrief } from '../../packages/bizsim-pack/src/lib/brief-render.ts'
import { runWithNewCaseReservation, writeRunSetMarker } from '../../packages/bizsim-pack/src/lib/case-create.ts'
import { basisDigest } from '../../packages/bizsim-pack/src/lib/digest.ts'
import { scanFences } from '../../packages/bizsim-pack/src/lib/document.ts'
import { checkBrief } from '../../packages/bizsim-pack/src/lib/gates/brief.ts'
import { checkFinal } from '../../packages/bizsim-pack/src/lib/gates/final.ts'
import { checkScenario } from '../../packages/bizsim-pack/src/lib/gates/scenario.ts'
import { initRun } from '../../packages/bizsim-pack/src/lib/init.ts'
import { appendDecision, appendFeedback, pendingBlockRequest } from '../../packages/bizsim-pack/src/lib/ledger.ts'
import { caseRelativePath, findCaseRootForFile, findPresentReceipt } from '../../packages/bizsim-pack/src/lib/present-receipt.ts'
import { publishRun } from '../../packages/bizsim-pack/src/lib/publish.ts'
import { caseFiles } from '../../packages/bizsim-pack/src/lib/read.ts'

interface MutableCaseState {
  run_schema_version?: number
  phase: string
  status: string
  active_candidate: string | null
  session_id: string | null
  [key: string]: unknown
}
import { readRunSettingsResult, validateRunSettingsInput } from '../../packages/bizsim-pack/src/lib/run-settings.ts'
import { listChildSubagents, readSessionHeader } from '../../packages/bizsim-pack/src/lib/session-log.ts'
import { appendContained, rotateRunIterationDirs } from '../../packages/bizsim-pack/src/lib/write.ts'

const nonRoot = typeof process.getuid === 'function' ? process.getuid() !== 0 : true

function makeCase(
  root: string,
  slug = 'demo',
  runType: 'quick_review' | 'stress_test' | 'decision_review' = 'quick_review',
): { ws: string; runDir: string } {
  const ws = path.join(root, `ws-${slug}`)
  const runDir = path.join(ws, 'runs', `case-${slug}`)
  fs.mkdirSync(path.join(ws, 'runs'), { recursive: true })
  writeRunSetMarker(path.join(ws, 'runs'))
  initRun({ runDir, bpPath: BP, runType })
  return { ws, runDir }
}

test('a run-set marker created by a racing init is kept, never rewritten', () => {
  const runs = path.join(tempDir(), 'runs')
  fs.mkdirSync(runs, { recursive: true })
  const marker = writeRunSetMarker(runs)
  const before = fs.readFileSync(marker, 'utf8')
  fs.rmSync(marker)
  fs.writeFileSync(marker, before, { mode: 0o600 })
  // The racing writer lands between the first lstat and the exclusive create:
  // the first lstat still reports the marker absent, the exclusive write hits EEXIST.
  vi.spyOn(fs, 'lstatSync').mockImplementationOnce(() => {
    throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' })
  })
  try {
    assert.equal(writeRunSetMarker(runs), marker)
  } finally {
    vi.restoreAllMocks()
  }
  assert.equal(fs.readFileSync(marker, 'utf8'), before, 'the existing marker is not re-dated')
})

test('calc, digest, document, brief, final, ledger, and read defensive branches reject malformed case artifacts', () => {
  const root = tempDir('bsim-def-host-')
  const { runDir } = makeCase(root, 'calc')

  write(runDir, 'scenarios/model.json', JSON.stringify({ derived: [] }))
  fs.rmSync(path.join(runDir, 'basis/basis.json'), { force: true })
  assert.throws(
    () => calc.run({ positional: ['calc', runDir], flags: {} }),
    /basis\/basis\.json is missing/,
  )
  write(runDir, 'basis/BASIS.md', '# Basis\n\n## Sources\n\n| id | title |\n|---|---|\n')
  assert.throws(() => basisDigest(runDir), /basis\/basis\.json is missing/)

  write(runDir, 'basis/basis.json', JSON.stringify({ items: [] }))
  write(runDir, 'basis/sources.json', JSON.stringify({ sources: 'not-array' }))
  assert.throws(() => basisDigest(runDir), /sources must be an array/)
  write(runDir, 'basis/sources.json', JSON.stringify({ sources: ['not-object'] }))
  assert.throws(() => basisDigest(runDir), /source entry must be a JSON object/)

  const fenceRes = scanFences(['```', 'inside unclosed fence'])
  assert.equal(fenceRes.issues.length, 1)

  const files = caseFiles(runDir)
  assert.equal(files.path('state.json'), path.join(fs.realpathSync(runDir), 'state.json'))
  assert.ok(Array.isArray(files.dirents('basis')))

  const { runDir: legacyDir } = makeCase(root, 'legacy')
  const legacyState = JSON.parse(fs.readFileSync(path.join(legacyDir, 'state.json'), 'utf8')) as MutableCaseState
  legacyState.run_schema_version = 4
  fs.writeFileSync(path.join(legacyDir, 'state.json'), JSON.stringify(legacyState))
  const briefLegacy = checkBrief(legacyDir)
  assert.equal(briefLegacy.ok, true)
  assert.equal(briefLegacy.legacy, true)

  write(legacyDir, 'deliverables/FINAL.md', '# Final\n\n## Core conclusion\n\nDone (DEC-001).\n\n## Open gaps\n\n- Gap 1\n')
  const finalLegacy = checkFinal(legacyDir)
  assert.equal(finalLegacy.ok, false)
  assert.ok(finalLegacy.errors.some(err => err.includes('Evidence map')))

  write(legacyDir, 'deliverables/FINAL.md', '# Final\n\n## Evidence map\n\nno citation tokens here\n\n## Open gaps\n\n- Gap 1\n')
  const finalEmptyMap = checkFinal(legacyDir)
  assert.equal(finalEmptyMap.ok, false)
  assert.ok(finalEmptyMap.errors.some(err => err.includes('FINAL Evidence map is empty')))

  const { runDir: v9MissingBrief } = makeCase(root, 'v9-missing-brief')
  fs.rmSync(path.join(v9MissingBrief, 'assessment/DECISION.json'), { force: true })
  write(v9MissingBrief, 'deliverables/FINAL.md', [
    '# Final',
    '',
    REGION_START,
    '## Decision brief',
    '',
    'Summary.',
    REGION_END,
    '',
    '## Open gaps',
    '',
    '- Gap 1',
    '',
  ].join('\n'))
  const finalNoBrief = checkFinal(v9MissingBrief)
  assert.equal(finalNoBrief.ok, false)
  assert.ok(finalNoBrief.errors.some(err => err.includes('FINAL brief digest cannot be checked')))

  fs.writeFileSync(path.join(legacyDir, 'state.json'), '{corrupt-state')
  const finalCorruptState = checkFinal(legacyDir)
  assert.equal(finalCorruptState.ok, false)
  assert.ok(finalCorruptState.errors.some(err => err.startsWith('state:')))

  const { runDir: symlinkBriefDir } = makeCase(root, 'symbrief')
  fs.rmSync(path.join(symlinkBriefDir, 'assessment'), { recursive: true, force: true })
  fs.symlinkSync(root, path.join(symlinkBriefDir, 'assessment'))
  const symBriefRes = checkBrief(symlinkBriefDir)
  assert.equal(symBriefRes.ok, false)

  const { runDir: feedbackDir } = makeCase(root, 'feedback')
  fs.rmSync(path.join(feedbackDir, 'human/FEEDBACK.md'), { force: true })
  appendFeedback(feedbackDir, { text: 'recreate missing feedback ledger' })
  appendDecision(feedbackDir, { type: 'block_disposition', option: 'block', note: 'first block', owner: 'operator' })
  assert.throws(
    () => appendDecision(feedbackDir, { type: 'block_disposition', option: 'block', note: 'second block', owner: 'operator' }),
    /already blocked/,
  )
  fs.rmSync(path.join(feedbackDir, 'human/FEEDBACK.md'), { force: true })
  fs.mkdirSync(path.join(feedbackDir, 'human/FEEDBACK.md'), { recursive: true })
  const problems: string[] = []
  assert.equal(pendingBlockRequest(feedbackDir, problems), null)
  assert.ok(problems.some(msg => msg.includes('human/FEEDBACK.md is a directory')))

  const { runDir: setDir } = makeCase(root, 'cmp-set', 'decision_review')
  const setStateFile = path.join(setDir, 'state.json')
  const setState = JSON.parse(fs.readFileSync(setStateFile, 'utf8')) as MutableCaseState
  setState.phase = 'reviewed'
  setState.active_candidate = null
  fs.writeFileSync(setStateFile, `${JSON.stringify(setState, null, 2)}\n`)
  for (const id of ['C1', 'C2']) write(setDir, `candidates/${id}/PLAN.md`, `# ${id}\n`)
  appendDecision(setDir, { type: 'candidate_selection', option: 'select', candidates: 'C1,C2', owner: 'operator' })
  const setState2 = JSON.parse(fs.readFileSync(setStateFile, 'utf8')) as MutableCaseState
  setState2.phase = 'validated'
  setState2.active_candidate = null
  fs.writeFileSync(setStateFile, `${JSON.stringify(setState2, null, 2)}\n`)
  // Adopt at validated verifies the locked brief's critical guards first.
  write(setDir, 'assessment/DECISION.json', `${JSON.stringify({
    call: { recommendation: 'go' },
    instrument: { validation: { conditions: [] } },
  }, null, 2)}\n`)
  assert.throws(
    () => appendDecision(setDir, { type: 'candidate_disposition', option: 'adopt', candidate: 'none', owner: 'operator' }),
    /confirmed set requires --candidate/,
  )
  assert.throws(
    () => appendDecision(setDir, { type: 'candidate_disposition', option: 'adopt', candidate: 'C9', owner: 'operator' }),
    /not in the confirmed set/,
  )
})

test('env, doctor, case-create, present-receipt, publish, run-settings, session-log, and write guard filesystem boundaries', async () => {
  const root = tempDir('bsim-def-fs-')

  // env.mjs
  const home = path.join(root, 'home')
  fs.mkdirSync(home, { recursive: true })
  assert.throws(() => writeSetup(home, null), /writeSetup needs a record with a profile/)

  const symHome = path.join(root, 'sym-home')
  fs.mkdirSync(symHome, { recursive: true })
  fs.symlinkSync(home, path.join(symHome, 'bizsim'))
  assert.throws(() => writeSetup(symHome, { profile: 'bizsim' }), /symbolic link/)

  write(home, 'bizsim/setup.json', JSON.stringify({
    schema: 1,
    home,
    profile: 'bizsim',
    installSpec: 'dsh-bizsim-pack@0.5.6',
    port: 13080,
    pack: { name: 'dsh-bizsim-pack', version: '0.5.6', digest: '0'.repeat(64) },
  }))
  assert.deepEqual(removeSetup(home, 'other').removed, [])
  assert.deepEqual(removeSetup(home, 'bizsim').removed, ['bizsim'])

  // doctor.mjs writableParent ancestor climb
  const docWs = path.join(root, 'ro-parent', 'project')
  fs.mkdirSync(docWs, { recursive: true })
  if (nonRoot) fs.chmodSync(docWs, 0o500)
  let out = ''
  const origWrite = process.stdout.write.bind(process.stdout)
  process.stdout.write = (chunk: string | Uint8Array): boolean => { out += String(chunk); return true }
  try {
    await doctor.run({
      positional: ['doctor'],
      flags: { home, profile: 'bizsim', workspace: docWs, 'no-port': true, json: true },
    })
  } finally {
    process.stdout.write = origWrite
    if (nonRoot) fs.chmodSync(docWs, 0o700)
  }
  assert.ok(out.includes('"run-set"'))

  // case-create.ts
  const runsRoot = path.join(root, 'create-runs')
  fs.mkdirSync(runsRoot, { recursive: true })
  fs.symlinkSync(path.join(root, 'nowhere'), path.join(runsRoot, '.new-dangling.claim'))
  const created = runWithNewCaseReservation(runsRoot, 'dangling', '# BP\n', ({ runDir }) => {
    fs.writeFileSync(path.join(runDir, 'ok.txt'), 'ok')
  })
  assert.equal(fs.existsSync(path.join(created, 'ok.txt')), true)

  fs.mkdirSync(path.join(runsRoot, '.new-dirclaim.claim'))
  assert.throws(
    () => runWithNewCaseReservation(runsRoot, 'dirclaim', '# BP\n', () => {}),
    /EISDIR|is not a regular file/,
  )
  if (nonRoot) {
    const roRuns = path.join(root, 'ro-runs')
    fs.mkdirSync(roRuns, { recursive: true, mode: 0o500 })
    try {
      assert.throws(() => writeRunSetMarker(roRuns), /EACCES|EPERM/)
    } finally {
      fs.chmodSync(roRuns, 0o700)
    }
  }

  // cockpit/cases.ts degrades escaping assessment/DECISIONS.md cleanly via brief-readiness (BUG-382)
  const { ws: badCasesWs, runDir: badCaseDir } = makeCase(root, 'badready')
  write(badCaseDir, 'assessment/DECISION.json', '{}')
  fs.rmSync(path.join(badCaseDir, 'assessment/DECISIONS.md'), { force: true })
  fs.symlinkSync(BP, path.join(badCaseDir, 'assessment/DECISIONS.md'))
  const casesRows = readCases([badCasesWs])
  assert.equal(casesRows[0]?.runs[0]?.ready, 'not_ready')

  // cockpit/studio.ts degrades corrupt scenarios/model.json and mismatched units cleanly
  const { runDir: badStudioDir } = makeCase(root, 'badstudio')
  write(badStudioDir, 'scenarios/model.json', '{bad-json')
  const badStudio = buildStudioDetail(badStudioDir)
  assert.ok(badStudio.errors.some(err => err.includes('scenarios/model.json')))
  const { runDir: badUnitStudioDir } = makeCase(root, 'badunitstudio')
  write(badUnitStudioDir, 'basis/basis.json', JSON.stringify({
    items: [
      {
        basis_id: 'B-1',
        label: 'Cash',
        role: 'assumption',
        source_ref: 'SRC-1',
        value_kind: 'number',
        materiality: 'decision_critical',
        use_mode: 'base',
        status: 'usable',
        confidence: 'high',
        value: 500,
        unit: 'kEUR',
      },
      {
        basis_id: 'B-2',
        label: 'Burn',
        role: 'assumption',
        source_ref: 'SRC-1',
        value_kind: 'number',
        materiality: 'decision_critical',
        use_mode: 'base',
        status: 'usable',
        confidence: 'high',
        value: 50000,
        unit: 'EUR/month',
      },
    ],
  }))
  write(badUnitStudioDir, 'scenarios/model.json', JSON.stringify({
    derived: [{ metric_id: 'M-RUNWAY', formula_ref: 'calc.runway.v1', inputs: { cash: 'B-1', monthly_burn: 'B-2' }, output: 0.01 }],
  }))
  const badUnitStudio = buildStudioDetail(badUnitStudioDir)
  assert.equal(badUnitStudio.model.derived.length, 0)
  assert.ok(badUnitStudio.errors.some(err => err.includes('scenarios/model.json M-RUNWAY')))

  // present-receipt.mjs
  assert.throws(() => caseRelativePath(null as never, '/x'), /TypeError|path/i)
  const symRecordCase = path.join(root, 'sym-record-case')
  fs.mkdirSync(path.join(symRecordCase, 'sub'), { recursive: true })
  fs.symlinkSync(BP, path.join(symRecordCase, 'RUN_RECORD.md'))
  assert.equal(findCaseRootForFile(path.join(symRecordCase, 'sub', 'x.md')), null)

  const { runDir: escReceiptDir } = makeCase(root, 'escreceipt')
  write(escReceiptDir, 'deliverables/FINAL.md', '# Final\n')
  fs.symlinkSync(BP, path.join(escReceiptDir, 'deliverables/escape.md'))
  write(
    escReceiptDir,
    'logs/present.jsonl',
    `${JSON.stringify({ schema: 1, session_id: 'session-esc-1', seq: 1, path: 'deliverables/escape.md' })}\n`,
  )
  assert.equal(findPresentReceipt(escReceiptDir, 'session-esc-1', 'deliverables/FINAL.md'), null)

  // publish.ts
  const { runDir: pubSymDir } = makeCase(root, 'pubsym')
  const pubState = JSON.parse(fs.readFileSync(path.join(pubSymDir, 'state.json'), 'utf8')) as MutableCaseState
  pubState.phase = 'closed'
  pubState.status = 'closed_unpublished'
  pubState.session_id = 'session-pub-1'
  fs.writeFileSync(path.join(pubSymDir, 'state.json'), JSON.stringify(pubState))
  fs.rmSync(path.join(pubSymDir, 'deliverables/FINAL.md'), { force: true })
  fs.symlinkSync(BP, path.join(pubSymDir, 'deliverables/FINAL.md'))
  assert.throws(() => publishRun(pubSymDir), /cannot publish/)

  const { runDir: pubBadReceiptDir } = makeCase(root, 'pubrec')
  fs.writeFileSync(path.join(pubBadReceiptDir, 'state.json'), JSON.stringify(pubState))
  write(pubBadReceiptDir, 'deliverables/FINAL.md', '# Final\n')
  fs.mkdirSync(path.join(pubBadReceiptDir, 'logs/present.jsonl'), { recursive: true })
  assert.throws(() => publishRun(pubBadReceiptDir), /unreadable|directory/i)

  const prevDshHome = process.env.DSH_HOME
  try {
    for (const [slug, sessionId, files, expectedGen] of [
      ['pubv5', 'session-v5-old', ['session.v5.jsonl'], 'v5'],
      ['pubv3', 'session-v3-old', ['session.v3.jsonl'], 'v3'],
      ['pubv4v5', 'session-v4-v5', ['session.v4.jsonl', 'session.v5.jsonl'], 'v5'],
    ] as const) {
      const { runDir: pubGenDir } = makeCase(root, slug)
      const genHome = path.join(root, `${slug}-home`)
      for (const fileName of files) {
        write(genHome, `sessions/ws-group/${sessionId}/${fileName}`, '{"type":"session"}\n')
      }
      fs.writeFileSync(path.join(pubGenDir, 'state.json'), JSON.stringify({ ...pubState, session_id: sessionId }))
      write(pubGenDir, 'deliverables/FINAL.md', '# Final\n')
      process.env.DSH_HOME = genHome
      assert.throws(
        () => publishRun(pubGenDir),
        new RegExp(`unsupported log generation \\(${expectedGen}\\); this pack supports v4\\b`),
      )
    }

    // DSH-migrated {v3, v4} directory resolves v4 and publishes via its deliverables/presented event.
    const { runDir: pubMigDir } = makeCase(root, 'pubv3v4')
    const migHome = path.join(root, 'pubv3v4-home')
    const migSession = 'session-v3-v4-migrated'
    write(migHome, `sessions/ws-group/${migSession}/session.v3.jsonl`, '{"type":"session"}\n')
    const finalPath = write(pubMigDir, 'deliverables/FINAL.md', '# Final\n')
    write(migHome, `sessions/ws-group/${migSession}/session.v4.jsonl`, [
      JSON.stringify({ type: 'session', id: migSession, cwd: path.dirname(path.dirname(pubMigDir)) }),
      JSON.stringify({ type: 'deliverables/presented', seq: 2, data: { files: [finalPath] } }),
    ].join('\n') + '\n')
    fs.writeFileSync(path.join(pubMigDir, 'state.json'), JSON.stringify({ ...pubState, session_id: migSession }))
    process.env.DSH_HOME = migHome
    const published = publishRun(pubMigDir)
    assert.equal(published.status, 'accepted_working_view')
  } finally {
    if (prevDshHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = prevDshHome
  }

  // init.ts cleans staging directory on failure inside inbox copy
  if (nonRoot) {
    const badInboxWs = path.join(root, 'ws-init-rollback')
    const badInboxDir = path.join(badInboxWs, 'runs/_inbox-broken')
    write(badInboxWs, 'runs/_inbox-broken/BP.md', '# Broken BP\n')
    write(badInboxWs, 'runs/_inbox-broken/manifest.json', JSON.stringify({ schema: 1 }))
    const blockedExtracted = write(badInboxWs, 'runs/_inbox-broken/extracted/secret.md', 'secret\n')
    fs.chmodSync(blockedExtracted, 0o000)
    try {
      assert.throws(
        () => initRun({
          runDir: path.join(badInboxWs, 'runs/case-rollback'),
          inboxDir: badInboxDir,
          runType: 'quick_review',
          question: 'Does init rollback clean staging?',
        }),
        /EACCES|EPERM/,
      )
      assert.equal(
        fs.readdirSync(path.join(badInboxWs, 'runs')).some(name => name.startsWith('.case-rollback.init-')),
        false,
      )
      assert.equal(fs.existsSync(path.join(badInboxWs, 'runs/case-rollback')), false)
    } finally {
      fs.chmodSync(blockedExtracted, 0o600)
    }
  }

  // run-settings.ts
  assert.throws(() => validateRunSettingsInput({ v: 2 }), /unsupported settings version/)
  const wsDirSettings = path.join(root, 'ws-dir-settings')
  fs.mkdirSync(path.join(wsDirSettings, 'runs/_run-settings.json'), { recursive: true })
  const dirSettingsRes = readRunSettingsResult(wsDirSettings)
  assert.equal(dirSettingsRes.ok, false)
  assert.equal(dirSettingsRes.code, 'settings-unreadable')
  if (nonRoot) {
    const wsNoSearch = path.join(root, 'ws-nosearch')
    fs.mkdirSync(path.join(wsNoSearch, 'runs'), { recursive: true })
    fs.chmodSync(path.join(wsNoSearch, 'runs'), 0o000)
    try {
      const res = readRunSettingsResult(wsNoSearch)
      assert.equal(res.ok, false)
      assert.equal(res.code, 'settings-unreadable')
    } finally {
      fs.chmodSync(path.join(wsNoSearch, 'runs'), 0o700)
    }

    const wsNoRead = path.join(root, 'ws-noread')
    const settingsFile = write(wsNoRead, 'runs/_run-settings.json', '{"v":1}')
    fs.chmodSync(settingsFile, 0o000)
    try {
      const res = readRunSettingsResult(wsNoRead)
      assert.equal(res.ok, false)
      assert.equal(res.code, 'settings-unreadable')
    } finally {
      fs.chmodSync(settingsFile, 0o600)
    }
  }

  // session-log.mjs
  const zstdNoSession = path.join(root, 'no-session.jsonl.zstd')
  fs.writeFileSync(zstdNoSession, zlib.zstdCompressSync(Buffer.from('{"type":"turn/start"}\n')))
  assert.equal(readSessionHeader(zstdNoSession), null)

  const sessionsDir = path.join(root, 'sessions')
  write(sessionsDir, 'ws-group/session-child-bad/session.v4.jsonl', '{corrupt-json\n')
  assert.deepEqual(listChildSubagents('session-parent-1', { sessionsDir }), [])
  if (nonRoot) {
    const lockedSessions = path.join(root, 'locked-sessions')
    fs.mkdirSync(lockedSessions, { recursive: true, mode: 0o000 })
    try {
      // BUG-392: an unreadable sessions root degrades cleanly to an empty child list
      // instead of crashing callers with a raw EACCES/EPERM.
      assert.deepEqual(listChildSubagents('session-parent-1', { sessionsDir: lockedSessions }), [])
    } finally {
      fs.chmodSync(lockedSessions, 0o700)
    }
  }

  // write.mjs
  const { runDir: writeDir } = makeCase(root, 'write')
  // A throwing content value is a caller error named with its artifact, never a
  // raw throw; the sentence is the writer's one class clause (BUG-787).
  assert.throws(
    () => appendContained(writeDir, 'logs/sym-err.log', { toString(): string { throw new Error('boom') } }),
    /G19: cannot append logs\/sym-err\.log: boom/,
  )
  write(writeDir, 'history/iter-1', 'not-a-dir')
  assert.throws(
    () => rotateRunIterationDirs(writeDir, 1, ['basis', 'missing-optional'], path.join(root, 'empty-tpl')),
    /not a directory/,
  )
  fs.rmSync(path.join(writeDir, 'history/iter-1'), { force: true })
  const badTpl = path.join(root, 'bad-tpl')
  fs.mkdirSync(path.join(badTpl, 'basis'), { recursive: true })
  if (nonRoot) {
    const unreadableTplFile = write(badTpl, 'basis/secret.md', 'x')
    fs.chmodSync(unreadableTplFile, 0o000)
    try {
      assert.throws(
        () => rotateRunIterationDirs(writeDir, 2, ['basis', 'missing-optional'], badTpl),
        /cannot rotate history\/iter-2: permission denied/,
      )
    } finally {
      fs.chmodSync(unreadableTplFile, 0o600)
    }
  }
  const emptyTpl = path.join(root, 'clean-empty-tpl')
  fs.mkdirSync(emptyTpl, { recursive: true })
  const rotated = rotateRunIterationDirs(writeDir, 3, ['basis'], emptyTpl)
  write(rotated.history, 'extra.txt', 'keep')
  rotated.undo()
  assert.equal(fs.existsSync(path.join(rotated.history, 'extra.txt')), true)
})

test('host receipts and workspace binding degrade cleanly on broken services and corrupt state', async () => {
  const root = tempDir('bsim-def-ws-')
  const { ws, runDir } = makeCase(root, 'ws')

  // host/receipts.ts listener catch
  const captured: { listener: ((session: unknown, event: unknown) => void) | null } = { listener: null }
  const warnings: unknown[] = []
  installPresentReceipts({
    on(_event, fn) { captured.listener = fn; return () => {} },
    logger: { warn(msg: unknown) { warnings.push(msg) } },
  })
  assert.ok(captured.listener !== null)
  captured.listener({}, { get type(): string { throw new Error('event getter exploded') } })
  assert.equal(warnings.length, 1)

  // host/workspace.ts
  const startup = resolveStartupWorkspace({ record: { workspace: { path: ws } } })
  assert.equal(startup.source, 'setup')

  const symWs = path.join(root, 'sym-ws')
  fs.mkdirSync(symWs, { recursive: true })
  fs.symlinkSync(path.join(ws, 'runs'), path.join(symWs, 'runs'))
  const symRes = resolveRunForSession({ header: { cwd: symWs } })
  assert.match(symRes.error ?? '', /no run bundle/)

  const { runDir: badOwnerRun } = makeCase(root, 'badowner')
  fs.writeFileSync(path.join(badOwnerRun, 'state.json'), '[]')
  assert.throws(() => sessionOwnerOf(badOwnerRun), /expected a state object/)

  assert.deepEqual(
    await retirePriorViewers({ get() { throw new Error('service missing') } }, { workspace: ws, candidates: ['s1'] }),
    [],
  )
  assert.deepEqual(
    await retirePriorViewers({
      get(name) {
        if (name === 'workspaceRegistry') return { list() { throw new Error('list failed') }, archiveSession() {} }
        return null
      },
    }, { workspace: ws, candidates: ['s1'] }),
    [],
  )

  const retired = await retirePriorViewers({
    get(name) {
      if (name === 'workspaceRegistry') {
        return {
          list: () => [
            { path: path.join(root, 'does-not-exist-xyz'), sessionIds: [] },
            { path: ws, sessionIds: ['s-throw', 's-bad-owner'] },
          ],
          archiveSession: async () => {},
        }
      }
      if (name === 'sessionQuery') {
        return {
          async observeSession(id: string) {
            if (id === 's-throw') throw new Error('observe timeout')
            return {
              header: { cwd: ws },
              events: [{ type: 'working-directory/change', data: { cwd: badOwnerRun } }],
              [Symbol.dispose]() { throw new Error('already closed') },
            }
          },
        }
      }
      return null
    },
  }, { workspace: ws, candidates: ['s-throw', 's-bad-owner'] })
  assert.deepEqual(retired, [])

  // Also test badOwnerRun inside `ws/runs/` so lines 223-224 execute!
  const inWsBadRun = path.join(ws, 'runs', 'case-corrupt-array')
  initRun({ runDir: inWsBadRun, bpPath: BP, runType: 'quick_review' })
  fs.writeFileSync(path.join(inWsBadRun, 'state.json'), '[]')
  const retired2 = await retirePriorViewers({
    get(name) {
      if (name === 'workspaceRegistry') {
        return { list: () => [{ path: ws, sessionIds: ['s-corrupt'] }], archiveSession: async () => {} }
      }
      if (name === 'sessionQuery') {
        return {
          async observeSession() {
            return {
              header: { cwd: ws },
              events: [{ type: 'working-directory/change', data: { cwd: inWsBadRun } }],
              [Symbol.dispose]() { throw new Error('already closed') },
            }
          },
        }
      }
      return null
    },
  }, { workspace: ws, candidates: ['s-corrupt'] })
  assert.deepEqual(retired2, [])

  const noAgent = await enterSession({ get() { throw new Error('agents unavailable') } }, { sessionId: 's1', run: runDir })
  assert.match(noAgent.error ?? '', /no live agent/)

  const outsideSym = await enterSession({
    get(name) {
      if (name === 'agents') return new Map([['s1', { session: { header: { cwd: symWs } } }]])
      return null
    },
  }, { sessionId: 's1', run: runDir })
  assert.match(outsideSym.error ?? '', /outside/)
})

test('host defensive branches: brief-render, brief/scenario gates, and session-link', () => {
  const root = tempDir('bsim-def-gates-')
  const { runDir } = makeCase(root, 'gates')

  // writeBrief read error (corrupt JSON) and decision-sync error (DECISIONS.md is a directory)
  write(runDir, 'assessment/DECISION.json', '{not-json')
  assert.equal(writeBrief(runDir).ok, false)
  write(runDir, 'assessment/DECISION.json', JSON.stringify({
    schema: 1, call: { recommendation: 'go', confidence: 'high', confidence_reason: 'x', owner: 'CEO', clock: 'Q1' },
  }))
  write(runDir, 'decisions/DECISIONS.md', '# Decisions\n\n## Decisions\n\n| A | B |\n|---|---|\n| 1 | 2 | 3 |\n')
  assert.equal(writeBrief(runDir).ok, false)
  const briefGrammarRes = checkBrief(runDir)
  assert.equal(briefGrammarRes.ok, false)
  assert.match(briefGrammarRes.errors.join('; '), /G\d+|DECISIONS\.md|table|column/i)

  // checkBrief missing assessment file
  fs.rmSync(path.join(runDir, 'assessment/ASSESSMENT.md'), { force: true })
  const briefMissingRes = checkBrief(runDir)
  assert.equal(briefMissingRes.ok, false)

  // checkScenario: missing Derived Metrics table, empty Derived Metrics table, and model.json without derived array
  const { runDir: scenRun } = makeCase(root, 'scen')
  write(scenRun, 'scenarios/SCENARIOS.md', '# Scenarios\n\n## Driver Tree\n\n| Driver | Basis |\n|---|---|\n| Price | B-1 |\n\n## Scenario Matrix\n\n| Scenario | Revenue |\n|---|---|\n| Base | 100 |\n')
  write(scenRun, 'scenarios/model.json', JSON.stringify({ derived: [{ id: 'M1', name: 'Margin', formula: 'calc.margin.v1', inputs: {} }] }))
  const scenNoTable = checkScenario(scenRun)
  assert.equal(scenNoTable.ok, false)
  assert.match(scenNoTable.errors.join('; '), /missing ## Derived Metrics table/)

  write(scenRun, 'scenarios/SCENARIOS.md', '# Scenarios\n\n## Driver Tree\n\n| Driver | Basis |\n|---|---|\n| Price | B-1 |\n\n## Derived Metrics\n\n| Metric | Value |\n|---|---|\n\n## Scenario Matrix\n\n| Scenario | Revenue |\n|---|---|\n| Base | 100 |\n')
  const scenEmptyTable = checkScenario(scenRun)
  assert.equal(scenEmptyTable.ok, false)
  assert.match(scenEmptyTable.errors.join('; '), /Derived Metrics has no row/)

  write(scenRun, 'scenarios/model.json', JSON.stringify({ base: {} }))
  write(scenRun, 'scenarios/SCENARIOS.md', '# Scenarios\n\n## Driver Tree\n\n| Driver | Basis |\n|---|---|\n| Price | B-1 |\n\n## Derived Metrics\n\n| Metric | Value |\n|---|---|\n| M1 | 10 |\n\n## Scenario Matrix\n\n| Scenario | Revenue |\n|---|---|\n| Base | 100 |\n')
  const scenNoDerived = checkScenario(scenRun)
  assert.equal(scenNoDerived.ok, false)
  assert.match(scenNoDerived.errors.join('; '), /derived array|basis/i)

  // installSessionLink: ctx.get throws (returns null) + ctx.logger function handles pending trace on workingDirectory failure
  const handlers: Record<string, (session: unknown) => void> = {}
  const warnings: unknown[] = []
  let getCalls = 0
  const ctx = {
    get() {
      getCalls += 1
      if (getCalls === 1) throw new Error('unregistered')
      return { get() { throw new Error('wd unreadable') } }
    },
    logger: () => ({ warn: (p: unknown) => { warnings.push(p) } }),
    on(evt: string, fn: (session: unknown) => void) { handlers[evt] = fn; return () => {} },
  }
  installSessionLink(ctx as never)
  handlers['session/created']?.({ header: { id: 'sess-unreadable-1', cwd: scenRun } })
  handlers['session/created']?.({ get header() { throw new Error('bad session header') } })
  assert.ok(warnings.length >= 1, 'session-link emits pending warning when attempt throws')
})

// BUG-1005 regression
test('rotateRunIterationDirs rolls back all moved dirs when cpSync fails mid-directory', () => {
  const root = tempDir('bsim-bug1005-')
  const { runDir } = makeCase(root, 'rot')
  fs.mkdirSync(path.join(runDir, 'assessment'), { recursive: true })
  fs.mkdirSync(path.join(runDir, 'decisions'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'assessment/ASSESSMENT.md'), 'orig-assessment\n')
  fs.writeFileSync(path.join(runDir, 'decisions/DECISIONS.md'), 'orig-decisions\n')
  const tpl = path.join(root, 'tpl')
  fs.mkdirSync(path.join(tpl, 'assessment/ok'), { recursive: true })
  fs.mkdirSync(path.join(tpl, 'decisions/sub'), { recursive: true })
  fs.writeFileSync(path.join(tpl, 'assessment/ok/f.txt'), 'new-a\n')
  fs.writeFileSync(path.join(tpl, 'decisions/sub/a.txt'), 'new-d\n')
  const realCpSync = fs.cpSync
  const spy = vi.spyOn(fs, 'cpSync').mockImplementation((src, dst, opts) => {
    if (String(dst).endsWith('decisions')) {
      fs.mkdirSync(path.join(String(dst), 'sub'), { recursive: true })
      fs.writeFileSync(path.join(String(dst), 'sub/partial.txt'), 'half-written\n')
      throw new Error('simulated mid-directory copy failure')
    }
    realCpSync(src, dst, opts)
  })
  try {
    assert.throws(
      () => rotateRunIterationDirs(runDir, 0, ['assessment', 'decisions'], tpl),
      /simulated mid-directory copy failure|rotate/i,
    )
  } finally {
    spy.mockRestore()
  }
  assert.equal(fs.readFileSync(path.join(runDir, 'assessment/ASSESSMENT.md'), 'utf8'), 'orig-assessment\n')
  assert.equal(fs.readFileSync(path.join(runDir, 'decisions/DECISIONS.md'), 'utf8'), 'orig-decisions\n')
  assert.equal(fs.existsSync(path.join(runDir, 'history/iter-0')), false)
})
