/**
 * Human pairwise blind A/B export bundle, leak scanner, external answer key,
 * and tamper-evident verdict lock for `probes/eval/`.
 *
 * Phase 1 intentionally ships NO LLM Judge (R-054): this module produces
 * anonymized, reproducible review packets for human pairwise judgment while
 * keeping arm identity and the answer key strictly outside the reviewer bundle.
 */
import { createHash, randomBytes } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { formatScalar } from '../../checks/gates/lib.ts'
import { isRecord } from '../../packages/bizsim-pack/src/lib/value.ts'
import { manifestParityErrors } from './stats.ts'

/** Valid anonymized side slots shown to a human reviewer. */
export type BlindSlot = 'slot_a' | 'slot_b'

/** Valid pairwise reviewer choice. */
export type BlindWinner = BlindSlot | 'tie'

/** Internal arm identifier stored only inside the external answer key and lock. */
export type BlindArmId = 'a' | 'b'

/** Minimal anonymized trial payload retained for human pairwise review. */
export interface BlindTrialView {
  readonly trial: number
  readonly passed: boolean | null
  readonly firstAttemptPass: boolean | null
  readonly crashed: boolean
  readonly rc: number | null
  readonly mb: number | null
  readonly failureClass: string | null
  readonly specErrors: readonly string[]
  readonly gateErrors: readonly string[]
  readonly unverifiedCitations: readonly string[]
  readonly answer?: string
  readonly summary?: string
}

/** Anonymized per-side record inside one blind pair. */
export interface BlindSlotView {
  readonly slot: BlindSlot
  readonly n: number | null
  readonly passedCount: number | null
  readonly passedAll: boolean | null
  readonly finalPassRate: number | null
  readonly firstAttemptRate: number | null
  readonly rcMean: number | null
  readonly mbMax: number | null
  readonly minefieldHits: number | null
  readonly stability: string | null
  readonly outcomePattern: string | null
  readonly primaryLimiter: string | null
  readonly trials: readonly BlindTrialView[]
}

/** One anonymized pair entry written to `blind-bundle.json`. */
export interface BlindPairEntry {
  readonly pairId: string
  readonly category: string | null
  readonly severity: string | null
  readonly slot_a: BlindSlotView
  readonly slot_b: BlindSlotView
}

/** Candidate-visible blind review bundle (`blind-bundle.json`). */
export interface BlindBundle {
  readonly schema: 1
  readonly bundleId: string
  readonly pairCount: number
  readonly instructions: string
  readonly pairs: readonly BlindPairEntry[]
}

/** Per-pair identity mapping stored strictly outside the reviewer bundle. */
export interface BlindAnswerKeyPair {
  readonly pairId: string
  readonly caseId: string
  readonly slot_a: BlindArmId
  readonly slot_b: BlindArmId
}

/** External arm descriptor stored strictly inside `answer-key.json`. */
export interface BlindArmMeta {
  readonly label: string
  readonly variant: string | null
  readonly packName: string | null
  readonly packVersion: string | null
  readonly packDigest: string | null
  readonly packDir: string | null
  readonly ablate: readonly string[]
  readonly gitSha: string | null
  readonly sourcePath: string | null
}

/** External answer key (mode `0600`, placed outside `<blind-out>/`). */
export interface BlindAnswerKey {
  readonly schema: 1
  readonly bundleId: string
  readonly bundleSha256: string
  readonly seed: number
  readonly createdAt: string
  readonly arms: {
    readonly a: BlindArmMeta
    readonly b: BlindArmMeta
  }
  readonly pairs: readonly BlindAnswerKeyPair[]
}

/** One leak detected by `scanBlindBundleForLeaks`. */
export interface BlindLeakFinding {
  readonly file: string
  readonly kind: 'arm-label' | 'forbidden-token' | 'version' | 'digest' | 'path'
  readonly match: string
}

/** Result of scanning candidate-visible blind bundle files for leaks. */
export interface BlindLeakScanResult {
  readonly ok: boolean
  readonly leaks: readonly BlindLeakFinding[]
}

/** Input verdict row supplied by a human reviewer. */
export interface BlindVerdictInput {
  readonly pairId: string
  readonly winner: BlindWinner
  readonly rationale?: string | undefined
}

/** Resolved verdict row recorded inside `blind-verdicts.lock.json`. */
export interface BlindVerdictLockRow {
  readonly pairId: string
  readonly winner: BlindWinner
  readonly resolvedWinner: BlindArmId | 'tie'
  readonly rationale: string | null
}

/** Immutable tamper-evident verdict lock file. */
export interface BlindVerdictLock {
  readonly schema: 1
  readonly bundleId: string
  readonly bundleSha256: string
  readonly keySha256: string
  readonly reviewer: string
  readonly lockedAt: string
  readonly tally: {
    readonly slotA: number
    readonly slotB: number
    readonly armA: number
    readonly armB: number
    readonly tie: number
  }
  readonly verdicts: readonly BlindVerdictLockRow[]
  readonly lockDigest: string
}

/** Options for pure in-memory blind A/B artifact construction. */
export interface BuildBlindAbOptions {
  readonly armA: unknown
  readonly armB: unknown
  readonly seed?: number | undefined
  readonly armALabel?: string | undefined
  readonly armBLabel?: string | undefined
  readonly armASourcePath?: string | undefined
  readonly armBSourcePath?: string | undefined
}

/** Built blind A/B artifacts before disk persistence. */
export interface BuiltBlindAbArtifacts {
  readonly bundle: BlindBundle
  readonly bundleJson: string
  readonly bundleSha256: string
  readonly readme: string
  readonly pairDocs: Readonly<Record<string, string>>
  readonly answerKey: BlindAnswerKey
  readonly scan: BlindLeakScanResult
}

/** Options for exporting a blind A/B bundle to disk. */
export interface ExportBlindAbOptions {
  readonly basePath: string
  readonly candPath: string
  readonly blindOut: string
  readonly keyOut?: string | undefined
  readonly seed?: number | undefined
}

/** Paths and summary written by `exportBlindAbBundle`. */
export interface ExportBlindAbResult {
  readonly bundleId: string
  readonly blindOut: string
  readonly bundlePath: string
  readonly readmePath: string
  readonly keyOut: string
  readonly pairCount: number
  readonly seed: number
  readonly bundleSha256: string
}

/** Options for locking human pairwise blind verdicts. */
export interface RecordBlindVerdictOptions {
  readonly bundlePath: string
  readonly keyPath: string
  readonly lockPath: string
  readonly reviewer: string
  readonly verdicts: readonly BlindVerdictInput[]
}

/** Options for verifying an existing blind verdict lock. */
export interface VerifyBlindVerdictLockOptions {
  readonly lockPath: string
  readonly bundlePath: string
  readonly keyPath: string
}

const ARM_LABEL_LEAK_RE = /(?:^|[^a-z0-9])(baseline|candidate|cand|arm[-_ ]?[ab])(?=[^a-z0-9]|$)/gi
const BASE_ARM_LEAK_RE = new RegExp(
  '(?:^|[^a-z0-9])(base)'
  + '(?!(?:_(?:case|margin|rate|price|cost|value|plan|revenue|cash|runway|metric|period|year|month|quarter))(?=$|[^a-z0-9]))'
  + '(?=[^a-z0-9]|$)',
  'gi',
)
const VERSION_LEAK_RE = /(?<![0-9.])v?\d+\.\d+\.\d+(?:[-+][0-9a-z.-]+)?(?![0-9]|\.\d)/gi
const DIGEST_LEAK_RE = /(?:^|[^a-z0-9])([0-9a-f]{40}|[0-9a-f]{64})(?=[^a-z0-9]|$)/gi
const PATH_LEAK_RE = new RegExp(
  '(?:packages[/\\\\]+bizsim-pack|runtime[/\\\\]+evals|vendor[/\\\\]+dsh'
  + '|\\/(?:Users|home|tmp|opt|var|private)\\/|(?<![a-z0-9])[a-z]:[/\\\\])',
  'gi',
)
const GENERIC_DIR_BASENAMES = new Set(['report', 'pack', 'dist', 'lib', 'src', 'out', 'tmp', 'work', 'eval', 'evals', 'bundle', 'first', 'second'])

function sha256Hex(value: string | Buffer): string {
  return createHash('sha256').update(value).digest('hex')
}

function escapeRegExp(literal: string): string {
  return literal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  if (Array.isArray(value)) return `[${value.map(item => canonicalJson(item)).join(',')}]`
  const rec = value as Record<string, unknown>
  const keys = Object.keys(rec).sort()
  return `{${keys.map(key => `${JSON.stringify(key)}:${canonicalJson(rec[key])}`).join(',')}}`
}

/** Seeded deterministic Mulberry32 PRNG derived from SHA-256 of `(seed, label)`. */
function createSeededRng(seed: number, label: string): () => number {
  let state = createHash('sha256').update(`${seed}:${label}`).digest().readUInt32BE(0)
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function nullableString(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed === '' ? null : trimmed
}

function nullableNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function nullableBoolean(value: unknown): boolean | null {
  return typeof value === 'boolean' ? value : null
}

function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value
    .filter((item): item is string => typeof item === 'string')
    .map(item => item.trim())
    .filter(Boolean)
}

function isPathInside(parentDir: string, candidatePath: string): boolean {
  const rel = path.relative(path.resolve(parentDir), path.resolve(candidatePath))
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel))
}

function assertOutsideBundleDir(bundleDir: string, targetPath: string, label: string): void {
  if (isPathInside(bundleDir, targetPath)) {
    throw new Error(`${label} (${path.resolve(targetPath)}) must be stored outside the reviewer bundle directory (${path.resolve(bundleDir)})`)
  }
}

interface ParsedBlindInput {
  readonly manifest: Record<string, unknown> | undefined
  readonly cases: ReadonlyMap<string, Record<string, unknown>>
}

function parseBlindReport(value: unknown, sideLabel: string): ParsedBlindInput {
  if (!isRecord(value)) throw new Error(`${sideLabel}: report must be a JSON object`)
  if (value.manifest !== undefined && !isRecord(value.manifest)) {
    throw new Error(`${sideLabel}: report.manifest must be a JSON object`)
  }
  if (!Array.isArray(value.cases) || value.cases.length === 0) {
    throw new Error(`${sideLabel}: report.cases must be a non-empty array`)
  }
  const cases = new Map<string, Record<string, unknown>>()
  for (let i = 0; i < value.cases.length; i += 1) {
    const row: unknown = value.cases[i]
    if (!isRecord(row) || typeof row.caseId !== 'string' || row.caseId.trim() === '') {
      throw new Error(`${sideLabel}: report.cases[${i}].caseId must be a non-empty string`)
    }
    const id = row.caseId.trim()
    if (cases.has(id)) {
      throw new Error(`${sideLabel}: duplicate caseId "${id}"`)
    }
    cases.set(id, row)
  }
  return {
    manifest: isRecord(value.manifest) ? value.manifest : undefined,
    cases,
  }
}

function extractArmMeta(
  manifest: Record<string, unknown> | undefined,
  fallbackLabel: string,
  sourcePath: string | undefined,
): BlindArmMeta {
  const m = manifest ?? {}
  return {
    label: fallbackLabel,
    variant: nullableString(m.variant),
    packName: nullableString(m.packName),
    packVersion: nullableString(m.packVersion),
    packDigest: nullableString(m.packDigest),
    packDir: nullableString(m.packDir),
    ablate: stringList(m.ablate),
    gitSha: nullableString(m.gitSha),
    sourcePath: sourcePath ? path.resolve(sourcePath) : null,
  }
}

function collectForbiddenTokens(arms: readonly BlindArmMeta[]): string[] {
  const tokens = new Set<string>()
  const add = (raw: string | null | undefined): void => {
    if (!raw) return
    const trimmed = raw.trim()
    if (trimmed === '' || trimmed === '.' || trimmed === '..') return
    if (trimmed.length >= 3) tokens.add(trimmed)
  }
  for (const arm of arms) {
    add(arm.label)
    add(arm.variant)
    add(arm.packName)
    add(arm.packVersion)
    add(arm.packDigest)
    if (arm.packDigest && arm.packDigest.length >= 8) {
      add(arm.packDigest.slice(0, 8))
      add(arm.packDigest.slice(0, 12))
    }
    add(arm.packDir)
    if (arm.packDir) {
      const dirBase = path.basename(arm.packDir)
      if (dirBase.length >= 3 && !GENERIC_DIR_BASENAMES.has(dirBase.toLowerCase())) add(dirBase)
    }
    add(arm.gitSha)
    if (arm.gitSha && arm.gitSha.length >= 8) {
      add(arm.gitSha.slice(0, 8))
      add(arm.gitSha.slice(0, 12))
    }
    for (const entry of arm.ablate) add(entry)
    if (arm.sourcePath) {
      add(arm.sourcePath)
      const base = path.basename(arm.sourcePath)
      add(base)
      const stem = base.replace(/\.[^.]+$/, '')
      if (stem.length >= 3 && stem !== 'report') add(stem)
    }
  }
  return [...tokens].sort((x, y) => y.length - x.length)
}

function sanitizeTrial(raw: unknown, fallbackIndex: number): BlindTrialView | null {
  if (!isRecord(raw)) return null
  const answer = nullableString(raw.answer ?? raw.response)
  const summary = nullableString(raw.summary)
  const trialNum = nullableNumber(raw.trial) ?? fallbackIndex + 1
  return {
    trial: trialNum,
    passed: nullableBoolean(raw.passed),
    firstAttemptPass: nullableBoolean(raw.firstAttemptPass),
    crashed: raw.crashed === true,
    rc: nullableNumber(raw.rc),
    mb: nullableNumber(raw.mb),
    failureClass: nullableString(raw.failureClass),
    specErrors: stringList(raw.specErrors),
    gateErrors: stringList(raw.gateErrors),
    unverifiedCitations: stringList(raw.unverifiedCitations),
    ...(answer !== null ? { answer } : {}),
    ...(summary !== null ? { summary } : {}),
  }
}

function buildSlotView(slot: BlindSlot, row: Record<string, unknown>): BlindSlotView {
  const spread = isRecord(row.spread) ? row.spread : null
  const limiter = isRecord(row.limiter) ? row.limiter : null
  const rawTrials = Array.isArray(row.trials) ? row.trials : []
  const trials: BlindTrialView[] = []
  for (let i = 0; i < rawTrials.length; i += 1) {
    const view = sanitizeTrial(rawTrials[i], i)
    if (view) trials.push(view)
  }
  return {
    slot,
    n: nullableNumber(row.n),
    passedCount: nullableNumber(row.passedCount),
    passedAll: nullableBoolean(row.passedAll),
    finalPassRate: nullableNumber(row.finalPassRate),
    firstAttemptRate: nullableNumber(row.firstAttemptRate),
    rcMean: nullableNumber(row.rcMean),
    mbMax: nullableNumber(row.mbMax),
    minefieldHits: nullableNumber(row.minefieldHits),
    stability: spread ? nullableString(spread.stability) : null,
    outcomePattern: spread ? nullableString(spread.outcomePattern) : null,
    primaryLimiter: limiter ? nullableString(limiter.primary) : null,
    trials,
  }
}

function renderSlotSection(view: BlindSlotView): string {
  const lines: string[] = [
    `## ${view.slot}`,
    '',
    `- pass count: ${view.passedCount ?? 'n/a'} / ${view.n ?? 'n/a'}`,
    `- final pass rate: ${view.finalPassRate ?? 'n/a'}`,
    `- initial attempt rate: ${view.firstAttemptRate ?? 'n/a'}`,
    `- rc mean / mb max / minefield hits: ${view.rcMean ?? 'n/a'} / ${view.mbMax ?? 'n/a'} / ${view.minefieldHits ?? 'n/a'}`,
  ]
  if (view.stability) lines.push(`- stability: ${view.stability}${view.outcomePattern ? ` (${view.outcomePattern})` : ''}`)
  if (view.primaryLimiter) lines.push(`- limiter: ${view.primaryLimiter}`)
  if (view.trials.length > 0) {
    lines.push('', '### Trials', '')
    for (const trial of view.trials) {
      lines.push(`- trial ${trial.trial}: passed=${String(trial.passed)} crashed=${String(trial.crashed)} rc=${trial.rc ?? 'n/a'} mb=${trial.mb ?? 'n/a'} class=${trial.failureClass ?? 'none'}`)
      if (trial.answer) lines.push(`  - answer: ${trial.answer}`)
      if (trial.summary) lines.push(`  - summary: ${trial.summary}`)
      if (trial.specErrors.length > 0) lines.push(`  - spec issues: ${trial.specErrors.join('; ')}`)
      if (trial.gateErrors.length > 0) lines.push(`  - gate issues: ${trial.gateErrors.join('; ')}`)
      if (trial.unverifiedCitations.length > 0) lines.push(`  - unverified citations: ${trial.unverifiedCitations.join('; ')}`)
    }
  }
  return lines.join('\n')
}

function renderPairMarkdown(pair: BlindPairEntry): string {
  return [
    `# ${pair.pairId}`,
    '',
    `- category: ${pair.category ?? 'unspecified'}`,
    `- severity: ${pair.severity ?? 'unspecified'}`,
    '',
    renderSlotSection(pair.slot_a),
    '',
    renderSlotSection(pair.slot_b),
    '',
    '## Reviewer Choice',
    '',
    '- winner: `slot_a` | `slot_b` | `tie`',
    '- rationale: (record reasoning before inspecting the external key file)',
    '',
  ].join('\n')
}

function renderBundleReadme(bundleId: string, pairIds: readonly string[]): string {
  return [
    `# Blind Pairwise Review Packet (${bundleId})`,
    '',
    'Review each pair file independently and pick `slot_a`, `slot_b`, or `tie`.',
    'Slot assignments are randomized per pair; the mapping key is stored outside this directory.',
    '',
    '## Pairs',
    '',
    ...pairIds.map(id => `- [${id}](pairs/${id}.md)`),
    '',
  ].join('\n')
}

/**
 * Scan every reviewer-visible file in a blind bundle for leaked identity markers:
 * arm/role words, manifest-derived forbidden tokens, semver strings, hex digests,
 * and filesystem/harness paths.
 */
export function scanBlindBundleForLeaks(
  files: Readonly<Record<string, string>>,
  forbiddenTokens: readonly string[] = [],
): BlindLeakScanResult {
  const leaks: BlindLeakFinding[] = []
  const cleanedTokens = [...new Set(forbiddenTokens.map(t => t.trim()).filter(t => t.length >= 3))]
  const tokenChecks = cleanedTokens.map(token => ({
    token,
    regex: new RegExp(
      /^[a-z0-9_]+$/i.test(token)
        ? `(?:^|[^a-z0-9])(${escapeRegExp(token)})(?=[^a-z0-9]|$)`
        : `(${escapeRegExp(token)})`,
      'gi',
    ),
  }))

  for (const [file, content] of Object.entries(files)) {
    for (const m of content.matchAll(ARM_LABEL_LEAK_RE)) {
      leaks.push({ file, kind: 'arm-label', match: m[1] ?? m[0] })
    }
    for (const m of content.matchAll(BASE_ARM_LEAK_RE)) {
      leaks.push({ file, kind: 'arm-label', match: m[1] ?? m[0] })
    }
    for (const m of content.matchAll(VERSION_LEAK_RE)) {
      leaks.push({ file, kind: 'version', match: m[0] })
    }
    for (const m of content.matchAll(DIGEST_LEAK_RE)) {
      leaks.push({ file, kind: 'digest', match: m[1] ?? m[0] })
    }
    for (const m of content.matchAll(PATH_LEAK_RE)) {
      leaks.push({ file, kind: 'path', match: m[0] })
    }
    for (const check of tokenChecks) {
      for (const m of content.matchAll(check.regex)) {
        leaks.push({ file, kind: 'forbidden-token', match: m[1] ?? m[0] })
      }
    }
  }
  return { ok: leaks.length === 0, leaks }
}

/**
 * Build an anonymized pairwise blind review bundle plus its external answer key
 * in memory and run `scanBlindBundleForLeaks` before any disk write occurs.
 */
export function buildBlindAbArtifacts(options: BuildBlindAbOptions): BuiltBlindAbArtifacts {
  const parsedA = parseBlindReport(options.armA, 'first input')
  const parsedB = parseBlindReport(options.armB, 'second input')

  const parityErrors = manifestParityErrors(parsedA.manifest, parsedB.manifest)
  if (parityErrors.length > 0) {
    throw new Error(`blind export parity check failed: ${parityErrors.join('; ')}`)
  }
  const idsA = [...parsedA.cases.keys()].sort()
  const idsB = [...parsedB.cases.keys()].sort()
  const missingInB = idsA.filter(id => !parsedB.cases.has(id))
  const extraInB = idsB.filter(id => !parsedA.cases.has(id))
  if (missingInB.length > 0 || extraInB.length > 0) {
    const parts: string[] = []
    if (missingInB.length > 0) parts.push(`missing in second input [${missingInB.join(', ')}]`)
    if (extraInB.length > 0) parts.push(`extra in second input [${extraInB.join(', ')}]`)
    throw new Error(`blind export caseId mismatch: ${parts.join('; ')}`)
  }

  const seed = options.seed ?? randomBytes(4).readUInt32BE(0)
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) {
    throw new Error(`invalid blind export seed "${String(seed)}" (expected integer in 0..4294967295)`)
  }

  const armAMeta = extractArmMeta(parsedA.manifest, options.armALabel ?? 'input-one', options.armASourcePath)
  const armBMeta = extractArmMeta(parsedB.manifest, options.armBLabel ?? 'input-two', options.armBSourcePath)

  const orderRng = createSeededRng(seed, 'pair-order')
  const shuffledIds = [...idsA]
  for (let i = shuffledIds.length - 1; i > 0; i -= 1) {
    const j = Math.floor(orderRng() * (i + 1))
    const current = shuffledIds[i]
    const swap = shuffledIds[j]
    if (current !== undefined && swap !== undefined) {
      shuffledIds[i] = swap
      shuffledIds[j] = current
    }
  }

  const pairs: BlindPairEntry[] = []
  const keyPairs: BlindAnswerKeyPair[] = []
  const pairDocs: Record<string, string> = {}
  const padWidth = Math.max(3, String(shuffledIds.length).length)

  for (let index = 0; index < shuffledIds.length; index += 1) {
    const caseId = shuffledIds[index]
    if (caseId === undefined) continue
    const rowA = parsedA.cases.get(caseId)
    const rowB = parsedB.cases.get(caseId)
    if (!rowA || !rowB) continue

    const pairId = `pair-${String(index + 1).padStart(padWidth, '0')}`
    const slotRng = createSeededRng(seed, `slot:${caseId}`)
    const flip = slotRng() >= 0.5
    const slotAArm: BlindArmId = flip ? 'b' : 'a'
    const slotBArm: BlindArmId = flip ? 'a' : 'b'
    const rowForSlotA = slotAArm === 'a' ? rowA : rowB
    const rowForSlotB = slotBArm === 'a' ? rowA : rowB

    const pair: BlindPairEntry = {
      pairId,
      category: nullableString(rowA.category ?? rowB.category),
      severity: nullableString(rowA.severity ?? rowB.severity),
      slot_a: buildSlotView('slot_a', rowForSlotA),
      slot_b: buildSlotView('slot_b', rowForSlotB),
    }
    pairs.push(pair)
    keyPairs.push({ pairId, caseId, slot_a: slotAArm, slot_b: slotBArm })
    pairDocs[`pairs/${pairId}.md`] = renderPairMarkdown(pair)
  }

  const bundleId = `blind-${sha256Hex(`${seed}:${shuffledIds.join(',')}`).slice(0, 12)}`
  const bundle: BlindBundle = {
    schema: 1,
    bundleId,
    pairCount: pairs.length,
    instructions: 'Select slot_a, slot_b, or tie for each pair without consulting the external mapping key.',
    pairs,
  }
  const bundleJson = `${JSON.stringify(bundle, null, 2)}\n`
  const readme = renderBundleReadme(bundleId, pairs.map(pair => pair.pairId))
  const allFiles: Record<string, string> = {
    'blind-bundle.json': bundleJson,
    'README.md': readme,
    ...pairDocs,
  }
  const forbiddenTokens = collectForbiddenTokens([armAMeta, armBMeta])
  const scan = scanBlindBundleForLeaks(allFiles, forbiddenTokens)

  const bundleSha256 = sha256Hex(bundleJson)
  const answerKey: BlindAnswerKey = {
    schema: 1,
    bundleId,
    bundleSha256,
    seed,
    createdAt: new Date().toISOString(),
    arms: { a: armAMeta, b: armBMeta },
    pairs: keyPairs,
  }

  return { bundle, bundleJson, bundleSha256, readme, pairDocs, answerKey, scan }
}

/**
 * Read two eval reports, verify parity, build the anonymized review bundle,
 * fail closed if `scanBlindBundleForLeaks` finds any leak, write the bundle to
 * `blindOut`, and write the mode-`0600` answer key outside `blindOut`.
 */
export function exportBlindAbBundle(options: ExportBlindAbOptions): ExportBlindAbResult {
  const blindOut = path.resolve(options.blindOut)
  const keyOut = path.resolve(options.keyOut ?? `${blindOut}.key.json`)
  assertOutsideBundleDir(blindOut, keyOut, 'answer key path')

  const baseRaw: unknown = JSON.parse(fs.readFileSync(path.resolve(options.basePath), 'utf8'))
  const candRaw: unknown = JSON.parse(fs.readFileSync(path.resolve(options.candPath), 'utf8'))

  const built = buildBlindAbArtifacts({
    armA: baseRaw,
    armB: candRaw,
    seed: options.seed,
    armASourcePath: options.basePath,
    armBSourcePath: options.candPath,
  })
  if (!built.scan.ok) {
    const preview = built.scan.leaks.slice(0, 12).map(leak => `${leak.file}:[${leak.kind}] ${JSON.stringify(leak.match)}`).join('; ')
    throw new Error(`blind bundle leak scan failed (${built.scan.leaks.length} leak(s)): ${preview}`)
  }

  fs.mkdirSync(path.join(blindOut, 'pairs'), { recursive: true })
  const bundlePath = path.join(blindOut, 'blind-bundle.json')
  const readmePath = path.join(blindOut, 'README.md')
  fs.writeFileSync(bundlePath, built.bundleJson, 'utf8')
  fs.writeFileSync(readmePath, built.readme, 'utf8')
  for (const [relPath, content] of Object.entries(built.pairDocs)) {
    fs.writeFileSync(path.join(blindOut, relPath), content, 'utf8')
  }

  fs.mkdirSync(path.dirname(keyOut), { recursive: true })
  fs.writeFileSync(keyOut, `${JSON.stringify(built.answerKey, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 })
  fs.chmodSync(keyOut, 0o600)

  return {
    bundleId: built.bundle.bundleId,
    blindOut,
    bundlePath,
    readmePath,
    keyOut,
    pairCount: built.bundle.pairCount,
    seed: built.answerKey.seed,
    bundleSha256: built.bundleSha256,
  }
}

function parseAnswerKey(raw: unknown): BlindAnswerKey {
  if (!isRecord(raw) || raw.schema !== 1) throw new Error('answer key schema must be 1')
  const bundleId = nullableString(raw.bundleId)
  const bundleSha256 = nullableString(raw.bundleSha256)
  if (!bundleId || !bundleSha256 || !/^[0-9a-f]{64}$/i.test(bundleSha256)) {
    throw new Error('answer key missing valid bundleId or bundleSha256')
  }
  if (!Array.isArray(raw.pairs) || raw.pairs.length === 0) {
    throw new Error('answer key pairs must be a non-empty array')
  }
  const pairs: BlindAnswerKeyPair[] = []
  for (const entry of raw.pairs) {
    if (!isRecord(entry)) throw new Error('answer key pair entry must be an object')
    const pairId = nullableString(entry.pairId)
    const caseId = nullableString(entry.caseId)
    if (!pairId || !caseId) throw new Error('answer key pair missing pairId or caseId')
    if ((entry.slot_a !== 'a' && entry.slot_a !== 'b') || (entry.slot_b !== 'a' && entry.slot_b !== 'b') || entry.slot_a === entry.slot_b) {
      throw new Error(`answer key pair ${pairId} has invalid slot mapping`)
    }
    pairs.push({ pairId, caseId, slot_a: entry.slot_a, slot_b: entry.slot_b })
  }
  return {
    schema: 1,
    bundleId,
    bundleSha256,
    seed: typeof raw.seed === 'number' ? raw.seed : 0,
    createdAt: formatScalar(raw.createdAt, ''),
    arms: isRecord(raw.arms)
      ? {
        a: extractArmMeta(isRecord(raw.arms.a) ? raw.arms.a : undefined, 'a', undefined),
        b: extractArmMeta(isRecord(raw.arms.b) ? raw.arms.b : undefined, 'b', undefined),
      }
      : { a: extractArmMeta(undefined, 'a', undefined), b: extractArmMeta(undefined, 'b', undefined) },
    pairs,
  }
}

function computeLockDigest(lockWithoutDigest: Omit<BlindVerdictLock, 'lockDigest'>): string {
  return sha256Hex(canonicalJson(lockWithoutDigest))
}

function resolveVerdictRows(
  key: BlindAnswerKey,
  verdicts: readonly BlindVerdictInput[],
): { readonly rows: BlindVerdictLockRow[]; readonly tally: BlindVerdictLock['tally'] } {
  const keyMap = new Map<string, BlindAnswerKeyPair>(key.pairs.map(p => [p.pairId, p]))
  const seen = new Set<string>()
  const rows: BlindVerdictLockRow[] = []
  let slotA = 0
  let slotB = 0
  let armA = 0
  let armB = 0
  let tie = 0

  for (const item of verdicts) {
    const pairId = item.pairId.trim()
    if (!pairId || !keyMap.has(pairId)) throw new Error(`unknown pairId "${item.pairId}" in blind verdicts`)
    if (seen.has(pairId)) throw new Error(`duplicate verdict for pairId "${pairId}"`)
    const winnerValue: unknown = item.winner
    if (winnerValue !== 'slot_a' && winnerValue !== 'slot_b' && winnerValue !== 'tie') {
      throw new Error(`invalid winner "${formatScalar(winnerValue, '')}" for pairId "${pairId}"`)
    }
    seen.add(pairId)
    const mapping = keyMap.get(pairId)
    if (!mapping) continue
    let resolvedWinner: BlindArmId | 'tie' = 'tie'
    if (item.winner === 'slot_a') {
      slotA += 1
      resolvedWinner = mapping.slot_a
    } else if (item.winner === 'slot_b') {
      slotB += 1
      resolvedWinner = mapping.slot_b
    } else {
      tie += 1
    }
    if (resolvedWinner === 'a') armA += 1
    else if (resolvedWinner === 'b') armB += 1

    rows.push({
      pairId,
      winner: item.winner,
      resolvedWinner,
      rationale: item.rationale !== undefined && item.rationale.trim() !== '' ? item.rationale.trim() : null,
    })
  }
  const missing = key.pairs.map(p => p.pairId).filter(id => !seen.has(id))
  if (missing.length > 0) {
    throw new Error(`blind verdicts missing pair(s): ${missing.join(', ')}`)
  }
  rows.sort((x, y) => x.pairId.localeCompare(y.pairId))
  return { rows, tally: { slotA, slotB, armA, armB, tie } }
}

/**
 * Resolve a human pairwise blind session against its external answer key and
 * write an immutable, digest-locked `blind-verdicts.lock.json` outside the
 * reviewer bundle directory.
 */
export function recordBlindVerdict(options: RecordBlindVerdictOptions): BlindVerdictLock {
  const reviewer = options.reviewer.trim()
  if (!reviewer) throw new Error('blind verdict reviewer must be a non-empty string')

  const bundlePath = path.resolve(options.bundlePath)
  const keyPath = path.resolve(options.keyPath)
  const lockPath = path.resolve(options.lockPath)
  const bundleDir = path.dirname(bundlePath)
  assertOutsideBundleDir(bundleDir, lockPath, 'verdict lock path')

  if (fs.existsSync(lockPath)) {
    throw new Error(`blind verdict lock already exists at ${lockPath}; refusing to overwrite`)
  }

  const bundleRaw = fs.readFileSync(bundlePath, 'utf8')
  const keyRaw = fs.readFileSync(keyPath, 'utf8')
  const actualBundleSha = sha256Hex(bundleRaw)
  const keySha256 = sha256Hex(keyRaw)
  const key = parseAnswerKey(JSON.parse(keyRaw))
  if (key.bundleSha256 !== actualBundleSha) {
    throw new Error('blind bundle digest mismatch: bundle was modified after key generation')
  }

  const { rows, tally } = resolveVerdictRows(key, options.verdicts)
  const payload: Omit<BlindVerdictLock, 'lockDigest'> = {
    schema: 1,
    bundleId: key.bundleId,
    bundleSha256: actualBundleSha,
    keySha256,
    reviewer,
    lockedAt: new Date().toISOString(),
    tally,
    verdicts: rows,
  }
  const lock: BlindVerdictLock = { ...payload, lockDigest: computeLockDigest(payload) }
  fs.mkdirSync(path.dirname(lockPath), { recursive: true })
  fs.writeFileSync(lockPath, `${JSON.stringify(lock, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 })
  fs.chmodSync(lockPath, 0o600)
  return lock
}

/** Verify an existing blind verdict lock against its bundle and answer key (fails closed on any tamper). */
export function verifyBlindVerdictLock(options: VerifyBlindVerdictLockOptions): BlindVerdictLock {
  const bundleRaw = fs.readFileSync(path.resolve(options.bundlePath), 'utf8')
  const keyRaw = fs.readFileSync(path.resolve(options.keyPath), 'utf8')
  const lockParsed: unknown = JSON.parse(fs.readFileSync(path.resolve(options.lockPath), 'utf8'))
  if (!isRecord(lockParsed) || lockParsed.schema !== 1) {
    throw new Error('blind verdict lock schema must be 1')
  }
  const actualBundleSha = sha256Hex(bundleRaw)
  const actualKeySha = sha256Hex(keyRaw)
  const key = parseAnswerKey(JSON.parse(keyRaw))
  if (key.bundleSha256 !== actualBundleSha) {
    throw new Error('blind verdict lock invalid: bundle content changed')
  }
  if (lockParsed.bundleSha256 !== actualBundleSha) {
    throw new Error('blind verdict lock invalid: bundleSha256 mismatch')
  }
  if (lockParsed.keySha256 !== actualKeySha) {
    throw new Error('blind verdict lock invalid: keySha256 mismatch')
  }
  if (lockParsed.bundleId !== key.bundleId) {
    throw new Error('blind verdict lock invalid: bundleId mismatch')
  }
  const storedDigest = nullableString(lockParsed.lockDigest)
  if (!storedDigest) throw new Error('blind verdict lock invalid: missing lockDigest')
  const rest: Omit<BlindVerdictLock, 'lockDigest'> = {
    schema: 1,
    bundleId: formatScalar(lockParsed.bundleId, ''),
    bundleSha256: formatScalar(lockParsed.bundleSha256, ''),
    keySha256: formatScalar(lockParsed.keySha256, ''),
    reviewer: formatScalar(lockParsed.reviewer, ''),
    lockedAt: formatScalar(lockParsed.lockedAt, ''),
    tally: isRecord(lockParsed.tally)
      ? {
        slotA: nullableNumber(lockParsed.tally.slotA) ?? -1,
        slotB: nullableNumber(lockParsed.tally.slotB) ?? -1,
        armA: nullableNumber(lockParsed.tally.armA) ?? -1,
        armB: nullableNumber(lockParsed.tally.armB) ?? -1,
        tie: nullableNumber(lockParsed.tally.tie) ?? -1,
      }
      : { slotA: -1, slotB: -1, armA: -1, armB: -1, tie: -1 },
    verdicts: Array.isArray(lockParsed.verdicts)
      ? lockParsed.verdicts.map((row) => {
        if (!isRecord(row)) throw new Error('blind verdict lock invalid: malformed verdict row')
        const winner = row.winner
        const resolvedWinner = row.resolvedWinner
        if (winner !== 'slot_a' && winner !== 'slot_b' && winner !== 'tie') {
          throw new Error(`blind verdict lock invalid: bad winner "${formatScalar(winner, '')}"`)
        }
        if (resolvedWinner !== 'a' && resolvedWinner !== 'b' && resolvedWinner !== 'tie') {
          throw new Error(`blind verdict lock invalid: bad resolvedWinner "${formatScalar(resolvedWinner, '')}"`)
        }
        return {
          pairId: formatScalar(row.pairId, ''),
          winner,
          resolvedWinner,
          rationale: typeof row.rationale === 'string' ? row.rationale : null,
        }
      })
      : [],
  }
  const expectedDigest = computeLockDigest(rest)
  if (storedDigest !== expectedDigest) {
    throw new Error('blind verdict lock invalid: lockDigest mismatch (tampered record)')
  }
  const rawVerdicts = Array.isArray(lockParsed.verdicts) ? lockParsed.verdicts : []
  const inputs: BlindVerdictInput[] = rawVerdicts.map((row) => {
    if (!isRecord(row)) throw new Error('blind verdict lock invalid: malformed verdict row')
    const winner = row.winner
    if (winner !== 'slot_a' && winner !== 'slot_b' && winner !== 'tie') {
      throw new Error(`blind verdict lock invalid: bad winner "${formatScalar(winner, '')}"`)
    }
    return {
      pairId: formatScalar(row.pairId, ''),
      winner,
      rationale: typeof row.rationale === 'string' ? row.rationale : undefined,
    }
  })
  const recomputed = resolveVerdictRows(key, inputs)
  const verdictsChanged = canonicalJson(recomputed.rows) !== canonicalJson(rawVerdicts)
  const tallyChanged = canonicalJson(recomputed.tally) !== canonicalJson(lockParsed.tally)
  if (verdictsChanged || tallyChanged) {
    throw new Error('blind verdict lock invalid: resolved winners or tally do not match answer key')
  }
  const verified: BlindVerdictLock = {
    schema: 1,
    bundleId: key.bundleId,
    bundleSha256: actualBundleSha,
    keySha256: actualKeySha,
    reviewer: formatScalar(lockParsed.reviewer, ''),
    lockedAt: formatScalar(lockParsed.lockedAt, ''),
    tally: recomputed.tally,
    verdicts: recomputed.rows,
    lockDigest: storedDigest,
  }
  return verified
}
