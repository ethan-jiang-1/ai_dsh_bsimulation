import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { runGate } from '../../../packages/bizsim-pack/src/lib/check.ts'
import { errorMessage } from '../../../checks/gates/lib.ts'
import { parseDocument, tableRows } from '../../../packages/bizsim-pack/src/lib/document.ts'
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.ts'
import { appendDecision } from '../../../packages/bizsim-pack/src/lib/ledger.ts'
import { assertCaseTarget } from '../../../packages/bizsim-pack/src/lib/paths.ts'
import { appendPresentReceipt } from '../../../packages/bizsim-pack/src/lib/present-receipt.ts'
import { publishRun } from '../../../packages/bizsim-pack/src/lib/publish.ts'
import { writeBrief } from '../../../packages/bizsim-pack/src/lib/brief-render.ts'
import { mutateState } from '../../../packages/bizsim-pack/src/lib/state.ts'
import { attachSession } from '../../../packages/bizsim-pack/src/lib/trace.ts'
import { briefBlock } from '../../helpers/brief.ts'
import { BP, at } from '../../helpers/paths.ts'
import { confirmFrame, freshRun, withHome, writeAssessment, writeBasis, writeFinal, writePanel, writeScenarios } from '../../helpers/run.ts'
import { ensureBrief } from '../../helpers/brief.ts'

/**
 * The grammar corpus runs every document through the real gate (`runGate`) and
 * every runtime case through the real entry (`publishRun`, `writeBrief`,
 * `assertCaseTarget`). A fixture is a document plus one directive line:
 * `<!-- corpus: gate=<gate> target=<case file> expect=<Gnn|pass> [match="<re>"] [bug=BUG-nnn] -->`.
 */
const DIR = at('tests/fixtures/grammar')
const DIRECTIVE = /^<!--\s*corpus:\s*(.*?)\s*-->/
const GATES = ['frame', 'basis', 'assessment', 'panel', 'final']
const SESSION = 'session-corpus-0001'

interface CorpusAttrs {
  gate: string
  target: string
  expect: string
  match: string
  bug: string
  [key: string]: string
}

interface CorpusDocument {
  file: string
  name: string
  attrs: CorpusAttrs
  text: string
}

function attrs(line: string | undefined): CorpusAttrs {
  const out: CorpusAttrs = { gate: '', target: '', expect: '', match: '', bug: '' }
  for (const [, key, value] of (line ?? '').matchAll(/(\w+)=("[^"]*"|\S+)/g)) {
    if (key === undefined || value === undefined) continue
    out[key] = value.replace(/^"|"$/g, '')
  }
  return out
}

function files(dir: string, ext: string) {
  if (!fs.existsSync(dir)) return []
  return fs.readdirSync(dir).filter(name => name.endsWith(ext)).sort().map(name => path.join(dir, name))
}

function documents(kind: string): CorpusDocument[] {
  return GATES.flatMap(gate => files(path.join(DIR, gate, kind), '.md')).map((file) => {
    const text = fs.readFileSync(file, 'utf8')
    const match = text.match(DIRECTIVE)
    assert.ok(match, `${path.basename(file)}: missing <!-- corpus: ... --> directive`)
    return { file, name: path.basename(file), attrs: attrs(match[1]), text: text.slice(match[0].length).replace(/^\n/, '') }
  })
}

/** The corpus register keeps an inline-code pipe as one table cell. */
test('table cells keep a pipe inside inline code', () => {
  const text = fs.readFileSync(path.join(DIR, 'assessment/valid/register.md'), 'utf8')
  const body = text.replace(DIRECTIVE, '').replace(/^\n/, '')
  const doc = parseDocument(body)
  assert.deepEqual(doc.documentTableIssues, [])
  const row = tableRows(doc).find(({ cells }) => cells[0] === 'D-002')
  assert.ok(row, 'the inline-code row is read')
  assert.equal(row.cells.length, 9, 'the span must not add a cell')
  assert.equal(row.cells[1], 'Basis covers `basis|sources`')
})

test('an inline-code comment close stays inside the comment', () => {
  const run = baseline('basis')
  const file = path.join(run, 'basis/BASIS.md')
  const text = fs.readFileSync(file, 'utf8')
  const start = text.indexOf('## Basis Items')
  assert.ok(start >= 0, 'the valid basis has the table heading')
  const next = text.indexOf('\n## ', start + 3)
  const stop = next < 0 ? text.length : next
  const wrapped = `<!--\n\`-->\`\n${text.slice(start, stop)}-->\n${text.slice(stop)}`
  fs.writeFileSync(file, text.slice(0, start) + wrapped, 'utf8')
  const result = runGate(run, 'basis')
  assert.equal(result.ok, false, 'a commented table must not satisfy the gate')
  assert.match(result.errors.join('; '), /Basis Items|table/)
})

test('an unclosed span does not hide a comment close', () => {
  const run = baseline('basis')
  const file = path.join(run, 'basis/BASIS.md')
  const text = fs.readFileSync(file, 'utf8')
  fs.writeFileSync(file, `<!--\n\`unclosed\n-->\n${text}`, 'utf8')
  const result = runGate(run, 'basis')
  assert.equal(result.ok, true, 'the comment closes at the literal --> and the basis remains visible')
})

/**
 * Build one valid baseline run per gate once per process and clone it into a
 * fresh isolated temp directory for every corpus document.
 */
const baselineCache = new Map<string, string>()
let baselineCleanupRegistered = false

function registerBaselineCleanup() {
  if (baselineCleanupRegistered) return
  baselineCleanupRegistered = true
  process.once('exit', () => {
    for (const root of baselineCache.values()) {
      try { fs.rmSync(root, { recursive: true, force: true }) } catch { /* best-effort tmp cleanup */ }
    }
    baselineCache.clear()
  })
}

function baseline(gate: string): string {
  let templateRoot = baselineCache.get(gate)
  if (!templateRoot || !fs.existsSync(templateRoot)) {
    const run = freshRun()
    if (gate === 'frame') confirmFrame(run)
    if (gate === 'basis') writeBasis(run)
    if (gate === 'assessment') {
      writeBasis(run)
      writeScenarios(run)
      writeAssessment(run)
    }
    if (gate === 'panel') {
      writeBasis(run)
      writePanel(run)
    }
    if (gate === 'final') {
      mutateState(run, (state) => { state.phase = 'reviewed' })
      writeBasis(run)
      ensureBrief(run)
      appendDecision(run, { type: 'candidate_disposition', option: 'adopt', owner: 'operator' })
      writeFinal(run)
    }
    templateRoot = path.dirname(path.dirname(path.dirname(run)))
    baselineCache.set(gate, templateRoot)
    registerBaselineCleanup()
  }
  const freshRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-corpus-'))
  fs.cpSync(templateRoot, freshRoot, { recursive: true })
  return path.join(freshRoot, 'project', 'runs', 'case-run')
}

function place(run: string, doc: CorpusDocument) {
  const runId = (JSON.parse(fs.readFileSync(path.join(run, 'state.json'), 'utf8')) as { run_id?: string }).run_id
  let text = doc.text.replaceAll('{{RUN_ID}}', runId ?? '')
  text = text.includes('{{BRIEF_REGION}}') ? text.replace('{{BRIEF_REGION}}', briefBlock(run)) : text
  fs.writeFileSync(path.join(run, doc.attrs.target), text, 'utf8')
}

test('every valid document passes its real gate', () => {
  const valid = documents('valid')
  assert.ok(valid.length >= GATES.length, 'the corpus needs a valid baseline for every gate')
  const gateRuns = new Map<string, string>()
  for (const doc of valid) {
    let run = gateRuns.get(doc.attrs.gate)
    if (!run) {
      run = baseline(doc.attrs.gate)
      gateRuns.set(doc.attrs.gate, run)
    }
    const target = path.join(run, doc.attrs.target)
    const existed = fs.existsSync(target)
    const original = existed ? fs.readFileSync(target, 'utf8') : null
    try {
      place(run, doc)
      const result = runGate(run, doc.attrs.gate)
      assert.equal(result.ok, true, `${doc.name}: ${result.errors.join('; ')}`)
    } finally {
      if (existed) fs.writeFileSync(target, original ?? '', 'utf8')
      else fs.rmSync(target, { force: true })
    }
  }
})

test('every invalid document fails its real gate with the rule id it declares', () => {
  const problems = []
  const gateRuns = new Map<string, string>()
  for (const doc of documents('invalid')) {
    let run = gateRuns.get(doc.attrs.gate)
    if (!run) {
      run = baseline(doc.attrs.gate)
      gateRuns.set(doc.attrs.gate, run)
    }
    const target = path.join(run, doc.attrs.target)
    const existed = fs.existsSync(target)
    const original = existed ? fs.readFileSync(target, 'utf8') : null
    try {
      place(run, doc)
      const result = runGate(run, doc.attrs.gate)
      const errors = result.errors.join('; ')
      // G9 is a non-structure rule: the fenced or prose construct never satisfies
      // the read, so the gate names what is missing instead of throwing a G-id.
      const expected = doc.attrs.expect === 'G9' ? new RegExp(doc.attrs.match ?? '.') : new RegExp(`\\b${doc.attrs.expect}\\b`)
      if (result.ok) problems.push(`${doc.name}: the gate accepted an invalid document`)
      else if (!expected.test(errors)) problems.push(`${doc.name}: expected ${expected}, got: ${errors}`)
    } finally {
      if (existed) fs.writeFileSync(target, original ?? '', 'utf8')
      else fs.rmSync(target, { force: true })
    }
  }
  assert.deepEqual(problems, [])
})

/** A closed run linked to a session, as `publish` expects (cloned from a single cached template). */
function closedRun() {
  let templateRoot = baselineCache.get('__closed__')
  if (!templateRoot || !fs.existsSync(templateRoot)) {
    templateRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-corpus-publish-tpl-'))
    const runDir = path.join(templateRoot, 'run')
    initRun({ runDir, bpPath: BP, runType: 'quick_review' })
    mutateState(runDir, (state) => {
      state.phase = 'closed'
      state.status = 'closed_unpublished'
    })
    fs.writeFileSync(path.join(runDir, 'deliverables/FINAL.md'), '# FINAL\n\nbody\n', 'utf8')
    withHome(undefined, () => attachSession(runDir, SESSION))
    baselineCache.set('__closed__', templateRoot)
    registerBaselineCleanup()
  }
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-corpus-publish-'))
  fs.cpSync(templateRoot, root, { recursive: true })
  return { root, runDir: path.join(root, 'run'), other: path.join(root, 'other-workspace'), missing: path.join(root, 'missing-outside') }
}

interface CorpusScope {
  root?: string
  runDir?: string
  other?: string
  missing?: string
  runs?: string
}

function resolveRef(value: unknown, scope: CorpusScope): string {
  return String(value)
    .replaceAll('$OTHER', scope.other ?? '')
    .replaceAll('$MISSING', scope.missing ?? '')
    .replaceAll('$RUNS', scope.runs ?? '')
}

interface RuntimeFixture {
  kind: string
  expect?: string
  bug?: string
  path?: string
  fault?: string
  symlinks?: Array<{ name: string; target: string }>
  receipts?: Array<{ path: string }>
  log?: Array<{ seq: number; path: string }>
}

function runPublish(fixture: RuntimeFixture): string | null {
  const scope = closedRun()
  fs.mkdirSync(path.join(scope.other, 'deliverables'), { recursive: true })
  fs.writeFileSync(path.join(scope.other, 'deliverables/FINAL.md'), '# FINAL\n\nother\n', 'utf8')
  for (const link of fixture.symlinks ?? []) {
    fs.symlinkSync(resolveRef(link.target, scope), path.join(scope.runDir, link.name))
  }
  (fixture.receipts ?? []).forEach((row, index) => {
    appendPresentReceipt(scope.runDir, { schema: 1, session_id: SESSION, seq: index + 1, path: resolveRef(row.path, scope) } as never)
  })
  let home: string | undefined
  if (fixture.log) {
    home = path.join(scope.root, 'home')
    const dir = path.join(home, 'sessions', '--corpus--', SESSION)
    fs.mkdirSync(dir, { recursive: true })
    const events = fixture.log.map(event => ({
      seq: event.seq,
      type: 'deliverables/presented',
      data: { files: [{ path: resolveRef(event.path, scope), description: 'brief' }] },
    }))
    fs.writeFileSync(path.join(dir, 'session.v4.jsonl'), `${events.map(event => JSON.stringify(event)).join('\n')}\n`, 'utf8')
  }
  try {
    withHome(home, () => publishRun(scope.runDir))
  } catch (error) {
    return errorMessage(error)
  }
  return null
}

function runCaseTarget(fixture: RuntimeFixture): string | null {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-corpus-case-'))
  const runs = path.join(root, 'runs')
  fs.mkdirSync(path.join(runs, 'case-x'), { recursive: true })
  try {
    assertCaseTarget(resolveRef(fixture.path, { runs }))
  } catch (error) {
    return errorMessage(error)
  }
  return null
}

function runBriefWrite(fixture: RuntimeFixture): string | null {
  let templateRoot = baselineCache.get('__brief_write__')
  if (!templateRoot || !fs.existsSync(templateRoot)) {
    const seeded = freshRun()
    writeBasis(seeded)
    writeScenarios(seeded)
    writeAssessment(seeded)
    writeFinal(seeded)
    // Make the rendered block differ from the current document so a skipped
    // rollback is observable (the G20 fixture injects a failed second rename).
    const decisionFile = path.join(seeded, 'assessment/DECISION.json')
    const brief = JSON.parse(fs.readFileSync(decisionFile, 'utf8')) as { call: { owner?: string } }
    brief.call.owner = 'corpus-owner'
    fs.writeFileSync(decisionFile, `${JSON.stringify(brief, null, 2)}\n`, 'utf8')
    templateRoot = path.dirname(path.dirname(path.dirname(seeded)))
    baselineCache.set('__brief_write__', templateRoot)
    registerBaselineCleanup()
  }
  const freshRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-corpus-brief-'))
  fs.cpSync(templateRoot, freshRoot, { recursive: true })
  const run = path.join(freshRoot, 'project', 'runs', 'case-run')
  const assessment = path.join(run, 'assessment/ASSESSMENT.md')
  const before = fs.readFileSync(assessment, 'utf8')
  let deps: { readonly rename?: (from: fs.PathLike, to: fs.PathLike) => unknown } = {}
  if (fixture.fault === 'rename') {
    let calls = 0
    deps = { rename(from, to) { calls += 1; if (calls === 2) throw new Error('injected rename failure');  fs.renameSync(from, to) } }
  }
  if (fixture.fault === 'symlink') {
    const outside = path.join(path.dirname(run), 'outside-assessment.md')
    fs.copyFileSync(assessment, outside)
    fs.rmSync(assessment)
    fs.symlinkSync(outside, assessment)
  }
  const result = writeBrief(run, deps)
  if (result.ok) return null
  if (fixture.fault === 'rename') assert.equal(fs.readFileSync(assessment, 'utf8'), before, 'a failed commit must restore the previous document')
  return result.errors.join('; ')
}

const RUNTIME: Record<string, (fixture: RuntimeFixture) => string | null> = { publish: runPublish, 'case-target': runCaseTarget, 'brief-write': runBriefWrite }

function runtimeFixtures() {
  return files(path.join(DIR, 'runtime/invalid'), '.json').map(file => ({
    name: path.basename(file),
    fixture: JSON.parse(fs.readFileSync(file, 'utf8')) as RuntimeFixture,
  }))
}

test('every runtime fixture fails its real entry with the rule id it declares', () => {
  for (const { name, fixture } of runtimeFixtures()) {
    const message = RUNTIME[fixture.kind]?.(fixture) ?? null
    assert.notEqual(message, null, `${name}: the entry accepted an invalid case`)
    assert.match(message ?? '', new RegExp(`\\b${fixture.expect}\\b`), `${name}: ${message}`)
  }
})

test('the corpus covers at least four gates, the rule ids, and the seven BUG symptoms', () => {
  const invalid = documents('invalid')
  const runtime = runtimeFixtures()
  const perGate = new Map<string, number>()
  for (const doc of invalid) perGate.set(doc.attrs.gate, (perGate.get(doc.attrs.gate) ?? 0) + 1)
  assert.ok(perGate.size >= 4, 'the corpus needs at least four gates')
  for (const [gate, count] of perGate) assert.ok(count >= 6, `${gate} has ${count} invalid documents; needs at least six`)
  assert.ok(invalid.length + runtime.length >= 24, 'the corpus needs at least 24 invalid documents')
  const rules = new Set([...invalid.map(doc => doc.attrs.expect), ...runtime.map(entry => entry.fixture.expect)])
  for (const rule of ['G4', 'G8', 'G9', 'G11', 'G12', 'G13', 'G15', 'G16', 'G17', 'G18', 'G20']) {
    assert.ok(rules.has(rule), `the corpus has no document for ${rule}`)
  }
  const bugs = new Set([...invalid.map(doc => doc.attrs.bug), ...runtime.map(entry => entry.fixture.bug)].filter(Boolean))
  for (const bug of ['BUG-068', 'BUG-069', 'BUG-070', 'BUG-071', 'BUG-072', 'BUG-073', 'BUG-074']) {
    assert.ok(bugs.has(bug), `the corpus has no fixture for ${bug}`)
  }
})

test('HTML comments cannot satisfy required content', () => {
  const doc = documents('valid').find(entry => entry.attrs.gate === 'basis')
  assert.ok(doc, 'the corpus carries a valid basis document')
  const run = baseline('basis')
  const commented = doc.text.replace(
    /(## Basis Items\n\n)((?:\|[^\n]*\n)+)/,
    (_, head, table) => `${head}<!--\n${table}-->\n`,
  )
  assert.notEqual(commented, doc.text, 'the fixture carries the Basis Items table')
  fs.writeFileSync(path.join(run, doc.attrs.target), commented, 'utf8')
  const result = runGate(run, 'basis')
  assert.equal(result.ok, false, 'a commented table satisfied the basis gate')
})

