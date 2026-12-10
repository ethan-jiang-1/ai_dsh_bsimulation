import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import zlib from 'node:zlib'
import crypto from 'node:crypto'
import { childSessionCandidates, listChildSubagents } from '../../../packages/bizsim-pack/src/lib/session-log.ts'
import { findWorkspaceSessions, traceFacts } from '../../../packages/bizsim-pack/src/lib/trace.ts'
import { diagnoseRun } from '../../../packages/bizsim-pack/src/lib/trajectory-diagnose.ts'
import { checkPev } from '../../../packages/bizsim-pack/src/lib/gates/pev.ts'
import { mutateState } from '../../../packages/bizsim-pack/src/lib/state.ts'
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.ts'
import { freshRun, withHome, writePevLane } from '../../helpers/run.ts'
import { BP, writeFile } from '../../helpers/paths.ts'

/** The parent's own durable record of a direct child (DSH's subagent/catalog event). */
function writeParentLog(groupDir: string, parentId: string, childIds: string[], { mode = 'one-shot' } = {}) {
  const dir = path.join(groupDir, parentId)
  fs.mkdirSync(dir, { recursive: true })
  const events = [
    { type: 'session', version: 4, id: parentId, cwd: '/tmp/ws' },
    ...childIds.map((childId, index) => ({
      type: 'subagent/catalog',
      data: { version: 0, childId, childCreatedAt: index + 1, mode, label: `child-${index + 1}` },
    })),
  ]
  fs.writeFileSync(path.join(dir, 'session.v4.jsonl'), `${events.map(event => JSON.stringify(event)).join('\n')}\n`, 'utf8')
}

function writeChildLog(groupDir: string, childId: string, { parentSession = 'session-lead-1', preset = 'validator' }: { parentSession?: string; preset?: string } = {}) {
  const dir = path.join(groupDir, childId)
  fs.mkdirSync(dir, { recursive: true })
  const events = [
    { type: 'session', version: 4, id: childId, cwd: '/tmp/ws', origin: 'subagent', parentSession, delegationDepth: 1, agentPreset: preset },
    { type: 'subagent/descriptor', data: { label: 'PEV-A validation iter-2', mode: 'one-shot' } },
  ]
  fs.writeFileSync(path.join(dir, 'session.v4.jsonl'), `${events.map(event => JSON.stringify(event)).join('\n')}\n`, 'utf8')
}

// The candidate set is the parent's catalog, so a candidate log is only read from
// its head: a log whose first frame is valid and whose remainder is not a zstd
// frame still yields its child, and a whole-file reader would reject it on that
// tail.
test('a candidate log is read from its head, not to its end', () => {
  const sessionsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-head-read-'))
  try {
    const groupDir = path.join(sessionsDir, '--workspace-group--')
    const childId = '77d549fe-2627-47ed-8c0f-bac0a694d251'
    writeParentLog(groupDir, 'session-lead-1', [childId])
    const childDir = path.join(groupDir, childId)
    fs.mkdirSync(childDir, { recursive: true })
    const head = `${[
      {
        type: 'session',
        version: 4,
        id: childId,
        cwd: '/tmp/ws',
        origin: 'subagent',
        parentSession: 'session-lead-1',
        delegationDepth: 1,
        agentPreset: 'validator',
      },
      { type: 'subagent/descriptor', seq: 1, data: { label: 'PEV-A validation iter-2', mode: 'continuable' } },
    ].map(event => JSON.stringify(event)).join('\n')}\n`
    const tail = Buffer.alloc(2 * 1024 * 1024, 0x7f)
    fs.writeFileSync(
      path.join(childDir, 'session.v4.jsonl.zstd'),
      Buffer.concat([zlib.zstdCompressSync(Buffer.from(head)), tail]),
    )

    assert.deepEqual(listChildSubagents('session-lead-1', { sessionsDir }), [
      { sessionId: childId, mode: 'continuable', role: 'PEV-A validation iter-2' },
    ])
  } finally {
    fs.rmSync(sessionsDir, { recursive: true, force: true })
  }
})

// A header frame can be larger than the row head. The reader grows its starting cap
// instead of reporting the candidate as unreadable, so a fat first frame is still a
// session rather than a hole in the listing.
test('a first frame larger than the row head is still read', () => {
  const sessionsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-head-grow-'))
  try {
    const groupDir = path.join(sessionsDir, '--workspace-group--')
    const childId = '1a2b3c4d-0000-4000-8000-000000000000'
    writeParentLog(groupDir, 'session-lead-1', [childId])
    const childDir = path.join(groupDir, childId)
    fs.mkdirSync(childDir, { recursive: true })
    const header = {
      type: 'session',
      version: 4,
      id: childId,
      cwd: '/tmp/ws',
      origin: 'subagent',
      parentSession: 'session-lead-1',
      agentPreset: 'critic',
      note: crypto.randomBytes(400 * 1024).toString('base64'),
    }
    const first = zlib.zstdCompressSync(Buffer.from(`${JSON.stringify(header)}\n`))
    assert.ok(first.length > 256 * 1024, `the fixture frame must exceed the row head (${first.length} bytes)`)
    fs.writeFileSync(path.join(childDir, 'session.v4.jsonl.zstd'), first)

    const children = listChildSubagents('session-lead-1', { sessionsDir })
    assert.equal(children.length, 1, 'a frame larger than the row head must still be parsed')
    assert.equal(children[0]!.sessionId, childId)
  } finally {
    fs.rmSync(sessionsDir, { recursive: true, force: true })
  }
})

// PERMANENT REGRESSION (2026-12-01): a home-wide fallback is gone. The parent
// catalogues one child; a matching sibling that the parent never catalogued and a
// matching child in another bucket must both stay out of the listing, because the
// candidate set is the parent's own record, not the home's contents.
test('a child outside the parent catalogue is not discovered', () => {
  const sessionsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-bounded-child-'))
  try {
    const groupDir = path.join(sessionsDir, '--workspace-group--')
    const otherGroup = path.join(sessionsDir, '--another-workspace--')
    const cataloguedId = '77d549fe-2627-47ed-8c0f-bac0a694d251'
    const siblingId = '88d549fe-2627-47ed-8c0f-bac0a694d252'
    const decoyId = '99d549fe-2627-47ed-8c0f-bac0a694d253'
    writeParentLog(groupDir, 'session-lead-1', [cataloguedId])
    writeChildLog(groupDir, cataloguedId)
    writeChildLog(groupDir, siblingId)
    writeChildLog(otherGroup, decoyId)

    const listed = () => listChildSubagents('session-lead-1', { sessionsDir })
    const expected = [{ sessionId: cataloguedId, mode: 'one-shot', role: 'PEV-A validation iter-2' }]
    if (process.getuid?.() !== 0) {
      // An unrelated bucket the old home-wide scan would have walked; a bounded
      // discovery never touches it, so its permissions cannot fail the listing.
      fs.chmodSync(otherGroup, 0o000)
      try {
        assert.deepEqual(listed(), expected)
      } finally {
        fs.chmodSync(otherGroup, 0o700)
      }
    } else {
      assert.deepEqual(listed(), expected)
    }
  } finally {
    fs.rmSync(sessionsDir, { recursive: true, force: true })
  }
})

// The catalog is resolved by id, not by bucket adjacency: a child that DSH put in
// another workspace bucket is still this parent's child when the parent says so.
test('a catalogued child outside the parent bucket is discovered by id', () => {
  const sessionsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-foreign-child-'))
  try {
    const groupDir = path.join(sessionsDir, '--workspace-group--')
    const otherGroup = path.join(sessionsDir, '--another-workspace--')
    const childId = '77d549fe-2627-47ed-8c0f-bac0a694d251'
    writeParentLog(groupDir, 'session-lead-1', [childId])
    writeChildLog(otherGroup, childId)

    assert.deepEqual(listChildSubagents('session-lead-1', { sessionsDir }), [
      { sessionId: childId, mode: 'one-shot', role: 'PEV-A validation iter-2' },
    ])
  } finally {
    fs.rmSync(sessionsDir, { recursive: true, force: true })
  }
})

// An external-only catalogue still means "this parent declares its children"; a
// local session with a matching header that the parent never catalogued is not one
// of them, so the bucket rule must not step in.
test('an external-only catalogue does not fall back to the bucket', () => {
  const sessionsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-external-catalog-'))
  try {
    const groupDir = path.join(sessionsDir, '--workspace-group--')
    const externalId = 'aa000000-0000-4000-8000-000000000001'
    const siblingId = '88d549fe-2627-47ed-8c0f-bac0a694d252'
    writeParentLog(groupDir, 'session-lead-1', [externalId], { mode: 'external' })
    writeChildLog(groupDir, siblingId)

    assert.deepEqual(listChildSubagents('session-lead-1', { sessionsDir }), [])
  } finally {
    fs.rmSync(sessionsDir, { recursive: true, force: true })
  }
})

// A parent outside this home has no account of its children here, and this home is
// not that case's history: discovery must return nothing without enumerating the
// candidates. A foreign `state.session_id` is the real trigger of BUG-335.
test('a parent outside this home discovers nothing', () => {
  const sessionsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-missing-parent-'))
  try {
    const groupDir = path.join(sessionsDir, '--workspace-group--')
    const childId = '77d549fe-2627-47ed-8c0f-bac0a694d251'
    writeChildLog(groupDir, childId)

    assert.deepEqual(listChildSubagents('session-lead-1', { sessionsDir }), [])
    assert.deepEqual(listChildSubagents('session-missing-9999', { sessionsDir }), [])
  } finally {
    fs.rmSync(sessionsDir, { recursive: true, force: true })
  }
})

test('findWorkspaceSessions filters other-run workspace sessions from head metadata without full decompression', () => {
  const runA = freshRun({ type: 'decision_review', slug: 'run-a' } as { type?: string })
  const workspace = path.dirname(path.dirname(runA))
  const runB = path.join(workspace, 'runs', 'case-run-b')
  initRun({ runDir: runB, bpPath: BP, runType: 'decision_review', question: 'Other?' })

  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-orphan-head-'))
  const groupDir = path.join(home, 'sessions', '--ws-bucket--')
  const ownId = 'session-own-run-a'
  const otherId = 'session-other-run-b'
  fs.mkdirSync(path.join(groupDir, ownId), { recursive: true })
  fs.writeFileSync(path.join(groupDir, ownId, 'session.v4.jsonl'), `${[
    { type: 'session', version: 4, id: ownId, cwd: workspace, agentPreset: 'lead' },
    { type: 'working-directory/change', data: { cwd: runA } },
    { type: 'turn/end' },
  ].map(e => JSON.stringify(e)).join('\n')}\n`, 'utf8')

  // Other-run session: valid first zstd frame carrying working-directory/change for runB,
  // followed by a 2 MiB corrupt tail. A head-only filter discards it without full decompression;
  // full summarizeSessionLog would fail with bad zstd framing and leak into includeUnreadable.
  fs.mkdirSync(path.join(groupDir, otherId), { recursive: true })
  const otherHead = `${[
    { type: 'session', version: 4, id: otherId, cwd: workspace, agentPreset: 'lead' },
    { type: 'working-directory/change', data: { cwd: runB } },
  ].map(e => JSON.stringify(e)).join('\n')}\n`
  const otherLog = path.join(groupDir, otherId, 'session.v4.jsonl.zstd')
  fs.writeFileSync(otherLog, Buffer.concat([zlib.zstdCompressSync(Buffer.from(otherHead)), Buffer.alloc(2 * 1024 * 1024, 0x7f)]))

  // Corrupt frame-2 workspace session: valid frame-1 header (cwd === workspace), corrupt frame 2
  // within head bytes. includeUnreadable: true must still attribute and return it with error.
  const corruptId = 'session-corrupt-frame2'
  fs.mkdirSync(path.join(groupDir, corruptId), { recursive: true })
  const corruptHead = `${JSON.stringify({ type: 'session', version: 4, id: corruptId, cwd: workspace, agentPreset: 'lead' })}\n`
  fs.writeFileSync(
    path.join(groupDir, corruptId, 'session.v4.jsonl.zstd'),
    Buffer.concat([zlib.zstdCompressSync(Buffer.from(corruptHead)), Buffer.from('corrupt-second-frame')]),
  )

  const origReadFileSync = fs.readFileSync
  let otherFullReads = 0
  fs.readFileSync = function wrappedReadFileSync(target: fs.PathOrFileDescriptor, ...rest: unknown[]) {
    if (String(target) === otherLog) otherFullReads += 1
    return Reflect.apply(origReadFileSync, fs, [target, ...rest]) as string | Buffer
  } as typeof fs.readFileSync
  try {
    const found = withHome(home, () => findWorkspaceSessions(runA, { includeUnreadable: true }))
    assert.equal(otherFullReads, 0, `other-run zstd log must not be fully read/decompressed (got ${otherFullReads})`)
    assert.deepEqual(found.map(s => s.id).sort(), [corruptId, ownId].sort(),
      'runA session and frame-2-corrupt workspace session should be returned under includeUnreadable: true, excluding other-run session')
    // A torn/corrupt tail is repaired (DSH reads the committed frames), so the
    // session is attributable without an error; a wholly unreadable log still
    // carries one (covered by the not-zstd case below).
    assert.equal(found.find(s => s.id === corruptId)?.error ?? null, null)
  } finally {
    fs.readFileSync = origReadFileSync
    fs.rmSync(home, { recursive: true, force: true })
  }
})

test('diagnoseRun discovers children strictly via v4 subagent/catalog without reading unrelated bucket sessions', () => {
  for (const mode of ['catalog', 'no-catalog', 'external-only']) {
    const runDir = freshRun({ type: 'decision_review' })
    const workspace = path.dirname(path.dirname(runDir))
    const leadId = `session-diag-${mode}-1`
    const childId = '44444444-1111-4111-8111-111111111111'
    const externalId = '44444444-2222-4222-8222-222222222222'
    const unrelatedId = 'session-unrelated-giant-1'
    mutateState(runDir, (draft) => { draft.session_id = leadId })

    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-diag-bound-'))
    const groupDir = path.join(home, 'sessions', '--ws-bucket--')
    fs.mkdirSync(path.join(groupDir, leadId), { recursive: true })
    const catalogEvents = mode === 'catalog'
      ? [{ type: 'subagent/catalog', data: { childId: ` ${childId} `, mode: 'one-shot', label: 'analyst' } }]
      : mode === 'external-only'
        ? [{ type: 'subagent/catalog', data: { childId: externalId, mode: 'external', label: 'ext-only' } }]
        : []
    const leadEvents = [
      { type: 'session', version: 4, id: leadId, cwd: workspace, agentPreset: 'lead' },
      { type: 'working-directory/change', data: { cwd: runDir } },
      ...catalogEvents,
      { type: 'turn/end' },
    ]
    fs.writeFileSync(path.join(groupDir, leadId, 'session.v4.jsonl'), `${leadEvents.map(e => JSON.stringify(e)).join('\n')}\n`, 'utf8')

    fs.mkdirSync(path.join(groupDir, childId), { recursive: true })
    fs.writeFileSync(path.join(groupDir, childId, 'session.v4.jsonl'), `${[
      { type: 'session', version: 4, id: childId, cwd: workspace, origin: 'subagent', parentSession: leadId, agentPreset: 'analyst' },
      { type: 'turn/end' },
    ].map(e => JSON.stringify(e)).join('\n')}\n`, 'utf8')

    if (mode === 'external-only') {
      fs.mkdirSync(path.join(groupDir, externalId), { recursive: true })
      fs.writeFileSync(path.join(groupDir, externalId, 'session.v4.jsonl'), `${[
        { type: 'session', version: 4, id: externalId, cwd: workspace, origin: 'subagent', parentSession: leadId, agentPreset: 'analyst' },
        { type: 'turn/end' },
      ].map(e => JSON.stringify(e)).join('\n')}\n`, 'utf8')
    }

    // Unrelated sibling in same bucket: valid zstd head frame + 2 MiB tail.
    fs.mkdirSync(path.join(groupDir, unrelatedId), { recursive: true })
    const unrelatedLog = path.join(groupDir, unrelatedId, 'session.v4.jsonl.zstd')
    const unrelatedHead = `${JSON.stringify({ type: 'session', version: 4, id: unrelatedId, cwd: workspace, agentPreset: 'lead' })}\n`
    fs.writeFileSync(unrelatedLog, Buffer.concat([zlib.zstdCompressSync(Buffer.from(unrelatedHead)), Buffer.alloc(2 * 1024 * 1024, 0x7f)]))

    const origReadFileSync = fs.readFileSync
    let unrelatedFullReads = 0
    fs.readFileSync = ((target: fs.PathOrFileDescriptor, ...rest: unknown[]) => {
      if (String(target) === unrelatedLog) unrelatedFullReads += 1
      return Reflect.apply(origReadFileSync, fs, [target, ...rest]) as string | Buffer
    }) as typeof fs.readFileSync
    try {
      const report = diagnoseRun(runDir, { home })
      assert.equal(unrelatedFullReads, 0,
        `mode=${mode}: unrelated sibling log must never be fully read/decompressed (got ${unrelatedFullReads})`)
      if (mode === 'catalog') {
        assert.ok(report.sessions.some(s => s.sessionId === childId),
          'mode=catalog: catalogued child session must be diagnosed')
      } else {
        assert.deepEqual(report.sessions.map(s => s.sessionId), [leadId],
          `mode=${mode}: without local catalog entries diagnoseRun must not fall back to bucket siblings`)
      }
    } finally {
      fs.readFileSync = origReadFileSync
      fs.rmSync(home, { recursive: true, force: true })
    }
  }
})

test('checkPev isolates unreadable Lead log without hiding failing lanes and scans Lead and child sessions once per run', () => {
  const runDir = freshRun({ type: 'decision_review' })
  const workspace = path.dirname(path.dirname(runDir))
  const leadId = 'session-pev-4lane-1'
  const valId = '55555555-1111-4111-8111-111111111111'
  mutateState(runDir, (draft) => {
    draft.phase = 'candidates'
    draft.status = 'draft_by_agent'
    draft.comparison_round = 1
    draft.session_id = leadId
  })
  writeFile(path.join(runDir, 'decisions/DECISIONS.md'), [
    '# Decisions (append-only)',
    '',
    '| decision_id | type | node | option | candidate_id | owner | status | note |',
    '|---|---|---|---|---|---|---|---|',
    '| DEC-001 | candidate_selection | reviewed | select | C1,C2,C3 | user | confirmed | compare 3 |',
    '',
  ].join('\n'))
  writePevLane(runDir, 'pev/a', 1, 'pass')
  writePevLane(runDir, 'candidates/C1/pev/c', 1, 'fail')
  writePevLane(runDir, 'candidates/C2/pev/c', 1, 'pass')
  writePevLane(runDir, 'candidates/C3/pev/c', 1, 'pass')

  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-pev-memo-'))
  const groupDir = path.join(home, 'sessions', '--ws--')
  const leadLog = path.join(groupDir, leadId, 'session.v4.jsonl.zstd')
  fs.mkdirSync(path.dirname(leadLog), { recursive: true })
  fs.mkdirSync(path.join(groupDir, valId), { recursive: true })
  fs.writeFileSync(path.join(groupDir, valId, 'session.v4.jsonl'), `${[
    { type: 'session', version: 4, id: valId, cwd: workspace, origin: 'subagent', parentSession: leadId, agentPreset: 'validator' },
    { type: 'working-directory/change', data: { cwd: runDir } },
    { type: 'assistant/message', data: { message: { content: [{ type: 'text', text: 'validated' }] } } },
    { type: 'turn/end' },
  ].map(e => JSON.stringify(e)).join('\n')}\n`, 'utf8')

  // 1. Corrupt zstd Lead log: checkPev must NOT crash and MUST still evaluate and report C1's fail verdict.
  fs.writeFileSync(leadLog, Buffer.from('not valid zstd bytes'))
  try {
    const broken = withHome(home, () => checkPev(runDir))
    assert.equal(broken.ok, false)
    assert.ok(broken.errors.some(e => /candidates\/C1\/pev\/c\/iter-1 validation_verdict is fail/.test(e)),
      `corrupt Lead log must not hide C1 fail verdict: ${JSON.stringify(broken.errors)}`)
    assert.ok(broken.errors.some(e => /lead session log unreadable/i.test(e)),
      `corrupt Lead log must report lead session log unreadable: ${JSON.stringify(broken.errors)}`)

    // 2. Healthy 4-lane Lead zstd log with tampering on C2: Lead log must be scanned once (<=2 reads incl. catalog),
    // and tampering on C2 must still be caught.
    const healthyLeadText = `${[
      { type: 'session', version: 4, id: leadId, cwd: workspace, agentPreset: 'lead' },
      { type: 'working-directory/change', data: { cwd: runDir } },
      { type: 'subagent/catalog', data: { childId: valId, mode: 'one-shot', label: 'validator' } },
      { type: 'tool/call', data: { name: 'write_file', input: { path: 'candidates/C2/pev/c/iter-1/VALIDATE.md', content: 'tampered' } } },
      { type: 'turn/end' },
    ].map(e => JSON.stringify(e)).join('\n')}\n`
    fs.writeFileSync(leadLog, zlib.zstdCompressSync(Buffer.from(healthyLeadText)))

    const origReadFileSync = fs.readFileSync
    let leadReads = 0
    fs.readFileSync = ((target: fs.PathOrFileDescriptor, ...rest: unknown[]) => {
      if (String(target) === leadLog) leadReads += 1
      return Reflect.apply(origReadFileSync, fs, [target, ...rest]) as string | Buffer
    }) as typeof fs.readFileSync
    try {
      const checked = withHome(home, () => checkPev(runDir))
      assert.ok(leadReads <= 2, `4-lane checkPev must cache Lead/child scans (expected <=2 Lead reads, got ${leadReads})`)
      assert.ok(checked.errors.some(e => /candidates\/C2\/pev\/c\/iter-1: Lead session directly modified VALIDATE\.md/.test(e)),
        `cached tampering scan must still catch C2 VALIDATE.md tampering: ${JSON.stringify(checked.errors)}`)
    } finally {
      fs.readFileSync = origReadFileSync
    }
  } finally {
    fs.rmSync(home, { recursive: true, force: true })
  }
})

test('v4 parent with no subagent/catalog does not scan workspace bucket and legacy v3 is unsupported', () => {
  const runDir = freshRun({ type: 'decision_review' })
  const workspace = path.dirname(path.dirname(runDir))
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-v4-nocat-'))
  const sessionsDir = path.join(home, 'sessions')
  const bucketDir = path.join(sessionsDir, '--shared-workspace--')
  const v4LeadId = 'session-v4-nocat-1'
  const corruptLeadId = 'session-v4-corrupt-1'
  const v3LeadId = 'session-v3-legacy-1'
  const v3ChildId = '66666666-1111-4111-8111-111111111111'
  const decoySubId = '66666666-2222-4222-8222-222222222222'
  fs.mkdirSync(path.join(bucketDir, v4LeadId), { recursive: true })
  fs.mkdirSync(path.join(bucketDir, corruptLeadId), { recursive: true })
  fs.mkdirSync(path.join(bucketDir, v3LeadId), { recursive: true })
  fs.mkdirSync(path.join(bucketDir, v3ChildId), { recursive: true })
  fs.mkdirSync(path.join(bucketDir, decoySubId), { recursive: true })

  // 1. DSH v4 parent with 0 subagent/catalog events (the common case when Lead spawned no children).
  const v4LeadLog = path.join(bucketDir, v4LeadId, 'session.v4.jsonl')
  fs.writeFileSync(v4LeadLog, `${[
    { type: 'session', version: 4, id: v4LeadId, cwd: workspace, agentPreset: 'lead' },
    { type: 'working-directory/change', data: { cwd: runDir } },
    { type: 'turn/end' },
  ].map(e => JSON.stringify(e)).join('\n')}\n`, 'utf8')

  // 2. Corrupt DSH v4 parent zstd log stays bounded without scanning siblings.
  fs.writeFileSync(path.join(bucketDir, corruptLeadId, 'session.v4.jsonl.zstd'), 'not-zstd')

  // Uncatalogued sibling with matching parentSession + 40 unrelated zstd siblings in the same workspace bucket.
  fs.writeFileSync(path.join(bucketDir, decoySubId, 'session.v4.jsonl'), `${[
    { type: 'session', version: 4, id: decoySubId, cwd: workspace, origin: 'subagent', parentSession: v4LeadId, delegationDepth: 1, agentPreset: 'analyst' },
    { type: 'working-directory/change', data: { cwd: runDir } },
    { type: 'turn/end' },
  ].map(e => JSON.stringify(e)).join('\n')}\n`, 'utf8')

  const siblingLogs = new Set([path.join(bucketDir, decoySubId, 'session.v4.jsonl')])
  for (let i = 0; i < 40; i += 1) {
    const id = `session-sibling-${String(i).padStart(3, '0')}`
    const dir = path.join(bucketDir, id)
    fs.mkdirSync(dir, { recursive: true })
    const log = path.join(dir, 'session.v4.jsonl.zstd')
    const head = `${JSON.stringify({ type: 'session', version: 4, id, cwd: workspace, agentPreset: 'lead' })}\n`
    fs.writeFileSync(log, zlib.zstdCompressSync(Buffer.from(head)))
    siblingLogs.add(log)
  }

  // 3. Retired legacy DSH v3 log is unsupported and never triggers a workspace-bucket scan.
  fs.writeFileSync(path.join(bucketDir, v3LeadId, 'session.v3.jsonl'), `${[
    { type: 'session', version: 3, id: v3LeadId, cwd: workspace, agentPreset: 'lead' },
    { type: 'working-directory/change', data: { cwd: runDir } },
    { type: 'turn/end' },
  ].map(e => JSON.stringify(e)).join('\n')}\n`, 'utf8')
  fs.writeFileSync(path.join(bucketDir, v3ChildId, 'session.v3.jsonl'), `${[
    { type: 'session', version: 3, id: v3ChildId, cwd: workspace, origin: 'subagent', parentSession: v3LeadId, delegationDepth: 1, agentPreset: 'validator' },
    { type: 'working-directory/change', data: { cwd: runDir } },
    { type: 'turn/end' },
  ].map(e => JSON.stringify(e)).join('\n')}\n`, 'utf8')
  siblingLogs.add(path.join(bucketDir, v3ChildId, 'session.v3.jsonl'))

  mutateState(runDir, (draft) => { draft.session_id = v4LeadId })

  const origOpenSync = fs.openSync
  const origReadFileSync = fs.readFileSync
  let siblingOpens = 0
  fs.openSync = ((target: fs.PathLike, ...rest: unknown[]) => {
    if (siblingLogs.has(String(target))) siblingOpens += 1
    return Reflect.apply(origOpenSync, fs, [target, ...rest]) as number
  })
  fs.readFileSync = ((target: fs.PathOrFileDescriptor, ...rest: unknown[]) => {
    if (siblingLogs.has(String(target))) siblingOpens += 1
    return Reflect.apply(origReadFileSync, fs, [target, ...rest]) as string | Buffer
  }) as typeof fs.readFileSync
  try {
    assert.deepEqual(childSessionCandidates(v4LeadId, { sessionsDir }), [],
      'v4 parent with no subagent/catalog must return empty candidates instead of enumerating workspace bucket')
    assert.deepEqual(childSessionCandidates(corruptLeadId, { sessionsDir }), [],
      'corrupt v4 parent log must stay bounded and return empty candidates')
    assert.deepEqual(childSessionCandidates(v3LeadId, { sessionsDir }), [],
      'unsupported legacy v3 parent must not fall back to workspace bucket')
    assert.deepEqual(listChildSubagents(v4LeadId, { sessionsDir }), [])
    assert.deepEqual(listChildSubagents(corruptLeadId, { sessionsDir }), [])
    assert.deepEqual(listChildSubagents(v3LeadId, { sessionsDir }), [])
    const facts = withHome(home, () => traceFacts(runDir))
    assert.deepEqual(facts.childSessions, [])
    const diag = diagnoseRun(runDir, { home })
    assert.deepEqual(diag.sessions.map(s => s.sessionId), [v4LeadId])
    mutateState(runDir, (draft) => { draft.session_id = v3LeadId })
    const v3Diag = diagnoseRun(runDir, { home })
    assert.deepEqual(v3Diag.sessions, [])
    assert.equal(siblingOpens, 0,
      `catalog-only child discovery must open 0 sibling logs in the workspace bucket (opened ${siblingOpens})`)
  } finally {
    fs.openSync = origOpenSync
    fs.readFileSync = origReadFileSync
    fs.rmSync(home, { recursive: true, force: true })
  }
})

test('findWorkspaceSessions keeps fs.readSync bytesRead bounded per large zstd log across N=10 and N=100', () => {
  const runDir = freshRun({ type: 'decision_review' })
  const workspace = path.dirname(path.dirname(runDir))
  const tailFrame = zlib.zstdCompressSync(crypto.randomBytes(1500 * 1024))
  const expectedPerLogCap = 256 * 1024 // META_HEAD_BYTES in session-log.mjs

  const measureScan = (decoyCount: number) => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), `bsim-read-scale-${decoyCount}-`))
    const bucketDir = path.join(home, 'sessions', '--shared-workspace--')
    const decoyLogs = new Set()
    let totalDecoyFileBytes = 0

    try {
      const targetId = `session-target-${decoyCount}`
      const targetDir = path.join(bucketDir, targetId)
      fs.mkdirSync(targetDir, { recursive: true })
      const targetHead = [
        { type: 'session', version: 4, id: targetId, cwd: workspace, agentPreset: 'lead' },
        { type: 'working-directory/change', data: { cwd: runDir } },
        { type: 'turn/end' },
      ].map(event => JSON.stringify(event)).join('\n') + '\n'
      fs.writeFileSync(path.join(targetDir, 'session.v4.jsonl.zstd'), zlib.zstdCompressSync(Buffer.from(targetHead)))

      for (let i = 0; i < decoyCount; i += 1) {
        const id = `session-decoy-${decoyCount}-${String(i).padStart(3, '0')}`
        const dir = path.join(bucketDir, id)
        fs.mkdirSync(dir, { recursive: true })
        const logPath = path.join(dir, 'session.v4.jsonl.zstd')
        const headFrame = zlib.zstdCompressSync(Buffer.from(
          `${[
            { type: 'session', version: 4, id, cwd: `/tmp/unrelated-workspace-${i}` },
            { type: 'turn/end' },
          ].map(event => JSON.stringify(event)).join('\n')}\n`,
        ))
        const payload = Buffer.concat([headFrame, tailFrame])
        fs.writeFileSync(logPath, payload)
        decoyLogs.add(logPath)
        totalDecoyFileBytes += payload.length
      }

      const fdToPath = new Map()
      let decoyBytesRead = 0
      let decoyFileReadSyncCalls = 0
      const origOpenSync = fs.openSync
      const origCloseSync = fs.closeSync
      const origReadSync = fs.readSync
      const origReadFileSync = fs.readFileSync

      fs.openSync = ((target: fs.PathLike, ...rest: unknown[]) => {
        const fd = Reflect.apply(origOpenSync, fs, [target, ...rest]) as number
        if (decoyLogs.has(String(target))) fdToPath.set(fd, String(target))
        return fd
      })
      fs.closeSync = ((fd: number) => {
        fdToPath.delete(fd)
        Reflect.apply(origCloseSync, fs, [fd])
      })
      fs.readSync = ((fd: number, ...rest: unknown[]) => {
        const read = Reflect.apply(origReadSync, fs, [fd, ...rest]) as number
        if (fdToPath.has(fd)) decoyBytesRead += read
        return read
      })
      fs.readFileSync = ((target: fs.PathOrFileDescriptor, ...rest: unknown[]) => {
        if (decoyLogs.has(String(target))) decoyFileReadSyncCalls += 1
        return Reflect.apply(origReadFileSync, fs, [target, ...rest]) as string | Buffer
      }) as typeof fs.readFileSync

      try {
        const matches = withHome(home, () => findWorkspaceSessions(runDir))
        assert.deepEqual(matches.map(item => item.id), [targetId])
      } finally {
        fs.openSync = origOpenSync
        fs.closeSync = origCloseSync
        fs.readSync = origReadSync
        fs.readFileSync = origReadFileSync
      }

      return { decoyFileReadSyncCalls, decoyBytesRead, totalDecoyFileBytes, perLogBytes: decoyBytesRead / decoyCount }
    } finally {
      fs.rmSync(home, { recursive: true, force: true })
    }
  }

  const small = measureScan(10)
  const large = measureScan(100)
  assert.equal(small.decoyFileReadSyncCalls, 0, 'must not call readFileSync on decoy zstd logs')
  assert.equal(large.decoyFileReadSyncCalls, 0, 'must not call readFileSync on decoy zstd logs')
  assert.ok(small.perLogBytes <= expectedPerLogCap, `N=10 per-log bytesRead ${small.perLogBytes} exceeded cap ${expectedPerLogCap}`)
  assert.ok(large.perLogBytes <= expectedPerLogCap, `N=100 per-log bytesRead ${large.perLogBytes} exceeded cap ${expectedPerLogCap}`)
  assert.ok(large.decoyBytesRead < large.totalDecoyFileBytes * 0.25,
    `N=100 must skip trailing zstd frames (read=${large.decoyBytesRead} vs fileBytes=${large.totalDecoyFileBytes})`)
  assert.ok(Math.abs(large.perLogBytes - small.perLogBytes) <= 4096,
    `per-log read budget must stay O(1) across N=10 (${small.perLogBytes}) and N=100 (${large.perLogBytes})`)
})
