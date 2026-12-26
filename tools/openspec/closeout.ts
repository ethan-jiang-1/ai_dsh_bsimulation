#!/usr/bin/env node
/**
 * Unified idempotent change-closeout orchestrator (`operate` surface).
 *
 *   pnpm closeout -- --status <change-id> [--base <ref>] [--no-cache]
 *   pnpm closeout -- --sync-record <change-id> [--base <ref>] [--no-cache]
 *   pnpm closeout -- --review-packet <change-id> [--out <path>] [--base <ref>] [--no-cache]
 *   pnpm closeout -- --apply <change-id> --issue <card> --review agent|user|skipped \
 *     [--reviewer <who>] [--note <why>] [--skip-specs] [--isolated] \
 *     [--no-cache] [--base <ref>] [--dry-run]
 */
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { flag } from '../lib/cli-flags.ts'
import { errorMessageOf } from '../lib/errors.ts'
import { repoRoot } from '../../checks/gates/lib.ts'
import { checkOpenSpec, resolveChangeModifiedFiles } from '../../checks/gates/openspec.ts'
import {
  extractChangeDirFacts,
  field,
  section,
  type ChangeDirFacts,
} from '../backlog/card.ts'
import {
  changedBase,
  changedPaths,
  makePlan,
  packageJsonScriptsOnly,
  runPlan,
  selectCloseoutPlan,
  type PrePushPlan,
} from '../dev/lane-router.ts'
import {
  commandKeyOf,
  computeCloseoutDigests,
  hasCommandReceipt,
  isCacheBypassed,
  recordCommandReceipt,
  type CloseoutDigests,
} from '../dev/closeout-receipt.ts'
import { cleanWorktree, createWorktree } from '../dev/worktree.ts'
import {
  carriedCards,
  closeout,
  formatSkippedCarriedNotice,
  isolatedWorktreeName,
  runDocMapsGuardWithReceipt,
  type CloseoutOptions,
  type CloseoutResult,
} from './archive-change.ts'

export type CommandReceiptState = 'HIT' | 'MISS' | 'BYPASS'

/** Machine record written beside the change by `--review-packet`. */
export const REVIEW_BINDING_FILE = 'review-binding.json'
export const REVIEW_BINDING_VERSION = 1

export interface ReviewBindingRecord {
  readonly version: typeof REVIEW_BINDING_VERSION
  readonly changeId: string
  /** Working-tree `codeDigest` the reviewer saw; null in a grandfathered record. */
  readonly codeDigest: string | null
  /** Committed-scope digest, so an `--isolated` closeout ignores foreign untracked files. */
  readonly committedCodeDigest: string | null
  readonly recordedAt: string
}

export interface CloseoutInspection {
  readonly changeId: string
  readonly changeDir: string
  readonly facts: ChangeDirFacts
  readonly openTasks: number
  readonly primaryIssue: string | null
  readonly carriedIds: string[]
  readonly changedFiles: string[] | null
  readonly plan: PrePushPlan
  readonly digests: CloseoutDigests | null
  readonly bypassed: boolean
  readonly receipts: Array<{ command: string; state: CommandReceiptState }>
}

export interface CloseoutHistoryRow {
  readonly ts: string
  readonly changeId: string
  readonly profile: string
  readonly durationMs: number
  readonly receiptHits: number
  readonly receiptMisses: number
  readonly commandsRun: number
  readonly reviewMode: string
  readonly isolated: boolean
  readonly ok: boolean
}

export function closeoutHistoryPath(root: string): string {
  return path.join(root, 'runtime/reports/closeout/history.jsonl')
}

export function appendCloseoutHistory(root: string, row: CloseoutHistoryRow): string {
  const file = closeoutHistoryPath(root)
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.appendFileSync(file, `${JSON.stringify(row)}\n`, 'utf8')
  return file
}

function readOptional(file: string): string {
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : ''
}

function changeDirFor(root: string, changeId: string): string {
  return path.join(root, 'openspec/changes', changeId)
}

export function reviewBindingPath(root: string, changeId: string): string {
  return path.join(changeDirFor(root, changeId), REVIEW_BINDING_FILE)
}

/**
 * Capture the exact code state a review packet describes. The working-tree
 * digest catches uncommitted edits; the committed-scope digest lets
 * `--isolated` compare without being expired by a foreign untracked file.
 */
export function buildReviewBinding(root: string, changeId: string): ReviewBindingRecord | null {
  const digests = computeCloseoutDigests(root)
  if (!digests) return null
  const committed = computeCloseoutDigests(root, { includeUntracked: false })
  return {
    version: REVIEW_BINDING_VERSION,
    changeId,
    codeDigest: digests.codeDigest,
    committedCodeDigest: committed?.codeDigest ?? null,
    recordedAt: new Date().toISOString(),
  }
}

/** Write the binding returned by `buildReviewBinding`; returns the file or null when no digest exists. */
export function writeReviewBinding(
  root: string,
  changeId: string,
  binding: ReviewBindingRecord | null = buildReviewBinding(root, changeId),
): string | null {
  if (!binding) return null
  const file = reviewBindingPath(root, changeId)
  if (!fs.existsSync(path.dirname(file))) return null
  fs.writeFileSync(file, `${JSON.stringify(binding, null, 2)}\n`, 'utf8')
  return file
}

function parsedReviewBinding(raw: string, changeId: string): { record?: ReviewBindingRecord; error?: string } {
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    return { error: `review binding is malformed JSON; re-run \`pnpm closeout -- --review-packet ${changeId}\` and re-review` }
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return { error: 'review binding is not a JSON object; re-run the review packet' }
  }
  const parsed = value as Record<string, unknown>
  if (parsed.version !== REVIEW_BINDING_VERSION) {
    return { error: `review binding version ${String(parsed.version)} is not ${REVIEW_BINDING_VERSION}; re-run the review packet` }
  }
  if (parsed.changeId !== changeId) {
    return { error: `review binding names change ${String(parsed.changeId)} but this is ${changeId}; re-run the review packet` }
  }
  const digestOf = (value: unknown): string | null | undefined => {
    if (value === undefined || value === null) return null
    if (typeof value !== 'string' || !/^[0-9a-f]{64}$/.test(value)) return undefined
    return value
  }
  const codeDigest = digestOf(parsed.codeDigest)
  const committedCodeDigest = digestOf(parsed.committedCodeDigest)
  if (codeDigest === undefined || committedCodeDigest === undefined) {
    return { error: 'review binding has a malformed codeDigest; re-run the review packet' }
  }
  return {
    record: {
      version: REVIEW_BINDING_VERSION,
      changeId,
      codeDigest,
      committedCodeDigest,
      recordedAt: typeof parsed.recordedAt === 'string' ? parsed.recordedAt : '',
    },
  }
}

export interface ReviewBindingCheckOptions {
  isolated?: boolean | undefined
  noCache?: boolean | undefined
  env?: NodeJS.ProcessEnv | undefined
}

/**
 * Refuse a review whose code moved after the packet. A missing record or a
 * record without a digest is grandfathered (old review records stay valid),
 * and digest bypasses (CI / --no-cache) never fail for lack of a digest.
 */
export function reviewBindingErrors(
  root: string,
  changeId: string,
  opts: ReviewBindingCheckOptions = {},
): string[] {
  const file = reviewBindingPath(root, changeId)
  if (!fs.existsSync(file)) return []
  let parsed: { record?: ReviewBindingRecord; error?: string }
  try {
    parsed = parsedReviewBinding(fs.readFileSync(file, 'utf8'), changeId)
  } catch {
    return [`review binding could not be read: ${path.relative(root, file)}; re-run the review packet`]
  }
  if (parsed.error) return [parsed.error]
  const record = parsed.record
  if (!record) return []
  if (isCacheBypassed({ noCache: opts.noCache, env: opts.env })) return []
  const reviewed = opts.isolated ? record.committedCodeDigest : record.codeDigest
  if (!reviewed) return []
  const current = opts.isolated
    ? computeCloseoutDigests(root, { includeUntracked: false })?.codeDigest
    : computeCloseoutDigests(root)?.codeDigest
  if (!current || current === reviewed) return []
  const scope = opts.isolated ? 'committed ' : ''
  return [
    `review expired: the reviewed ${scope}codeDigest ${reviewed.slice(0, 12)} differs from the current `
    + `${current.slice(0, 12)}; code changed after the review packet. Re-run `
    + `\`pnpm closeout -- --review-packet ${changeId}\` and re-review before --apply`,
  ]
}

function derivedFilesFor(
  root: string,
  changeId: string,
  changeDir: string,
  base: string | null,
  scope: 'working' | 'committed' = 'working',
): string[] | null {
  const raw = resolveChangeModifiedFiles(root, changeDir, { scope }) ?? (scope === 'committed' ? null : changedPaths(root, base))
  if (raw === null) return null
  const changePrefix = `openspec/changes/${changeId}/`
  const filtered = raw.filter(rel => !rel.startsWith(changePrefix))
  const chosen = filtered.length > 0 ? filtered : raw
  return [...new Set(chosen)].sort((a, b) => a.localeCompare(b))
}

function formatBacktickedList(files: readonly string[]): string {
  return files.length > 0 ? files.map(file => `\`${file}\``).join(', ') : 'none'
}

export interface InspectOptions {
  base?: string | null | undefined
  noCache?: boolean | undefined
  env?: NodeJS.ProcessEnv | undefined
  scope?: 'working' | 'committed' | undefined
  verifiedCommands?: readonly string[] | undefined
}

export function inspectCloseout(
  root: string,
  changeId: string,
  opts: InspectOptions = {},
): CloseoutInspection {
  const changeDir = changeDirFor(root, changeId)
  if (!fs.existsSync(changeDir)) {
    throw new Error(`active change not found: ${changeId}`)
  }
  const base = opts.base === undefined ? changedBase(root) : opts.base
  const scope = opts.scope ?? 'working'
  const facts = extractChangeDirFacts(root, changeDir)
  const tasksText = readOptional(path.join(changeDir, 'tasks.md'))
  const openTasks = tasksText.split('\n').filter(line => /^\s*-\s*\[ \]/.test(line)).length
  const proposalText = readOptional(path.join(changeDir, 'proposal.md'))
  const decomp = section(proposalText, 'Decomposition') ?? ''
  const primaryIssue = (field(decomp, 'source_issue') ?? '').replaceAll('`', '').trim() || null
  const carriedIds = carriedCards(root, changeId, primaryIssue).map(card => card.id)
  const changedFiles = derivedFilesFor(root, changeId, changeDir, base, scope)
  const scriptsOnly = changedFiles !== null && changedFiles.includes('package.json') ? packageJsonScriptsOnly(base, root) : false
  const plan = changedFiles === null
    ? makePlan(['git diff unavailable; fail safe'], false, 'full', [['verify', '--strict-warnings'], ['test']])
    : selectCloseoutPlan(changedFiles, { packageJsonScriptsOnly: scriptsOnly })
  const bypassed = isCacheBypassed({ noCache: opts.noCache, env: opts.env })
  const digests = bypassed ? null : computeCloseoutDigests(root)
  const allCommands = [...plan.commands, ...(plan.page ? [['test:page'] as const] : [])]
  const receipts = allCommands.map((cmd) => {
    const command = commandKeyOf(cmd)
    if (bypassed) return { command, state: 'BYPASS' as const }
    const hit = hasCommandReceipt(root, command, { digests, env: opts.env })
    return { command, state: hit ? ('HIT' as const) : ('MISS' as const) }
  })
  return {
    changeId,
    changeDir,
    facts,
    openTasks,
    primaryIssue,
    carriedIds,
    changedFiles,
    plan,
    digests,
    bypassed,
    receipts,
  }
}

function replaceRecordLine(lines: string[], key: string, value: string): boolean {
  const re = new RegExp(`^(-\\s*${key}\\s*[:：]\\s*)(.*)$`)
  for (let i = 0; i < lines.length; i += 1) {
    const current = lines[i] ?? ''
    const match = re.exec(current)
    if (!match) continue
    lines[i] = `${match[1]}${value}`
    return true
  }
  return false
}

function currentRecordValue(lines: string[], key: string): string {
  const re = new RegExp(`^-\\s*${key}\\s*[:：]\\s*(.*)$`)
  for (const line of lines) {
    const match = re.exec(line)
    if (match) return (match[1] ?? '').trim()
  }
  return ''
}

function isPlaceholder(value: string): boolean {
  const stripped = value.replace(/<!--[\s\S]*?-->/g, '').trim()
  return stripped === '' || /^(pending|tbd|todo)$/i.test(stripped)
}

/**
 * Update ONLY machine-derivable fields (`影响面`, `归属文件`, `实际跑了什么`, `未执行的检查`)
 * in `tasks.md#Delivery Record`, leaving all judgment fields untouched.
 */
export function syncDeliveryRecord(
  root: string,
  changeId: string,
  opts: InspectOptions = {},
): { updated: boolean; touched: string[]; ran: string[]; unrun: string[] } {
  const info = inspectCloseout(root, changeId, opts)
  const tasksPath = path.join(info.changeDir, 'tasks.md')
  if (!fs.existsSync(tasksPath)) return { updated: false, touched: info.changedFiles ?? [], ran: [], unrun: [] }
  const text = fs.readFileSync(tasksPath, 'utf8')
  const headingMatch = /^##\s+Delivery Record\s*$/m.exec(text)
  if (!headingMatch) return { updated: false, touched: info.changedFiles ?? [], ran: [], unrun: [] }

  const sectionStart = headingMatch.index + headingMatch[0].length
  const afterHeading = text.slice(sectionStart)
  const nextHeading = /\n##\s+/.exec(afterHeading)
  const sectionEnd = nextHeading ? sectionStart + nextHeading.index : text.length
  const bodyLines = text.slice(sectionStart, sectionEnd).split('\n')

  const livePassed = new Set(opts.verifiedCommands ?? [])
  const ran = info.receipts.filter(r => r.state === 'HIT' || livePassed.has(r.command)).map(r => r.command)
  const unrun = info.receipts.filter(r => r.state !== 'HIT' && !livePassed.has(r.command)).map(r => r.command)

  if (info.changedFiles !== null) {
    const formattedFiles = formatBacktickedList(info.changedFiles)
    replaceRecordLine(bodyLines, '影响面', formattedFiles)
    replaceRecordLine(bodyLines, '归属文件', formattedFiles)
  }
  const prevRan = currentRecordValue(bodyLines, '实际跑了什么')
  if (ran.length > 0 && (isPlaceholder(prevRan) || opts.verifiedCommands !== undefined || /receipt HIT/i.test(prevRan))) {
    const tag = info.bypassed ? 'PASS' : 'receipt HIT'
    replaceRecordLine(bodyLines, '实际跑了什么', ran.map(cmd => `\`pnpm ${cmd}\` (${tag})`).join('; '))
  } else if (ran.length === 0 && isPlaceholder(prevRan)) {
    replaceRecordLine(bodyLines, '实际跑了什么', 'pending (no verified receipts for current tree yet)')
  }
  const prevUnrun = currentRecordValue(bodyLines, '未执行的检查')
  if (unrun.length === 0) {
    replaceRecordLine(bodyLines, '未执行的检查', 'none')
  } else if (ran.length > 0 || isPlaceholder(prevUnrun)) {
    replaceRecordLine(bodyLines, '未执行的检查', unrun.map(cmd => `\`${cmd}\``).join(', '))
  }

  const nextText = `${text.slice(0, sectionStart)}${bodyLines.join('\n')}${text.slice(sectionEnd)}`
  const updated = nextText !== text
  if (updated) fs.writeFileSync(tasksPath, nextText, 'utf8')
  return { updated, touched: info.changedFiles ?? [], ran, unrun }
}

function diffStatOf(root: string, files: readonly string[]): string {
  try {
    const scope = files.length > 0 ? ['--', ...files] : []
    const working = execFileSync('git', ['diff', '--stat', ...scope], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim()
    if (working) return working
    return execFileSync('git', ['diff', '--stat', 'HEAD~1', ...scope], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim()
  } catch {
    return '(git diff --stat unavailable)'
  }
}

function withoutHtmlComments(value: string): string {
  return value.replace(/<!--[\s\S]*?-->/g, '')
}

function deviationRegisterEntries(tasks: string): string[] {
  const register = section(tasks, 'Deviation Register')
  if (register === null) return []
  return register.split('\n')
    .map(line => line.trim())
    .filter(line => /^[-*]\s+\S/.test(line))
    .map(line => line.replace(/^[-*]\s+/, ''))
    .filter(line => line.length > 0 && !/^none\b/i.test(line))
}

/**
 * Structured reviewer attention list, derived from existing structured fields
 * (never prose substring matching): unrun checks, failure class, deviations,
 * the guard table, and open task boxes.
 */
function reviewAttentionLines(tasks: string, design: string, openTasks: number): string[] {
  const record = section(tasks, 'Delivery Record')
  const body = record === null ? '' : withoutHtmlComments(record)
  const items: string[] = []
  const unrun = field(body, '未执行的检查')
  if (unrun && !/^none\b/i.test(unrun.trim())) items.push(`- 未执行的检查: ${unrun}`)
  const failure = field(body, '失败类')
  if (failure) items.push(`- 失败类: ${failure}`)
  const deviations = deviationRegisterEntries(tasks)
  if (deviations.length === 0) {
    if (section(tasks, 'Deviation Register') !== null) items.push('- Deviation Register: none')
  } else {
    items.push(`- Deviation Register: ${deviations.length}`)
    items.push(...deviations.map(entry => `  - ${entry}`))
  }
  if (section(design, 'Guard Decision Table') !== null) {
    items.push('- Guard Decision Table: present — falsify every cell before reading green tests')
  }
  if (openTasks > 0) items.push(`- open tasks: ${openTasks}`)
  return items.length > 0 ? items : ['- none: no structured attention fields']
}

/** Structured dropped/deleted list: Delivery Record.删除项 plus Change Focus.not in scope. */
function reviewDroppedLines(tasks: string, proposal: string): string[] {
  const record = section(tasks, 'Delivery Record')
  const body = record === null ? '' : withoutHtmlComments(record)
  const deletion = field(body, '删除项')
  const lines = [deletion ? `- 删除项: ${deletion}` : '- 删除项: (missing)']
  const notInScope = field(section(proposal, 'Change Focus') ?? '', 'not in scope')
  if (notInScope) lines.push(`- not in scope: ${notInScope}`)
  return lines
}

export function renderReviewPacket(
  root: string,
  changeId: string,
  opts: InspectOptions = {},
): string {
  const base = opts.base === undefined ? changedBase(root) : opts.base
  const info = inspectCloseout(root, changeId, { ...opts, base })
  const proposal = readOptional(path.join(info.changeDir, 'proposal.md'))
  const design = readOptional(path.join(info.changeDir, 'design.md'))
  const assertions = section(proposal, '可观察断言') ?? '(missing)'
  const whatChanges = section(proposal, 'What Changes') ?? '(missing)'
  const guardTable = section(design, 'Guard Decision Table')
  const receiptRows = info.receipts.map(r => `- \`${r.command}\`: ${r.state}`).join('\n')
  const filesList = (info.changedFiles ?? []).map(file => `- \`${file}\``).join('\n') || '- (none / git unavailable)'
  const tasks = readOptional(path.join(info.changeDir, 'tasks.md'))
  const attention = reviewAttentionLines(tasks, design, info.openTasks)
  const dropped = reviewDroppedLines(tasks, proposal)
  const workingDigest = info.digests?.codeDigest ?? computeCloseoutDigests(root)?.codeDigest ?? null
  const committedDigest = computeCloseoutDigests(root, { includeUntracked: false })?.codeDigest ?? null

  const parts = [
    `# Review Packet: ${info.changeId}`,
    '',
    `- **seam**: \`${info.facts.seam ?? 'missing'}\` | **class**: \`${info.facts.class}\` | **skip_specs**: \`${String(info.facts.skipSpecs)}\``,
    `- **independentReviewRequired**: \`${String(info.facts.independentReviewRequired)}\` | **openTasks**: ${info.openTasks}`,
    `- **primaryIssue**: ${info.primaryIssue ? `\`${info.primaryIssue}\`` : 'none'} | **carried**: ${info.carriedIds.length > 0 ? info.carriedIds.map(id => `\`${id}\``).join(', ') : 'none'}`,
    `- **routedProfile**: \`${info.plan.profile}\` (${info.plan.reasons.join('; ')})`,
    `- **digests**: ${info.digests ? `code=${info.digests.codeDigest.slice(0, 12)} docs=${info.digests.docsDigest.slice(0, 12)}` : 'bypassed (CI or --no-cache)'}`,
    '',
    '## Routed Verification Receipts',
    receiptRows || '- (none)',
    '',
    '## Diff Stat',
    '```text',
    diffStatOf(root, info.changedFiles ?? []) || '(no diff for changed files)',
    '```',
    '',
    '## Changed Files',
    filesList,
    '',
    '## Proposal Assertions',
    assertions.trim(),
    '',
    '## What Changes',
    whatChanges.trim(),
    ...(guardTable ? ['', '## Guard Decision Table', guardTable.trim()] : []),
    '',
    '## Attention',
    ...attention,
    '',
    '## Dropped',
    ...dropped,
    '',
    '## Review Binding',
    `- codeDigest: ${workingDigest ? `\`${workingDigest}\`` : '(unavailable)'}`,
    `- committedCodeDigest (for \`--isolated\`): ${committedDigest ? `\`${committedDigest}\`` : '(unavailable)'}`,
    `- machine record: \`${path.relative(root, reviewBindingPath(root, changeId))}\` (written by \`--review-packet\`)`,
    '- `--apply` compares this digest with the current tree and reports `review expired` if code changed after the packet',
    '',
    '## Blocker-Only Review Checklist',
    '- [ ] Falsify every Guard Decision Table cell (if present) before reading green tests',
    '- [ ] Zero assertion loss, zero baseline relaxation, `vendor/dsh/` untouched',
    '- [ ] Carried bug cards (if any) keep per-card `backlog:prove-red` RED/GREEN notes (`R-050`)',
    '- [ ] Report blockers only, ending with `VERDICT: APPROVED` or `VERDICT: CHANGES REQUESTED`',
    '',
  ]
  return parts.join('\n')
}

export function formatStatusOutput(info: CloseoutInspection): string {
  const receipts = info.receipts.map(r => `${r.command}=${r.state}`).join(', ')
  return [
    `closeout status: ${info.changeId}`,
    `  seam: ${info.facts.seam ?? 'missing'} | class: ${info.facts.class} | skip_specs: ${String(info.facts.skipSpecs)} | guarded: ${String(info.facts.independentReviewRequired)}`,
    `  openTasks: ${info.openTasks} | primaryIssue: ${info.primaryIssue ?? 'none'} | carried: ${info.carriedIds.join(', ') || 'none'}`,
    `  plan: ${info.plan.profile} (${info.changedFiles === null ? 'unknown' : info.changedFiles.length} file(s)) -> ${receipts}`,
  ].join('\n') + '\n'
}

export interface ApplyCloseoutOptions {
  changeId: string
  issue: string
  review: string
  reviewer?: string | null | undefined
  note?: string | null | undefined
  skipSpecs?: boolean | undefined
  isolated?: boolean | undefined
  noCache?: boolean | undefined
  base?: string | null | undefined
  dryRun?: boolean | undefined
  env?: NodeJS.ProcessEnv | undefined
  runPlanFn?: typeof runPlan | undefined
  closeoutFn?: ((root: string, opts: CloseoutOptions) => CloseoutResult) | undefined
  docMapsFn?: ((storeRoot: string, guardRoot: string, noCache: boolean) => boolean) | undefined
  postCheckFn?: ((root: string) => { ok: boolean; errors: string[] }) | undefined
}

export interface ApplyCloseoutOutcome {
  ok: boolean
  dryRun: boolean
  historyPath: string | null
  row: CloseoutHistoryRow
  result?: CloseoutResult
}

export function applyCloseout(root: string, opts: ApplyCloseoutOptions): ApplyCloseoutOutcome {
  const started = Date.now()
  const scope: 'working' | 'committed' = opts.isolated ? 'committed' : 'working'
  const info = inspectCloseout(root, opts.changeId, { base: opts.base, noCache: opts.noCache, env: opts.env, scope })
  const bindingErrors = reviewBindingErrors(root, opts.changeId, {
    isolated: opts.isolated,
    noCache: opts.noCache,
    env: opts.env,
  })
  if (bindingErrors.length > 0) throw new Error(bindingErrors.join('; '))
  let receiptHits = 0
  let receiptMisses = 0
  let commandsRun = 0
  const passedThisRun: string[] = []
  let ok = false
  let result: CloseoutResult | undefined

  if (opts.dryRun) {
    const row: CloseoutHistoryRow = {
      ts: new Date().toISOString(),
      changeId: opts.changeId,
      profile: info.plan.profile,
      durationMs: Date.now() - started,
      receiptHits: info.receipts.filter(r => r.state === 'HIT').length,
      receiptMisses: info.receipts.filter(r => r.state !== 'HIT').length,
      commandsRun: 0,
      reviewMode: opts.review,
      isolated: opts.isolated === true,
      ok: true,
    }
    return { ok: true, dryRun: true, historyPath: null, row }
  }

  let isolatedName: string | null = null
  const prevScope = process.env.BSIM_CHANGE_SCOPE
  try {
    const bypassed = info.bypassed
    const runner = opts.runPlanFn ?? runPlan
    const planStatus = runner(info.plan, {
      cwd: root,
      skipCommand: command => !bypassed && hasCommandReceipt(root, commandKeyOf(command), { digests: info.digests, env: opts.env }),
      onCommandSkipped: (command) => {
        receiptHits += 1
        passedThisRun.push(commandKeyOf(command))
        process.stdout.write(`closeout: receipt hit: ${commandKeyOf(command)}\n`)
      },
      onCommandPassed: (command) => {
        receiptMisses += 1
        commandsRun += 1
        passedThisRun.push(commandKeyOf(command))
        if (!bypassed) recordCommandReceipt(root, commandKeyOf(command), { digests: info.digests, env: opts.env })
      },
    })
    if (planStatus !== 0) {
      throw new Error(`routed closeout verification exited ${planStatus}`)
    }

    syncDeliveryRecord(root, opts.changeId, {
      base: opts.base,
      noCache: opts.noCache,
      env: opts.env,
      scope,
      verifiedCommands: passedThisRun,
    })

    let guardRoot = root
    let changedFiles: string[] | undefined
    if (opts.isolated) {
      isolatedName = isolatedWorktreeName(opts.changeId, process.pid)
      const wt = createWorktree(root, isolatedName, { ref: 'HEAD' })
      guardRoot = wt.path
      const syncedTasks = path.join(info.changeDir, 'tasks.md')
      const wtTasks = path.join(wt.path, 'openspec/changes', opts.changeId, 'tasks.md')
      if (fs.existsSync(syncedTasks) && fs.existsSync(path.dirname(wtTasks))) {
        fs.copyFileSync(syncedTasks, wtTasks)
      }
      process.env.BSIM_CHANGE_SCOPE = 'committed'
      changedFiles = resolveChangeModifiedFiles(root, info.changeDir, { scope: 'committed' }) ?? undefined
    }

    const docMapsFn = opts.docMapsFn ?? runDocMapsGuardWithReceipt
    docMapsFn(root, guardRoot, opts.noCache === true)

    const closeoutFn = opts.closeoutFn ?? closeout
    result = closeoutFn(root, {
      id: opts.changeId,
      skipSpecs: opts.skipSpecs === true,
      issue: opts.issue,
      close: true,
      review: opts.review,
      reviewer: opts.reviewer,
      note: opts.note,
      ...(changedFiles !== undefined ? { changedFiles } : {}),
    })

    const postCheck = (opts.postCheckFn ?? checkOpenSpec)(root)
    if (!postCheck.ok) {
      throw new Error(`post-archive openspec check failed: ${postCheck.errors.join('; ')}`)
    }
    ok = true
  } finally {
    if (opts.isolated) {
      if (prevScope === undefined) delete process.env.BSIM_CHANGE_SCOPE
      else process.env.BSIM_CHANGE_SCOPE = prevScope
    }
    if (isolatedName) {
      try {
        cleanWorktree(root, isolatedName)
      } catch {
        // Best-effort cleanup; stale worktrees can be pruned via `pnpm wt clean --stale`.
      }
    }
  }

  const row: CloseoutHistoryRow = {
    ts: new Date().toISOString(),
    changeId: opts.changeId,
    profile: info.plan.profile,
    durationMs: Date.now() - started,
    receiptHits,
    receiptMisses,
    commandsRun,
    reviewMode: opts.review,
    isolated: opts.isolated === true,
    ok,
  }
  const historyPath = appendCloseoutHistory(root, row)
  return { ok, dryRun: false, historyPath, row, result }
}

function recordFailureAndExit(root: string, changeId: string, review: string, isolated: boolean, started: number, error: unknown): never {
  try {
    appendCloseoutHistory(root, {
      ts: new Date().toISOString(),
      changeId,
      profile: 'unknown',
      durationMs: Date.now() - started,
      receiptHits: 0,
      receiptMisses: 0,
      commandsRun: 0,
      reviewMode: review,
      isolated,
      ok: false,
    })
  } catch {
    // Best-effort telemetry write.
  }
  process.stderr.write(`closeout: ${errorMessageOf(error)}\n`)
  process.exit(1)
}

function main(): void {
  const argv = process.argv.slice(2)
  const root = repoRoot()
  const statusId = flag(argv, '--status')
  const syncId = flag(argv, '--sync-record')
  const packetId = flag(argv, '--review-packet')
  const applyId = flag(argv, '--apply')
  const baseArg = flag(argv, '--base')
  const noCache = argv.includes('--no-cache')
  const base = baseArg ?? undefined

  if (statusId) {
    process.stdout.write(formatStatusOutput(inspectCloseout(root, statusId, { base, noCache })))
    return
  }
  if (syncId) {
    const res = syncDeliveryRecord(root, syncId, { base, noCache })
    process.stdout.write(`closeout sync-record: ${syncId} (${res.updated ? 'updated' : 'unchanged'}; files=${res.touched.length}, ran=${res.ran.length}, unrun=${res.unrun.length})\n`)
    return
  }
  if (packetId) {
    const md = renderReviewPacket(root, packetId, { base, noCache })
    const bindingFile = writeReviewBinding(root, packetId)
    const outPath = flag(argv, '--out')
    if (outPath) {
      const resolved = path.resolve(root, outPath)
      fs.mkdirSync(path.dirname(resolved), { recursive: true })
      fs.writeFileSync(resolved, md, 'utf8')
      process.stdout.write(`closeout review-packet: wrote ${path.relative(root, resolved)}\n`)
    } else {
      process.stdout.write(md)
    }
    if (bindingFile) {
      process.stderr.write(`closeout review-packet: bound codeDigest in ${path.relative(root, bindingFile)}\n`)
    }
    return
  }
  if (applyId) {
    const issue = flag(argv, '--issue')
    const review = flag(argv, '--review')
    if (!issue || !review) {
      console.error('usage: pnpm closeout -- --apply <change-id> --issue <card> --review agent|user|skipped [--reviewer <who>] [--note <why>] [--skip-specs] [--isolated] [--no-cache] [--base <ref>] [--dry-run]')
      process.exit(2)
    }
    const started = Date.now()
    const isolated = argv.includes('--isolated')
    try {
      const outcome = applyCloseout(root, {
        changeId: applyId,
        issue,
        review,
        reviewer: flag(argv, '--reviewer'),
        note: flag(argv, '--note'),
        skipSpecs: argv.includes('--skip-specs'),
        isolated,
        noCache,
        base,
        dryRun: argv.includes('--dry-run'),
      })
      if (outcome.dryRun) {
        process.stdout.write(`closeout dry-run: ${applyId} profile=${outcome.row.profile} hits=${outcome.row.receiptHits} misses=${outcome.row.receiptMisses}\n`)
      } else {
        const telemetry = outcome.historyPath ? path.relative(root, outcome.historyPath) : 'none'
        process.stdout.write(`closeout applied: ${applyId}; card ${issue} closed; telemetry=${telemetry}\n`)
        if (outcome.result?.settlementNotice) process.stdout.write(`note: ${outcome.result.settlementNotice}\n`)
        const skippedNotice = formatSkippedCarriedNotice(outcome.result?.skippedCarried)
        if (skippedNotice) process.stdout.write(`${skippedNotice}\n`)
      }
      return
    } catch (error) {
      recordFailureAndExit(root, applyId, review, isolated, started, error)
    }
  }

  console.error('usage: pnpm closeout -- (--status | --sync-record | --review-packet [--out <path>] | --apply) <change-id> [options]')
  process.exit(2)
}

const isMain = process.argv[1] !== undefined
  && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) main()
