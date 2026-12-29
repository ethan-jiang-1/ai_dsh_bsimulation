import { useEffect, useState, type ReactElement } from 'react'
import { reportClientWarn } from '../contract/diagnostics.ts'
import { DshButton, DshStateDot, DshTag, DshTextShimmer, dshIcon } from '../contract/dsh-primitives.tsx'
import { subagentChatAddress } from '../contract/process-labels.ts'
import { cwdKey, getCachedProjection, onStoreData, store, usePassiveProjection } from '../contract/store.ts'
import { cachedStudioVerdicts, onStudioVerdicts } from '../contract/studio-store.ts'
import { text, tr, trParams, verdictLabel } from '../contract/style.ts'
import {
  asList,
  isArrayOf,
  type ClientPluginContext,
  type LocaleGetter,
  type OpenDocumentFn,
  type OpenResourceFn,
  type ProjectionData,
  type SessionsSnapshot,
  type StudioVerdictRow,
  type SubagentCatalogItem,
  type TagTone,
  type Translator,
} from '../contract/types.ts'

export const EXPERT_TOOL_NAMES = ['analyst', 'critic', 'panelist', 'validator'] as const
export const BIZSIM_TYPED_TOOL_NAMES = [
  'bizsim_calc',
  'bizsim_methods',
  'bizsim_state',
  'bizsim_check',
  'bizsim_case',
  'bizsim_project',
  'bizsim_transition',
] as const

const TYPED_TOOL_ICONS: Readonly<Record<string, string>> = {
  bizsim_calc: 'IconDataOutlineRegular',
  bizsim_methods: 'IconSearchOutlineRegular',
  bizsim_state: 'IconDatabaseOutlineRegular',
  bizsim_check: 'IconChecklistOutlineRegular',
  bizsim_case: 'IconFolderOpenOutlineRegular',
  bizsim_project: 'IconLayersOutlineRegular',
  bizsim_transition: 'IconCheckCircleOutlineRegular',
}

const ROLE_ICONS: Readonly<Record<string, string>> = {
  analyst: 'IconSearchOutlineRegular',
  critic: 'IconWarningOutlineRegular',
  panelist: 'IconUsersOutlineRegular',
  validator: 'IconChecklistOutlineRegular',
}

interface PartialArgsReader {
  text?: ((key: string) => string | undefined) | undefined
  value?: ((key: string) => unknown) | undefined
  keys?: (() => readonly string[]) | undefined
}

export interface ToolCallBlockLike {
  phase?: string | undefined
  kind?: string | undefined
  isError?: boolean | undefined
  time?: number | undefined
  callTime?: number | undefined
  args?: Record<string, unknown> | PartialArgsReader | undefined
  argsRaw?: string | undefined
  call?: {
    args?: Record<string, unknown> | PartialArgsReader | undefined
    argsRaw?: string | undefined
    time?: number | undefined
  } | undefined
  meta?: {
    subagentId?: string | undefined
    name?: string | undefined
    mode?: string | undefined
  } | undefined
  content?: readonly { type?: string | undefined; text?: string | undefined }[] | undefined
}

function readPartialArgs(args: unknown): Record<string, unknown> | null {
  if (!args || typeof args !== 'object') return null
  const reader = args as PartialArgsReader
  if (typeof reader.text !== 'function' && typeof reader.value !== 'function') return null
  const out: Record<string, unknown> = {}
  const keys = typeof reader.keys === 'function' ? reader.keys() : ['description', 'prompt']
  for (const k of keys) {
    const str = typeof reader.text === 'function' ? reader.text(k) : undefined
    if (str !== undefined) {
      out[k] = str
    } else if (typeof reader.value === 'function') {
      const val = reader.value(k)
      if (val !== undefined) out[k] = val
    }
  }
  return out
}

export function parseToolCallArgs(block: ToolCallBlockLike | null | undefined): Record<string, unknown> {
  if (!block || typeof block !== 'object') return {}
  if (block.phase === 'preparing') return {}
  const call = 'kind' in block ? block.call : undefined
  const rawArgs = block.args !== undefined ? block.args : call?.args
  const partial = readPartialArgs(rawArgs)
  if (partial && Object.keys(partial).length > 0) return partial
  if (rawArgs && typeof rawArgs === 'object' && !Array.isArray(rawArgs) && !partial) {
    return rawArgs as Record<string, unknown>
  }
  const argsRaw = typeof block.argsRaw === 'string' ? block.argsRaw : call?.argsRaw
  if (typeof argsRaw !== 'string' || !argsRaw.trim()) return {}
  try {
    const parsed: unknown = JSON.parse(argsRaw)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {}
  } catch (err: unknown) {
    if (err instanceof SyntaxError) return {}
    reportClientWarn('tool args parse', err)
    return {}
  }
}

function extractSubagentReceipt(block: ToolCallBlockLike | null | undefined): { ref: string; kind: 'id' | 'name' } | null {
  if (!block || typeof block !== 'object') return null
  if (typeof block.meta?.subagentId === 'string' && block.meta.subagentId.trim()) {
    return { ref: block.meta.subagentId.trim(), kind: 'id' }
  }
  if (typeof block.meta?.name === 'string' && block.meta.name.trim()) {
    return { ref: block.meta.name.trim(), kind: 'name' }
  }
  if (!isArrayOf(block.content)) return null
  for (const item of block.content) {
    if (item.type === 'text' && typeof item.text === 'string') {
      const trimmed = item.text.trim()
      const legacyMatch = trimmed.match(/^started background subagent job (\S+)$/)
      if (legacyMatch?.[1]) return { ref: legacyMatch[1], kind: 'id' }
      const namedMatch = trimmed.match(/^started subagent (\S+)$/)
      if (namedMatch?.[1]) return { ref: namedMatch[1], kind: 'name' }
    }
  }
  return null
}

export function extractSubagentRef(block: ToolCallBlockLike | null | undefined): string | null {
  return extractSubagentReceipt(block)?.ref ?? null
}

export const extractSubagentId = extractSubagentRef

const ARTIFACT_RE = new RegExp(
  '\\b((?:frame|basis|research|scenarios|candidates|panel|assessment|decisions|deliverables)'
  + '\\/[A-Za-z0-9._/-]+\\.(?:md|json|txt))\\b',
)

export function extractArtifactPath(prompt: unknown): string | null {
  if (typeof prompt !== 'string' || !prompt) return null
  const m = prompt.match(ARTIFACT_RE)
  const rel = m?.[1]
  if (!rel) return null
  if (rel.includes('..') || rel.includes('\\') || rel.includes('://') || rel.startsWith('/')) {
    return null
  }
  return rel
}

const ARTIFACT_PREFIX_KEYS: readonly (readonly [string, string])[] = [
  ['panel/verdicts/', 'tool.artifact.verdict'],
  ['basis/', 'tool.artifact.basis'],
  ['scenarios/', 'tool.artifact.scenarios'],
  ['assessment/', 'tool.artifact.assessment'],
  ['panel/', 'tool.artifact.panel'],
  ['deliverables/', 'tool.artifact.deliverables'],
  ['candidates/', 'tool.artifact.candidates'],
  ['decisions/', 'tool.artifact.decisions'],
  ['research/', 'tool.artifact.research'],
  ['frame/', 'tool.artifact.frame'],
]

export function artifactLabelKey(rel: unknown): string {
  if (typeof rel !== 'string' || !rel) return 'tool.openArtifact'
  for (const [prefix, key] of ARTIFACT_PREFIX_KEYS) {
    if (rel.startsWith(prefix)) return key
  }
  return 'tool.openArtifact'
}

export interface ExpertToolCardProps {
  t?: Translator | undefined
  locale?: LocaleGetter | string | undefined
  toolName?: string | undefined
  block?: ToolCallBlockLike | undefined
  phase?: string | undefined
  sessionId?: string | undefined
  cwd?: string | undefined
  runPath?: string | undefined
  cachedVerdicts?: readonly StudioVerdictRow[] | undefined
  useSessions?: (<R>(selector: (state: SessionsSnapshot) => R) => R) | undefined
  useProjection?: ((key: string) => unknown) | undefined
  useSessionStatus?: (
    <R>(selector: (statuses: Map<string, { running?: boolean }> | Record<string, { running?: boolean }>) => R) => R
  ) | undefined
  openResource?: OpenResourceFn | undefined
  openDocument?: OpenDocumentFn | undefined
  openBrief?: (() => void) | undefined
  openFile?: ((path: string) => void) | undefined
}

function cachedProjectionOf(props: ExpertToolCardProps, passiveData: ProjectionData | null): ProjectionData | null {
  if (passiveData) return passiveData
  const key = cwdKey(props, props.cwd)
  return key ? (store[key]?.data ?? null) : null
}

function cachedRunPathOf(props: ExpertToolCardProps, cachedProj: ProjectionData | null): string {
  if (typeof props.runPath === 'string' && props.runPath) return props.runPath.replace(/\/+$/, '')
  if (typeof cachedProj?.run?.path === 'string' && cachedProj.run.path) {
    return cachedProj.run.path.replace(/\/+$/, '')
  }
  return ''
}

function truncateLine(raw: string, maxLen = 96): string {
  const clean = raw.replace(/\s+/g, ' ').trim()
  return clean.length > maxLen ? `${clean.slice(0, maxLen - 1)}…` : clean
}

function validatorSummaryOf(
  t: Translator,
  proj: ProjectionData | null,
): { tag: { tone: TagTone; label: string } | null; line: string | null } {
  const v = proj?.reliability?.validation
  const verdict = typeof v?.verdict === 'string' ? v.verdict : ''
  if (!verdict || verdict === 'missing' || verdict === 'na' || verdict === 'unreadable') {
    return { tag: null, line: null }
  }
  const tone: TagTone = verdict === 'pass' ? 'success' : (verdict === 'fail' ? 'danger' : 'warn')
  const parts: string[] = []
  if (typeof v?.hooks_passed === 'number' && typeof v.hooks_total === 'number') {
    parts.push(trParams(t, 'tool.validator.checks', { passed: v.hooks_passed, total: v.hooks_total }))
  }
  const f = v?.findings_by_severity
  if (f && typeof f === 'object') {
    const sum = f.critical + f.major + f.minor
    parts.push(sum > 0
      ? trParams(t, 'tool.validator.findings', { critical: f.critical, major: f.major, minor: f.minor })
      : tr(t, 'tool.validator.noFindings'))
  }
  return {
    tag: { tone, label: tr(t, `process.verdict.${verdict}`, verdict) },
    line: parts.length > 0 ? parts.join(' · ') : null,
  }
}

function criticSummaryOf(
  t: Translator,
  proj: ProjectionData | null,
): { tag: { tone: TagTone; label: string } | null; line: string | null } {
  const redTeam = asList(proj?.brief?.against?.red_team)
  const dissent = asList(proj?.brief?.against?.dissent)
  if (!redTeam.length && !dissent.length) return { tag: null, line: null }
  const tagLabel = redTeam.length && dissent.length
    ? trParams(t, 'tool.critic.tag', { red: redTeam.length, dissent: dissent.length })
    : (redTeam.length
      ? trParams(t, 'tool.critic.tagRed', { red: redTeam.length })
      : trParams(t, 'tool.critic.tagDissent', { dissent: dissent.length }))
  const lead = text(redTeam[0]?.failure_mode, text(dissent[0]?.claim, ''))
  return {
    tag: { tone: 'warn', label: tagLabel },
    line: lead ? truncateLine(lead) : null,
  }
}

function roleSummaryOf(
  t: Translator,
  toolName: string,
  phase: string,
  isError: boolean,
  proj: ProjectionData | null,
): { tag: { tone: TagTone; label: string } | null; line: string | null } {
  if (phase !== 'result' || isError) return { tag: null, line: null }
  if (toolName === 'validator') return validatorSummaryOf(t, proj)
  if (toolName === 'critic') return criticSummaryOf(t, proj)
  return { tag: null, line: null }
}

function openExpertArtifact(props: ExpertToolCardProps, artifactRel: string, runPath: string): void {
  if (props.sessionId && runPath && typeof props.openDocument === 'function') {
    if (props.openDocument(props.sessionId, runPath, artifactRel)) return
  }
  if (typeof props.openFile !== 'function') return
  props.openFile(runPath ? `${runPath}/${artifactRel}` : artifactRel)
}

function verdictTone(verdict?: string): TagTone {
  if (verdict === 'support' || verdict === 'strong_support') return 'success'
  if (verdict === 'oppose' || verdict === 'strong_oppose') return 'danger'
  if (verdict === 'conditional') return 'warn'
  return 'neutral'
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function matchVerdictByPath(verdicts: readonly StudioVerdictRow[], prompt: unknown): StudioVerdictRow | null {
  if (typeof prompt !== 'string' || !prompt) return null
  const match = prompt.match(/\bpanel\/verdicts\/([a-z0-9._-]+)\.json\b/i)
  const target = match?.[1]?.toLowerCase()
  if (!target) return null
  return verdicts.find(row => row.lens && row.lens.toLowerCase() === target) ?? null
}

function matchVerdictByWordBoundary(verdicts: readonly StudioVerdictRow[], source: string): StudioVerdictRow | null {
  if (!source) return null
  const sorted = verdicts.slice().sort((a, b) => (b.lens ?? '').length - (a.lens ?? '').length)
  for (const row of sorted) {
    if (!row.lens) continue
    const re = new RegExp(`(?:^|[^a-z0-9_])${escapeRegex(row.lens)}(?:$|[^a-z0-9_])`, 'i')
    if (re.test(source)) return row
  }
  return null
}

function cachedPanelistVerdict(props: ExpertToolCardProps, args: Record<string, unknown>): StudioVerdictRow | null {
  if (props.toolName !== 'panelist') return null
  const key = cwdKey(props, props.cwd)
  const verdicts = isArrayOf(props.cachedVerdicts)
    ? props.cachedVerdicts
    : asList(cachedStudioVerdicts(key))
  if (!verdicts.length) return null
  return matchVerdictByPath(verdicts, args.prompt)
    ?? matchVerdictByWordBoundary(verdicts, text(args.description, ''))
    ?? matchVerdictByWordBoundary(verdicts, text(args.prompt, ''))
}

function elapsedLabel(t: Translator, block: ToolCallBlockLike, phase: string): string | null {
  if (phase !== 'result') return null
  const endTs = typeof block.time === 'number' ? block.time : null
  const startTs = typeof block.callTime === 'number'
    ? block.callTime
    : (typeof block.call?.time === 'number' ? block.call.time : null)
  if (endTs === null || startTs === null || !Number.isFinite(endTs) || !Number.isFinite(startTs) || endTs < startTs) return null
  const sec = Math.max(0, (endTs - startTs) / 1000)
  const formatted = sec >= 10 ? `${Math.round(sec)}s` : `${sec.toFixed(1)}s`
  return `${tr(t, 'tool.elapsed')} ${formatted}`
}

export function ExpertToolCard(props: ExpertToolCardProps): ReactElement {
  const t: Translator = props.t ?? (k => k)
  const toolName = props.toolName && (EXPERT_TOOL_NAMES as readonly string[]).includes(props.toolName)
    ? props.toolName
    : 'analyst'
  const cacheKey = cwdKey(props, props.cwd)
  const passive = usePassiveProjection(props.sessionId)
  const [, setCacheTick] = useState(0)
  useEffect(() => {
    if (!cacheKey) return undefined
    const bumpTick = (changedKey: string): void => {
      if (changedKey === cacheKey) setCacheTick(v => v + 1)
    }
    const offData = onStoreData(bumpTick)
    const offVerdicts = toolName === 'panelist' ? onStudioVerdicts(bumpTick) : () => {}
    return () => {
      offData()
      offVerdicts()
    }
  }, [cacheKey, toolName])

  const block = props.block ?? {}
  const phase = props.phase ?? ('kind' in block ? 'result' : (block.phase === 'preparing' ? 'preparing' : 'start'))
  const args = parseToolCallArgs(block)
  const receipt = phase === 'result' ? extractSubagentReceipt(block) : null
  const childRef = receipt ? receipt.ref : null
  const hasExplicitShortName = Boolean(typeof block.meta?.name === 'string' && block.meta.name.trim())
  const hasRuntimeHooks = typeof props.useSessions === 'function' || typeof props.useProjection === 'function'
  const liveCatalog = typeof props.useProjection === 'function'
    ? (props.useProjection('subagentCatalog') as readonly SubagentCatalogItem[] | undefined)
    : undefined

  const resolveFromCatalog = (
    catalog: readonly SubagentCatalogItem[] | null | undefined,
    byId: Readonly<Record<string, import('../contract/types.ts').SessionSummary | undefined>> | null | undefined,
  ): { child: import('../contract/types.ts').SessionSummary | null; resolvedId: string | null; catalogMode: string | null } => {
    const entry = childRef && isArrayOf(catalog)
      ? catalog.find(item => item.id === childRef || item.name === childRef) ?? null
      : null
    if (entry?.mode === 'external') return { child: null, resolvedId: null, catalogMode: entry.mode }
    if (typeof entry?.id === 'string' && entry.id) {
      return { child: byId ? (byId[entry.id] ?? null) : null, resolvedId: entry.id, catalogMode: entry.mode ?? null }
    }
    const knownById = Boolean(childRef && byId?.[childRef])
    const allowDirectFallback = !hasExplicitShortName && (
      receipt?.kind === 'id'
      || knownById
      || !hasRuntimeHooks
    )
    const resolvedId = allowDirectFallback ? childRef : null
    return {
      child: resolvedId && byId ? (byId[resolvedId] ?? null) : null,
      resolvedId,
      catalogMode: null,
    }
  }

  const sessionInfo = typeof props.useSessions === 'function'
    ? props.useSessions((state) => {
      const sessionsCatalog = props.sessionId
        ? state.projectionsBySession?.[props.sessionId]?.values?.subagentCatalog ?? null
        : null
      const catalog = isArrayOf(liveCatalog) && liveCatalog.length > 0 ? liveCatalog : sessionsCatalog
      return resolveFromCatalog(catalog, state.byId ?? null)
    })
    : resolveFromCatalog(isArrayOf(liveCatalog) ? liveCatalog : null, null)

  const childId = sessionInfo.resolvedId
  const childSession = sessionInfo.child
  const childStatus = typeof props.useSessionStatus === 'function'
    ? props.useSessionStatus((statuses) => {
      if (!childId) return null
      return statuses instanceof Map ? (statuses.get(childId) ?? null) : (statuses[childId] ?? null)
    })
    : null
  const isError = phase === 'result' && Boolean(block.isError)
  const hasStatusRunning = typeof childStatus?.running === 'boolean'
  const childRunning = !isError && Boolean(
    hasStatusRunning
      ? childStatus.running
      : (childSession && (childSession.running === true || childSession.status === 'running' || childSession.status === 'streaming')),
  )
  const isRunning = !isError && (phase === 'preparing' || phase === 'start' || childRunning)
  const dotState = isError ? 'blocked' : (isRunning ? 'active' : 'done')
  const statusKey = isError ? 'tool.status.error' : (isRunning ? 'tool.status.running' : 'tool.status.done')
  const statusLabel = tr(t, statusKey)
  const desc = text(args.description, '')
  const artifactRel = extractArtifactPath(args.prompt)
  const cachedProj = cachedProjectionOf(props, passive?.data ?? null)
  const runPath = cachedRunPathOf(props, cachedProj)
  const duration = elapsedLabel(t, block, phase)
  const panelVerdict = cachedPanelistVerdict(props, args)
  const roleSummary = roleSummaryOf(t, toolName, phase, isError, cachedProj)
  const badgeTag = panelVerdict?.verdict
    ? { tone: verdictTone(panelVerdict.verdict), label: verdictLabel(t, panelVerdict.verdict) }
    : roleSummary.tag
  const childMode = sessionInfo.catalogMode
    ?? block.meta?.mode
    ?? childSession?.subagent?.address?.mode
    ?? 'continuable'
  const canInspectChild = Boolean(childId && props.sessionId && typeof props.openResource === 'function')
  const canOpenArtifact = Boolean(artifactRel && (typeof props.openFile === 'function' || (typeof props.openDocument === 'function' && runPath && props.sessionId)))
  const showSkeleton = !isError && (phase === 'preparing' || phase === 'start')

  return (
    <div className={`bsim-expert-card${isError ? ' bsim-expert-card--error' : ''}`} data-expert-role={toolName}>
      <div className="bsim-expert-head">
        <span className="bsim-expert-role">
          <DshStateDot state={dotState} size={7} />
          {dshIcon(ROLE_ICONS[toolName] ?? 'IconSearchOutlineRegular', { size: 14 })}
          <DshTag tone={isError ? 'danger' : (toolName === 'critic' ? 'warn' : 'info')}>
            {tr(t, `tool.role.${toolName}`)}
          </DshTag>
          <DshTextShimmer active={isRunning} className="bsim-expert-status">{statusLabel}</DshTextShimmer>
          {duration ? <span className="bsim-note" style={{ margin: 0 }}>{duration}</span> : null}
        </span>
        {badgeTag
          ? <DshTag tone={badgeTag.tone}>{badgeTag.label}</DshTag>
          : null}
      </div>
      {desc
        ? <div className="bsim-expert-desc">{desc}</div>
        : (phase === 'preparing' || (phase === 'start' && !isError)
          ? <div className="bsim-note" style={{ margin: 0 }}>{tr(t, 'tool.preparing')}</div>
          : null)}
      {showSkeleton
        ? <div className="bsim-expert-summary"><div className="bsim-expert-skeleton" aria-hidden="true" /></div>
        : (roleSummary.line ? <div className="bsim-expert-summary">{roleSummary.line}</div> : null)}
      {canInspectChild || canOpenArtifact
        ? (
          <div className="bsim-expert-actions">
            {canInspectChild && childId
              ? (
                <DshButton
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    props.openResource?.(subagentChatAddress(props.sessionId, childId, childMode), { preferNewPane: true })
                  }}
                >
                  {tr(t, 'tool.openSubagent')}
                </DshButton>
              )
              : null}
            {canOpenArtifact && artifactRel
              ? (
                <DshButton
                  variant="ghost"
                  size="sm"
                  title={artifactRel}
                  onClick={() => { openExpertArtifact(props, artifactRel, runPath) }}
                >
                  {tr(t, artifactLabelKey(artifactRel))}
                </DshButton>
              )
              : null}
          </div>
        )
        : null}
    </div>
  )
}

export function registerExpertToolViews(
  ctx: ClientPluginContext,
  deps: { ns: string; t: Translator; openResource: OpenResourceFn; openDocument: OpenDocumentFn },
): void {
  EXPERT_TOOL_NAMES.forEach((roleName) => {
    ctx.effect(() => ctx.slots.inject('tool.call.toolview', () => ctx.slots.register(
      { name: 'tool.call.toolview', key: roleName, locale: deps.ns },
      (props: ExpertToolCardProps) => (
        <ExpertToolCard
          {...props}
          t={deps.t}
          toolName={props.toolName || roleName}
          openResource={deps.openResource}
          openDocument={deps.openDocument}
        />
      ),
    )), `bizsim: toolview ${roleName}`)
  })
}

function asPlainRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

function parseToolResultJson(block: ToolCallBlockLike): {
  data: Record<string, unknown> | null
  parseError: boolean
  rawText: string
} {
  if (!isArrayOf(block.content)) return { data: null, parseError: false, rawText: '' }
  const firstText = block.content.find(item => item.type === 'text' && typeof item.text === 'string' && item.text.trim())
  if (!firstText || typeof firstText.text !== 'string') return { data: null, parseError: false, rawText: '' }
  const rawText = firstText.text
  try {
    const parsed: unknown = JSON.parse(rawText)
    const obj = asPlainRecord(parsed)
    return obj ? { data: obj, parseError: false, rawText } : { data: null, parseError: true, rawText }
  } catch (err: unknown) {
    if (err instanceof SyntaxError) return { data: null, parseError: true, rawText }
    reportClientWarn('typed tool parse', err)
    return { data: null, parseError: true, rawText }
  }
}

function formatCompactValue(value: unknown): string | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(2)))
  }
  if (typeof value === 'string' && value.trim()) return value.trim()
  return null
}

interface CalcReceiptPill {
  readonly text: string
  readonly tone: 'ok' | 'danger' | 'neutral'
}

function classifyReceiptNumber(raw: unknown, label: string): 'ok' | 'danger' | 'neutral' {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return 'neutral'
  if (raw < 0) return 'danger'
  if (raw > 0 && /(?:profit|contrib|margin|roas|mer|gmroi|cash)/i.test(label)) return 'ok'
  return 'neutral'
}

function calcTopReceiptPills(data: Record<string, unknown> | null): CalcReceiptPill[] {
  if (!data) return []
  const items: CalcReceiptPill[] = []
  if (Array.isArray(data.outputs)) {
    for (const raw of data.outputs) {
      const row = asPlainRecord(raw)
      const val = formatCompactValue(row?.value)
      if (!row || !val) continue
      const label = text(row.metric_id, text(row.formula_ref, text(row.key, '')))
      const unit = text(row.unit, '')
      const numPart = `${val}${unit ? ` ${unit}` : ''}`
      items.push({ text: label ? `${label}: ${numPart}` : numPart, tone: classifyReceiptNumber(row.value, label) })
      if (items.length >= 2) return items
    }
    if (items.length > 0) return items
  }
  if (Array.isArray(data.scenarios)) {
    for (const raw of data.scenarios) {
      const outputs = asPlainRecord(asPlainRecord(raw)?.outputs)
      if (!outputs) continue
      for (const [k, v] of Object.entries(outputs)) {
        const val = formatCompactValue(v)
        if (!val) continue
        items.push({ text: `${k}: ${val}`, tone: classifyReceiptNumber(v, k) })
        if (items.length >= 2) return items
      }
    }
  }
  if (Array.isArray(data.strategies)) {
    for (const raw of data.strategies) {
      const summary = asPlainRecord(asPlainRecord(raw)?.summary)
      if (!summary) continue
      for (const [k, v] of Object.entries(summary)) {
        if (typeof v !== 'number' || !Number.isFinite(v)) continue
        const val = formatCompactValue(v)
        if (!val) continue
        items.push({ text: `${k}: ${val}`, tone: classifyReceiptNumber(v, k) })
        if (items.length >= 2) return items
      }
    }
  }
  return items
}

const HINT_FILE_CATEGORIES: readonly (readonly [string, string])[] = [
  ['basis/sources.json', 'sources'],
  ['basis/', 'basis'],
  ['frame/', 'frame'],
  ['panel/', 'panel'],
  ['assessment/', 'assessment'],
  ['scenarios/', 'scenarios'],
  ['deliverables/', 'final'],
  ['candidates/', 'candidates'],
  ['decisions/', 'decisions'],
  ['pev/', 'pev'],
  ['CURRENT.md', 'structure'],
  ['TRACE.md', 'trace'],
  ['RUN_RECORD.md', 'record'],
  ['state.json', 'state'],
]

function hintCategoryKey(file: string): string {
  for (const [prefix, category] of HINT_FILE_CATEGORIES) {
    if (file === prefix || file.startsWith(prefix)) return `tool.typed.hintCat.${category}`
  }
  return 'tool.typed.hintCat.other'
}

function hintCategoriesOf(
  t: Translator,
  rawHints: unknown,
): { labels: string[]; files: string[] } {
  if (!Array.isArray(rawHints)) return { labels: [], files: [] }
  const seen = new Set<string>()
  const labels: string[] = []
  const files: string[] = []
  for (const item of rawHints) {
    const row = asPlainRecord(item)
    const file = text(row?.file, '')
    if (!file) continue
    files.push(file)
    const key = hintCategoryKey(file)
    if (seen.has(key) || labels.length >= 3) continue
    seen.add(key)
    labels.push(tr(t, key))
  }
  return { labels, files }
}

function summarizeDeepTool(
  t: Translator,
  toolName: string,
  args: Record<string, unknown>,
  data: Record<string, unknown> | null,
): { detail: string | null; tag: { tone: TagTone; label: string } | null } {
  const actionRaw = text(args.action, text(data?.action, ''))
  const actionLabel = actionRaw ? tr(t, `tool.typed.action.${actionRaw}`, actionRaw) : ''
  const payload = asPlainRecord(data?.data)
  const ok = typeof data?.ok === 'boolean' ? data.ok : null
  const tag: { tone: TagTone; label: string } | null = actionLabel
    ? { tone: ok === false ? 'danger' : (ok === true ? 'success' : 'info'), label: actionLabel }
    : (ok !== null ? { tone: ok ? 'success' : 'danger', label: tr(t, ok ? 'tool.typed.pass' : 'tool.typed.fail') } : null)
  const parts: string[] = []
  if (toolName === 'bizsim_case') {
    const runId = text(payload?.run_id, text(args.slug, ''))
    if (runId) parts.push(runId)
    else if (actionRaw === 'list' && Array.isArray(data?.data)) {
      parts.push(trParams(t, 'tool.typed.casesCount', { count: String(data.data.length) }))
    } else if (actionRaw === 'scaffold' && text(args.kind, '')) {
      parts.push(text(args.kind, ''))
    } else if (actionRaw === 'ingest' && text(args.source, '')) {
      parts.push(text(args.source, ''))
    }
  } else if (toolName === 'bizsim_transition') {
    const phaseRaw = text(payload?.phase, text(args.to, ''))
    if (phaseRaw) parts.push(tr(t, `phase.${phaseRaw}`, phaseRaw))
    const decisionType = text(args.type, '')
    const decisionOpt = text(args.option, '')
    if (decisionType) parts.push(tr(t, `hitl.${decisionType}`, decisionType))
    if (decisionOpt) parts.push(tr(t, `hitl.option.${decisionOpt}`, decisionOpt))
    const reason = text(args.reason, '')
    if (reason) parts.push(reason)
  } else if (toolName === 'bizsim_project') {
    const subcommand = text(args.subcommand, '')
    if (subcommand) parts.push(subcommand)
  }
  return {
    detail: parts.length > 0 ? parts.join(' · ') : null,
    tag,
  }
}

function isEnglishLocale(locale: LocaleGetter | string | undefined, t: Translator): boolean {
  const raw = typeof locale === 'function' ? locale() : locale
  if (typeof raw === 'string' && raw.trim() !== '') return raw.trim().toLowerCase().startsWith('en')
  return !/[^\x00-\x7f]/.test(tr(t, 'tool.typed.bizsim_methods'))
}

function summarizeTypedTool(
  t: Translator,
  toolName: string,
  args: Record<string, unknown>,
  data: Record<string, unknown> | null,
  enLocale: boolean,
): {
  detail: string | null
  detailTitle?: string | undefined
  receiptPills?: readonly CalcReceiptPill[] | undefined
  tag: { tone: TagTone; label: string } | null
  verified?: boolean | undefined
} {
  if (toolName === 'bizsim_case' || toolName === 'bizsim_project' || toolName === 'bizsim_transition') {
    return summarizeDeepTool(t, toolName, args, data)
  }
  if (toolName === 'bizsim_state') {
    const phaseRaw = text(data?.phase, '')
    const phaseLabel = phaseRaw ? tr(t, `phase.${phaseRaw}`, phaseRaw) : ''
    const sim = asPlainRecord(data?.simulation)
    const parts = [phaseLabel, text(data?.status, ''), text(sim?.method, '')].filter(Boolean)
    return {
      detail: parts.length > 0 ? parts.join(' · ') : null,
      tag: phaseLabel ? { tone: 'info', label: phaseLabel } : null,
    }
  }
  if (toolName === 'bizsim_check') {
    const gate = text(args.gate, text(data?.gate, ''))
    const ok = typeof data?.ok === 'boolean' ? data.ok : null
    const errCount = Array.isArray(data?.errors) ? data.errors.length : 0
    const hints = ok === false ? hintCategoriesOf(t, data?.hints) : { labels: [], files: [] }
    const detail = hints.labels.length > 0
      ? `${tr(t, 'tool.typed.hintPrefix')}${hints.labels.join(' · ')}`
      : ([
        gate ? trParams(t, 'tool.typed.gate', { gate }) : '',
        errCount > 0 ? trParams(t, 'tool.typed.errorsCount', { count: String(errCount) }) : '',
      ].filter(Boolean).join(' · ') || null)
    const tag = ok !== null
      ? { tone: (ok ? 'success' : 'danger') as TagTone, label: tr(t, ok ? 'tool.typed.pass' : 'tool.typed.fail') }
      : null
    return {
      detail,
      ...(hints.files.length > 0 ? { detailTitle: hints.files.join(', ') } : {}),
      tag,
    }
  }
  if (toolName === 'bizsim_methods') {
    const action = text(data?.action, text(args.action, ''))
    const described = asPlainRecord(data?.detail)
    if (action === 'describe' || described) {
      const id = text(described?.id, text(args.method, ''))
      const title = enLocale
        ? text(described?.title_en, text(described?.title_zh, ''))
        : text(described?.title_zh, text(described?.title_en, ''))
      return {
        detail: title || (id ? trParams(t, 'tool.typed.formula', { id }) : null),
        tag: id ? { tone: 'info', label: id } : null,
        verified: true,
      }
    }
    if (Array.isArray(data?.methods)) {
      const names = data.methods
        .map(item => asPlainRecord(item))
        .filter((item): item is Record<string, unknown> => Boolean(item))
        .map(item => text(item.id, ''))
        .filter(Boolean)
      return {
        detail: names.length > 0 ? names.slice(0, 5).join(' · ') : null,
        tag: { tone: 'info', label: trParams(t, 'tool.typed.methodsCount', { count: String(data.methods.length) }) },
        verified: true,
      }
    }
    const fallbackId = text(args.method, '')
    return {
      detail: fallbackId ? trParams(t, 'tool.typed.formula', { id: fallbackId }) : null,
      tag: fallbackId ? { tone: 'info', label: fallbackId } : null,
      verified: true,
    }
  }
  const calcMode = text(args.mode, text(data?.mode, ''))
  const isExplainOnly = calcMode === 'explain'
  const formulaRef = text(args.formula_ref, text(data?.method, ''))
  const res = asPlainRecord(data?.formula_result)
  const unit = text(res?.unit, '')
  const val = formatCompactValue(res?.value)
  const metric = val
    ? `${val}${unit ? ` ${unit}` : ''}`
    : (Array.isArray(data?.outputs) && data.outputs.length > 0
      ? trParams(t, 'tool.typed.outputsCount', { count: String(data.outputs.length) })
      : null)
  const formulaTone = val ? classifyReceiptNumber(res?.value, formulaRef || unit) : 'neutral'
  const topPills: CalcReceiptPill[] = val
    ? [{ text: formulaRef ? `${formulaRef}: ${metric}` : (metric ?? val), tone: formulaTone }]
    : calcTopReceiptPills(data)
  const detail = topPills.length > 0
    ? null
    : (formulaRef ? trParams(t, 'tool.typed.formula', { id: formulaRef }) : null)
  const tagTone: TagTone = formulaTone === 'danger' ? 'danger' : (formulaTone === 'ok' ? 'success' : 'info')
  return {
    detail,
    receiptPills: topPills,
    tag: metric ? { tone: tagTone, label: metric } : null,
    verified: !isExplainOnly,
  }
}

export function BizSimToolCard(props: ExpertToolCardProps): ReactElement {
  const t: Translator = props.t ?? (k => k)
  const toolName = props.toolName && (BIZSIM_TYPED_TOOL_NAMES as readonly string[]).includes(props.toolName)
    ? props.toolName
    : 'bizsim_calc'
  const passive = getCachedProjection(props.sessionId)
  const block = props.block ?? {}
  const phase = props.phase ?? ('kind' in block ? 'result' : (block.phase === 'preparing' ? 'preparing' : 'start'))
  const args = parseToolCallArgs(block)
  const parsed = phase === 'result' ? parseToolResultJson(block) : { data: null, parseError: false, rawText: '' }
  const isError = phase === 'result' && Boolean(block.isError)
  const isRunning = !isError && (phase === 'preparing' || phase === 'start')
  const dotState = isError ? 'blocked' : (isRunning ? 'active' : 'done')
  const statusLabel = tr(t, isError ? 'tool.status.error' : (isRunning ? 'tool.status.running' : 'tool.status.done'))
  const duration = elapsedLabel(t, block, phase)
  const summary = summarizeTypedTool(t, toolName, args, parsed.data, isEnglishLocale(props.locale, t))
  const trimmedRaw = parsed.rawText.trim()
  const isJsonLike = trimmedRaw.startsWith('{') || trimmedRaw.startsWith('[')
  const structuredError = isError && parsed.data ? text(parsed.data.error, text(parsed.data.message, '')) : ''
  const errorNotice = parsed.parseError
    ? (!isError || isJsonLike ? tr(t, 'tool.typed.parseError') : trimmedRaw.slice(0, 200))
    : (structuredError || null)
  const isReceiptTool = toolName === 'bizsim_calc' || toolName === 'bizsim_methods'
  const showVerifiedReceipt = isReceiptTool
    && phase === 'result'
    && !isError
    && !parsed.parseError
    && summary.verified !== false
  const receiptPills = showVerifiedReceipt ? (summary.receiptPills ?? []) : []
  const cachedProj = cachedProjectionOf(props, passive?.data ?? null)
  const runPath = cachedRunPathOf(props, cachedProj)
  const canOpenBrief = showVerifiedReceipt && typeof props.openBrief === 'function'
  const canOpenScenarios = showVerifiedReceipt
    && toolName === 'bizsim_calc'
    && Boolean(props.sessionId && runPath && typeof props.openDocument === 'function')

  return (
    <div
      className={`bsim-expert-card${isError ? ' bsim-expert-card--error' : ''}`}
      data-bizsim-tool={toolName}
      data-calc-receipt={showVerifiedReceipt ? 'verified' : undefined}
    >
      <div className="bsim-expert-head">
        <span className="bsim-expert-role">
          <DshStateDot state={dotState} size={7} />
          {dshIcon(TYPED_TOOL_ICONS[toolName] ?? 'IconSearchOutlineRegular', { size: 14 })}
          <DshTag tone={isError ? 'danger' : 'info'}>{tr(t, `tool.typed.${toolName}`)}</DshTag>
          {showVerifiedReceipt
            ? <DshTag tone="success">{tr(t, 'tool.typed.programVerified')}</DshTag>
            : null}
          <DshTextShimmer active={isRunning} className="bsim-expert-status">{statusLabel}</DshTextShimmer>
          {duration ? <span className="bsim-note" style={{ margin: 0 }}>{duration}</span> : null}
        </span>
        {summary.tag ? <DshTag tone={summary.tag.tone}>{summary.tag.label}</DshTag> : null}
      </div>
      {receiptPills.length > 0
        ? (
          <div className="bsim-receipt-kpis">
            {receiptPills.map((pill, idx) => (
              <span
                key={`pill-${idx}`}
                className={`bsim-receipt-pill${pill.tone === 'ok' ? ' bsim-receipt-pill--ok' : (pill.tone === 'danger' ? ' bsim-receipt-pill--danger' : '')}`}
              >
                {pill.text}
              </span>
            ))}
          </div>
        )
        : null}
      {summary.detail
        ? <div className="bsim-expert-desc" title={summary.detailTitle}>{summary.detail}</div>
        : (phase === 'preparing' || (phase === 'start' && !isError)
          ? <div className="bsim-note" style={{ margin: 0 }}>{tr(t, 'tool.preparing')}</div>
          : null)}
      {errorNotice
        ? <div className="bsim-note" style={{ margin: 0 }}>{errorNotice}</div>
        : null}
      {canOpenBrief || canOpenScenarios
        ? (
          <div className="bsim-expert-actions">
            {canOpenBrief
              ? (
                <DshButton
                  variant="ghost"
                  size="sm"
                  onClick={() => { props.openBrief?.() }}
                >
                  {tr(t, 'tool.typed.openBrief')}
                </DshButton>
              )
              : null}
            {canOpenScenarios && props.sessionId && runPath
              ? (
                <DshButton
                  variant="ghost"
                  size="sm"
                  title="scenarios/SCENARIOS.md"
                  onClick={() => { props.openDocument?.(props.sessionId ?? '', runPath, 'scenarios/SCENARIOS.md') }}
                >
                  {tr(t, 'tool.typed.openScenarios')}
                </DshButton>
              )
              : null}
          </div>
        )
        : null}
    </div>
  )
}

function LiveBizSimToolCard(props: ExpertToolCardProps): ReactElement {
  const passive = usePassiveProjection(props.sessionId)
  const resolvedRunPath = props.runPath || passive?.data?.run?.path || undefined
  return <BizSimToolCard {...props} runPath={resolvedRunPath} />
}

export function registerTypedToolViews(
  ctx: ClientPluginContext,
  deps: {
    ns: string
    t: Translator
    locale?: LocaleGetter | undefined
    openBrief?: (() => void) | undefined
    openDocument?: OpenDocumentFn | undefined
  },
): void {
  BIZSIM_TYPED_TOOL_NAMES.forEach((toolName) => {
    ctx.effect(() => ctx.slots.inject('tool.call.toolview', () => ctx.slots.register(
      { name: 'tool.call.toolview', key: toolName, locale: deps.ns },
      (props: ExpertToolCardProps) => (
        <LiveBizSimToolCard
          {...props}
          t={deps.t}
          locale={deps.locale}
          toolName={props.toolName || toolName}
          openBrief={deps.openBrief}
          openDocument={deps.openDocument}
        />
      ),
    )), `bizsim: toolview ${toolName}`)
  })
}
