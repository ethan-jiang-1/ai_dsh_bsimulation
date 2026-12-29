import { execFile } from 'node:child_process'
import path from 'node:path'
import { promisify } from 'node:util'
import {
  booleanField,
  enumOf,
  integerInRange,
  nonEmptyString,
  ownProp,
  plainObject,
  stringArray,
} from '../lib/decode.ts'
import { canonicalPath, insidePath, packRoot } from '../lib/paths.ts'
import { isRecord } from '../lib/value.ts'
import { hostStateDirOf, type HostLoggerContext } from './trace-log.ts'

const execFileAsync = promisify(execFile)
const MAX_OUTPUT_BUFFER = 10 * 1024 * 1024
const MAX_ERROR_DETAIL = 2000
const CLI_TIMEOUT_MS = 60_000

/** Closed set of domain-aggregated deep Lead typed tools delegating to the canonical `bsim` CLI. */
export const BIZSIM_DEEP_TOOL_NAMES = ['bizsim_case', 'bizsim_project', 'bizsim_transition'] as const

/** Union of deep Lead typed tool names. */
export type BizSimDeepToolName = (typeof BIZSIM_DEEP_TOOL_NAMES)[number]

/** `bizsim_case` actions allowed on an unbound Lead project workspace (even with zero cases). */
export const WORKSPACE_CASE_ACTIONS: ReadonlySet<string> = new Set(['init', 'list', 'ingest'])

const CASE_ACTIONS = ['init', 'list', 'ingest', 'session', 'scaffold', 'digest', 'method_set'] as const
const PROJECT_ACTIONS = [
  'basis_seed_sources',
  'basis_write',
  'panel_brief',
  'panel_tally',
  'brief_write',
  'brief_sync_final',
  'research',
] as const
const TRANSITION_ACTIONS = ['decide', 'advance', 'block', 'publish'] as const
const RUN_TYPES = ['quick_review', 'stress_test', 'decision_review'] as const
const LANGUAGES = ['zh', 'en'] as const
const SCAFFOLD_KINDS = ['assessment', 'pev', 'candidate', 'final'] as const
const PEV_LANES = ['a', 'c'] as const
const CANDIDATE_LEVELS = ['sketch', 'draft', 'candidate'] as const
const RESEARCH_SUBCOMMANDS = ['plan', 'record', 'accept'] as const
const DECIDE_TYPES = [
  'frame_run',
  'basis_authorize',
  'review_route',
  'block_disposition',
  'candidate_selection',
  'candidate_disposition',
] as const
const DECISION_OWNERS = ['human', 'operator'] as const

interface DeepToolTextBlock {
  readonly type: 'text'
  readonly text: string
}

/** Structural deep tool definition compatible with DSH `ToolDefinition`. */
export interface DeepToolDefinition {
  readonly name: BizSimDeepToolName
  readonly description: string
  readonly parameters: Record<string, unknown>
  readonly output: {
    readonly schema: Record<string, unknown>
    readonly render: (args: unknown, value: unknown) => DeepToolTextBlock[]
  }
  readonly isConcurrencySafe: (args: unknown) => boolean
  readonly execute: (args: unknown, exec: { readonly agent?: unknown; readonly signal?: unknown }) => Promise<unknown>
}

/** Resolver callbacks supplied by `typed-tools.ts` so `deep-tools.ts` stays acyclic. */
export interface DeepToolResolvers {
  readonly ctx: HostLoggerContext
  readonly requireWorkspace: (agent: unknown) => string
  readonly requireActiveRunDir: (agent: unknown) => string
  readonly sessionIdOf: (agent: unknown) => string | null
  readonly isReadOnly: (toolName: BizSimDeepToolName, args: unknown) => boolean
  readonly onWorkspaceChanged?: ((agent: unknown) => void) | undefined
}

const DEEP_TOOL_OUTPUT_SCHEMA: Record<string, unknown> = {
  type: 'object',
  additionalProperties: false,
  required: ['ok', 'action', 'data', 'text'],
  properties: {
    ok: { type: 'boolean' },
    action: { type: 'string' },
    data: {
      oneOf: [
        { type: 'object', additionalProperties: true },
        { type: 'array', items: {} },
        { type: 'null' },
      ],
    },
    text: { type: 'string' },
  },
}

function renderDeepOutput(_args: unknown, value: unknown): DeepToolTextBlock[] {
  return [{ type: 'text', text: JSON.stringify(value, null, 2) }]
}

function decodeArgsObject(raw: unknown, tool: string): Record<string, unknown> {
  const parsed = plainObject(raw ?? {}, tool)
  if (!parsed.ok) throw new Error(parsed.message)
  return parsed.value
}

function reqString(obj: Record<string, unknown>, key: string, tool: string): string {
  const parsed = nonEmptyString(ownProp(obj, key), `${tool}.${key}`)
  if (!parsed.ok) throw new Error(parsed.message)
  return parsed.value
}

function optString(obj: Record<string, unknown>, key: string, tool: string): string | null {
  const raw = ownProp(obj, key)
  if (raw === undefined || raw === null) return null
  const parsed = nonEmptyString(raw, `${tool}.${key}`)
  if (!parsed.ok) throw new Error(parsed.message)
  return parsed.value
}

function optBool(obj: Record<string, unknown>, key: string, tool: string): boolean {
  const raw = ownProp(obj, key)
  if (raw === undefined || raw === null) return false
  const parsed = booleanField(raw, `${tool}.${key}`)
  if (!parsed.ok) throw new Error(parsed.message)
  return parsed.value
}

function optEnum<const T extends readonly string[]>(
  obj: Record<string, unknown>,
  key: string,
  allowed: T,
  tool: string,
): T[number] | null {
  const raw = ownProp(obj, key)
  if (raw === undefined || raw === null) return null
  const parsed = enumOf(raw, allowed, `${tool}.${key}`)
  if (!parsed.ok) throw new Error(parsed.message)
  return parsed.value
}

function reqEnum<const T extends readonly string[]>(
  obj: Record<string, unknown>,
  key: string,
  allowed: T,
  tool: string,
): T[number] {
  const parsed = enumOf(ownProp(obj, key), allowed, `${tool}.${key}`)
  if (!parsed.ok) throw new Error(parsed.message)
  return parsed.value
}

function pushOptFlag(argv: string[], flag: string, value: string | null): void {
  if (value !== null) argv.push(flag, value)
}

function allowedAttachmentRoots(ctx: HostLoggerContext): string[] {
  const stateDir = hostStateDirOf(ctx)
  if (!stateDir) return []
  return [path.join(stateDir, 'attachments')]
}

function resolveContainedPath(
  raw: string,
  label: string,
  baseDir: string,
  extraRoots: readonly string[],
  rejectLeadingDash = true,
): string {
  const trimmed = raw.trim()
  if (trimmed === '') throw new Error(`${label} must be a non-empty path`)
  if (rejectLeadingDash && trimmed.startsWith('-')) {
    throw new Error(`${label} must not start with '-'`)
  }
  const resolved = path.isAbsolute(trimmed) ? path.resolve(trimmed) : path.resolve(baseDir, trimmed)
  const roots = [baseDir, ...extraRoots]
  if (!roots.some(root => insidePath(root, resolved))) {
    throw new Error(`${label} escapes allowed workspace or case roots`)
  }
  return canonicalPath(resolved)
}

function parseJsonOrNull(text: string): Record<string, unknown> | unknown[] | null {
  const trimmed = text.trim()
  if (trimmed === '' || (!trimmed.startsWith('{') && !trimmed.startsWith('['))) return null
  try {
    const parsed: unknown = JSON.parse(trimmed)
    if (Array.isArray(parsed)) {
      const items: unknown[] = []
      for (const item of parsed) items.push(item)
      return items
    }
    const obj = plainObject(parsed)
    return obj.ok ? obj.value : null
  } catch (error) {
    if (error instanceof SyntaxError) return null
    throw error
  }
}

async function runBsimCli(
  argv: readonly string[],
  cwd: string,
  action: string,
  expectJson: boolean,
  signal?: unknown,
): Promise<{ ok: true; action: string; data: Record<string, unknown> | unknown[] | null; text: string }> {
  const cliPath = path.join(packRoot(), 'scripts/bsim/cli.mjs')
  try {
    const { stdout } = await execFileAsync(process.execPath, [cliPath, ...argv], {
      cwd,
      shell: false,
      timeout: CLI_TIMEOUT_MS,
      ...(signal instanceof AbortSignal ? { signal } : {}),
      maxBuffer: MAX_OUTPUT_BUFFER,
      windowsHide: true,
    })
    const text = stdout.trim()
    return {
      ok: true,
      action,
      data: expectJson ? parseJsonOrNull(text) : null,
      text,
    }
  } catch (error) {
    const rec = isRecord(error) ? error : null
    const stderr = typeof rec?.stderr === 'string' ? rec.stderr.trim() : ''
    const stdout = typeof rec?.stdout === 'string' ? rec.stdout.trim() : ''
    const fallback = typeof rec?.message === 'string' ? rec.message : 'bsim CLI invocation failed'
    const detail = (stderr || stdout || fallback).slice(0, MAX_ERROR_DETAIL)
    throw new Error(`bsim ${action} failed: ${detail}`)
  }
}

function buildCaseArgv(
  args: Record<string, unknown>,
  action: (typeof CASE_ACTIONS)[number],
  agent: unknown,
  resolvers: DeepToolResolvers,
): { argv: string[]; cwd: string; expectJson: boolean } {
  const tool = 'bizsim_case'
  if (action === 'list') {
    const ws = resolvers.requireWorkspace(agent)
    return { argv: ['list', '--workspace', ws, '--json'], cwd: ws, expectJson: true }
  }
  if (action === 'ingest') {
    const ws = resolvers.requireWorkspace(agent)
    const rawSource = reqString(args, 'source', tool)
    const source = resolveContainedPath(rawSource, `${tool}.source`, ws, allowedAttachmentRoots(resolvers.ctx))
    return { argv: ['ingest', source, '--workspace', ws, '--json'], cwd: ws, expectJson: true }
  }
  if (action === 'init') {
    const ws = resolvers.requireWorkspace(agent)
    const extraRoots = allowedAttachmentRoots(resolvers.ctx)
    const rawBp = optString(args, 'bp', tool)
    const rawInbox = optString(args, 'inbox', tool)
    if (rawBp !== null && rawInbox !== null) throw new Error('bizsim_case.init accepts either bp or inbox, not both')
    if (rawBp === null && rawInbox === null) throw new Error('bizsim_case.init requires bp or inbox')
    const argv = ['init', '--workspace', ws]
    if (rawBp !== null) argv.push('--bp', resolveContainedPath(rawBp, `${tool}.bp`, ws, extraRoots))
    if (rawInbox !== null) argv.push('--inbox', resolveContainedPath(rawInbox, `${tool}.inbox`, ws, extraRoots))
    pushOptFlag(argv, '--slug', optString(args, 'slug', tool))
    pushOptFlag(argv, '--type', optEnum(args, 'type', RUN_TYPES, tool))
    pushOptFlag(argv, '--method', optString(args, 'method', tool))
    pushOptFlag(argv, '--language', optEnum(args, 'language', LANGUAGES, tool))
    pushOptFlag(argv, '--question', optString(args, 'question', tool))
    return { argv, cwd: ws, expectJson: true }
  }
  const runDir = resolvers.requireActiveRunDir(agent)
  if (action === 'digest') return { argv: ['digest', runDir], cwd: runDir, expectJson: false }
  if (action === 'method_set') {
    const argv = ['method', 'set', runDir, '--method', reqString(args, 'method', tool)]
    pushOptFlag(argv, '--reason', optString(args, 'reason', tool))
    argv.push('--json')
    return { argv, cwd: runDir, expectJson: true }
  }
  if (action === 'session') {
    const id = optString(args, 'id', tool) ?? resolvers.sessionIdOf(agent)
    if (!id) throw new Error('bizsim_case.session requires a session id')
    const argv = ['session', runDir, '--id', id]
    if (optBool(args, 'takeover', tool)) argv.push('--takeover')
    return { argv, cwd: runDir, expectJson: true }
  }
  const kind = reqEnum(args, 'kind', SCAFFOLD_KINDS, tool)
  const argv = ['scaffold', kind, runDir]
  pushOptFlag(argv, '--lane', optEnum(args, 'lane', PEV_LANES, tool))
  pushOptFlag(argv, '--candidate', optString(args, 'candidate', tool))
  const rawIter = ownProp(args, 'iter')
  if (rawIter !== undefined && rawIter !== null) {
    const iter = integerInRange(rawIter, 1, 3, `${tool}.iter`)
    if (!iter.ok) throw new Error(iter.message)
    argv.push('--iter', String(iter.value))
  }
  pushOptFlag(argv, '--level', optEnum(args, 'level', CANDIDATE_LEVELS, tool))
  if (optBool(args, 'write', tool)) argv.push('--write')
  argv.push('--json')
  return { argv, cwd: runDir, expectJson: true }
}

function buildResearchArgv(
  args: Record<string, unknown>,
  runDir: string,
  ws: string | null,
): { argv: string[]; cwd: string; expectJson: boolean } {
  const tool = 'bizsim_project'
  const rawSub = ownProp(args, 'subcommand')
  if (rawSub === 'approve') {
    throw new Error('research approval is reserved for a human decision checkpoint')
  }
  const sub = reqEnum(args, 'subcommand', RESEARCH_SUBCOMMANDS, tool)
  if (sub === 'plan') {
    const extraRoots = ws ? [ws] : []
    const file = resolveContainedPath(reqString(args, 'file', tool), `${tool}.file`, runDir, extraRoots)
    return { argv: ['research', 'plan', runDir, '--file', file], cwd: runDir, expectJson: false }
  }
  if (sub === 'record') {
    const argv = [
      'research', 'record', runDir,
      '--url', reqString(args, 'url', tool),
      '--sha256', reqString(args, 'sha256', tool),
      '--retrieved-at', reqString(args, 'retrieved_at', tool),
      '--license', reqString(args, 'license', tool),
      '--freshness', reqString(args, 'freshness', tool),
      '--quality', reqString(args, 'quality', tool),
    ]
    pushOptFlag(argv, '--note', optString(args, 'note', tool))
    return { argv, cwd: runDir, expectJson: false }
  }
  const argv = [
    'research', 'accept', runDir,
    '--source', reqString(args, 'source', tool),
    '--reviewer', reqString(args, 'reviewer', tool),
  ]
  return { argv, cwd: runDir, expectJson: false }
}

function buildProjectArgv(
  args: Record<string, unknown>,
  action: (typeof PROJECT_ACTIONS)[number],
  agent: unknown,
  resolvers: DeepToolResolvers,
): { argv: string[]; cwd: string; expectJson: boolean } {
  const tool = 'bizsim_project'
  const runDir = resolvers.requireActiveRunDir(agent)
  if (action === 'research') {
    let ws: string | null = null
    try { ws = resolvers.requireWorkspace(agent) } catch { ws = null }
    return buildResearchArgv(args, runDir, ws)
  }
  const write = optBool(args, 'write', tool)
  if (action === 'basis_seed_sources') {
    const argv = ['basis', runDir, '--seed-sources']
    if (write) argv.push('--write')
    argv.push('--json')
    return { argv, cwd: runDir, expectJson: true }
  }
  if (action === 'basis_write') {
    return { argv: ['basis', runDir, '--write', '--json'], cwd: runDir, expectJson: true }
  }
  if (action === 'panel_brief') {
    const argv = ['panel', 'brief', runDir]
    if (write) argv.push('--write')
    argv.push('--json')
    return { argv, cwd: runDir, expectJson: true }
  }
  if (action === 'panel_tally') {
    const argv = ['panel', 'tally', runDir]
    if (write) argv.push('--write')
    argv.push('--json')
    return { argv, cwd: runDir, expectJson: true }
  }
  if (action === 'brief_write') {
    const argv = ['brief', runDir, '--write']
    if (optBool(args, 'sync_facts', tool)) argv.push('--sync-facts')
    argv.push('--json')
    return { argv, cwd: runDir, expectJson: true }
  }
  return { argv: ['brief', runDir, '--sync-final', '--json'], cwd: runDir, expectJson: true }
}

function parseCandidatesFlag(raw: unknown, tool: string): string | null {
  if (raw === undefined || raw === null) return null
  if (typeof raw === 'string') {
    const parsed = nonEmptyString(raw, `${tool}.candidates`)
    if (!parsed.ok) throw new Error(parsed.message)
    return parsed.value
  }
  const arr = stringArray(raw, `${tool}.candidates`, { nonEmptyItems: true })
  if (!arr.ok) throw new Error(arr.message)
  if (arr.value.length === 0) throw new Error(`${tool}.candidates must not be empty`)
  return arr.value.join(',')
}

function buildTransitionArgv(
  args: Record<string, unknown>,
  action: (typeof TRANSITION_ACTIONS)[number],
  agent: unknown,
  resolvers: DeepToolResolvers,
): { argv: string[]; cwd: string; expectJson: boolean } {
  const tool = 'bizsim_transition'
  const runDir = resolvers.requireActiveRunDir(agent)
  if (action === 'advance') {
    return { argv: ['advance', runDir, '--to', reqString(args, 'to', tool)], cwd: runDir, expectJson: true }
  }
  if (action === 'block') {
    return { argv: ['block', runDir, '--reason', reqString(args, 'reason', tool)], cwd: runDir, expectJson: false }
  }
  if (action === 'publish') {
    return { argv: ['publish', runDir], cwd: runDir, expectJson: true }
  }
  const rawType = ownProp(args, 'type')
  if (rawType === 'research_approve') {
    throw new Error('research approval is reserved for a human decision checkpoint')
  }
  const decideType = reqEnum(args, 'type', DECIDE_TYPES, tool)
  const argv = ['decide', runDir, '--type', decideType, '--option', reqString(args, 'option', tool)]
  pushOptFlag(argv, '--candidate', optString(args, 'candidate', tool))
  pushOptFlag(argv, '--candidates', parseCandidatesFlag(ownProp(args, 'candidates'), tool))
  pushOptFlag(argv, '--digest', optString(args, 'digest', tool))
  pushOptFlag(argv, '--owner', optEnum(args, 'owner', DECISION_OWNERS, tool))
  pushOptFlag(argv, '--note', optString(args, 'note', tool))
  pushOptFlag(argv, '--call-id', optString(args, 'call_id', tool))
  if (optBool(args, 'authorize_candidates', tool)) argv.push('--authorize-candidates')
  return { argv, cwd: runDir, expectJson: false }
}

/** Build the Lead `bizsim_case` tool covering workspace init/list/ingest and active-case session/scaffold/digest/method_set. */
export function buildCaseTool(resolvers: DeepToolResolvers): DeepToolDefinition {
  return {
    name: 'bizsim_case',
    description:
      'Manage BizSim cases through the canonical bsim CLI (shell disabled). Workspace actions: init, list, ingest. Active-case actions: session, scaffold, digest, method_set.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['action'],
      properties: {
        action: { type: 'string', enum: [...CASE_ACTIONS] },
        slug: { type: 'string' },
        bp: { type: 'string' },
        inbox: { type: 'string' },
        source: { type: 'string' },
        type: { type: 'string', enum: [...RUN_TYPES] },
        method: { type: 'string' },
        reason: { type: 'string' },
        language: { type: 'string', enum: [...LANGUAGES] },
        question: { type: 'string' },
        id: { type: 'string' },
        takeover: { type: 'boolean' },
        kind: { type: 'string', enum: [...SCAFFOLD_KINDS] },
        lane: { type: 'string', enum: [...PEV_LANES] },
        candidate: { type: 'string' },
        iter: { type: 'integer', minimum: 1, maximum: 3 },
        level: { type: 'string', enum: [...CANDIDATE_LEVELS] },
        write: { type: 'boolean' },
      },
    },
    output: { schema: DEEP_TOOL_OUTPUT_SCHEMA, render: renderDeepOutput },
    isConcurrencySafe: args => resolvers.isReadOnly('bizsim_case', args),
    execute: async (rawArgs, exec) => {
      const args = decodeArgsObject(rawArgs, 'bizsim_case')
      const action = reqEnum(args, 'action', CASE_ACTIONS, 'bizsim_case')
      const { argv, cwd, expectJson } = buildCaseArgv(args, action, exec.agent, resolvers)
      const res = await runBsimCli(argv, cwd, action, expectJson, exec.signal)
      if (action === 'init') resolvers.onWorkspaceChanged?.(exec.agent)
      return res
    },
  }
}

/** Build the Lead `bizsim_project` tool covering deterministic projections and research capture/acceptance. */
export function buildProjectTool(resolvers: DeepToolResolvers): DeepToolDefinition {
  return {
    name: 'bizsim_project',
    description:
      'Run deterministic BizSim projections (basis_seed_sources, basis_write, panel_brief, panel_tally, brief_write, brief_sync_final) and research plan/record/accept via the canonical bsim CLI.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['action'],
      properties: {
        action: { type: 'string', enum: [...PROJECT_ACTIONS] },
        write: { type: 'boolean' },
        sync_facts: { type: 'boolean' },
        subcommand: { type: 'string', enum: [...RESEARCH_SUBCOMMANDS] },
        file: { type: 'string' },
        url: { type: 'string' },
        sha256: { type: 'string' },
        retrieved_at: { type: 'string' },
        license: { type: 'string' },
        freshness: { type: 'string' },
        quality: { type: 'string' },
        note: { type: 'string' },
        source: { type: 'string' },
        reviewer: { type: 'string' },
      },
    },
    output: { schema: DEEP_TOOL_OUTPUT_SCHEMA, render: renderDeepOutput },
    isConcurrencySafe: args => resolvers.isReadOnly('bizsim_project', args),
    execute: async (rawArgs, exec) => {
      const args = decodeArgsObject(rawArgs, 'bizsim_project')
      const action = reqEnum(args, 'action', PROJECT_ACTIONS, 'bizsim_project')
      const { argv, cwd, expectJson } = buildProjectArgv(args, action, exec.agent, resolvers)
      return runBsimCli(argv, cwd, action, expectJson, exec.signal)
    },
  }
}

/** Build the Lead `bizsim_transition` tool covering governed decide, advance, block, and publish verbs. */
export function buildTransitionTool(resolvers: DeepToolResolvers): DeepToolDefinition {
  return {
    name: 'bizsim_transition',
    description:
      'Record governed BizSim transitions (decide, advance, block, publish) through the canonical bsim CLI (shell disabled). Human-only research approval is refused.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['action'],
      properties: {
        action: { type: 'string', enum: [...TRANSITION_ACTIONS] },
        type: { type: 'string', enum: [...DECIDE_TYPES] },
        option: { type: 'string' },
        candidate: { type: 'string' },
        candidates: {
          oneOf: [
            { type: 'string' },
            { type: 'array', items: { type: 'string' } },
          ],
        },
        digest: { type: 'string' },
        owner: { type: 'string', enum: [...DECISION_OWNERS] },
        note: { type: 'string' },
        call_id: { type: 'string' },
        authorize_candidates: { type: 'boolean' },
        to: { type: 'string' },
        reason: { type: 'string' },
      },
    },
    output: { schema: DEEP_TOOL_OUTPUT_SCHEMA, render: renderDeepOutput },
    isConcurrencySafe: () => false,
    execute: async (rawArgs, exec) => {
      const args = decodeArgsObject(rawArgs, 'bizsim_transition')
      const action = reqEnum(args, 'action', TRANSITION_ACTIONS, 'bizsim_transition')
      const { argv, cwd, expectJson } = buildTransitionArgv(args, action, exec.agent, resolvers)
      return runBsimCli(argv, cwd, action, expectJson, exec.signal)
    },
  }
}
