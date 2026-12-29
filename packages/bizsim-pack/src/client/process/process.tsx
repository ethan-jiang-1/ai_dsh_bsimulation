import type { ReactElement } from 'react'
import { DshButton, DshStateDot } from '../contract/dsh-primitives.tsx'
import { confidenceDisplay, localeOf, relativeTime, toneForReadiness } from '../contract/format.ts'
import { renderCaseGuardState } from '../contract/helpers.tsx'
import {
  EvidenceFooter,
  Paragraph,
  Row,
  Section,
  Skeleton,
  StateBox,
  SurfaceHeader,
  Tag,
  ValidationConditions,
} from '../contract/primitives.tsx'
import { subagentChatAddress } from '../contract/process-labels.ts'
import { CockpitShell } from '../contract/shell.tsx'
import { cwdKey, useProcess, useProjection } from '../contract/store.ts'
import { exceptionText, fill, summaryText, tr, trParams, verdictLabel } from '../contract/style.ts'
import { canonicalSeatLabel } from '../contract/trust-proof.ts'
import {
  asList,
  type HubSectionViewProps,
  type LocaleGetter,
  type OpenDocumentFn,
  type OpenResourceFn,
  type ProcessDetail,
  type ProjectionData,
  type SubagentEntry,
  type TagTone,
  type Translator,
} from '../contract/types.ts'
import { deriveCaseViewModel } from '../contract/view-model.ts'

export { subagentChatAddress }

function collectSubagents(d: ProcessDetail): SubagentEntry[] {
  const list = asList(d.subagents)
  return list.filter(item => Boolean(item.sessionId))
}

function autoFixedCountOf(d: ProcessDetail): number {
  const byGate = new Map<string, { fails: number; last: string | null }>()
  for (const phase of d.phases ?? []) {
    for (const gate of phase.gates ?? []) {
      byGate.set(gate.gate, { fails: gate.fails, last: gate.last })
    }
  }
  const source: readonly { fails?: number | undefined; last?: string | null | undefined }[] = byGate.size > 0
    ? [...byGate.values()]
    : (d.gates ?? [])
  let fixed = 0
  for (const gate of source) {
    if ((gate.fails ?? 0) > 0 && /^PASS\b/i.test(gate.last ?? '')) fixed += gate.fails ?? 0
  }
  return fixed
}

function breakerNoticeOf(t: Translator, breaker: ProjectionData['breaker']): string | null {
  if (!breaker || (!breaker.active && !breaker.warning)) return null
  const kindKey = breaker.kind === 'tool' ? 'process.breakerKind.tool' : 'process.breakerKind.gate'
  const rawGate = typeof breaker.gate === 'string' ? breaker.gate.trim().toLowerCase() : ''
  const gateKey = rawGate ? `process.breakerGate.${rawGate}` : 'process.breakerGate.default'
  const gateLabel = tr(t, gateKey, tr(t, 'process.breakerGate.default'))
  const msgKey = breaker.active ? 'process.selfHealBreakerActive' : 'process.selfHealBreakerWarn'
  return trParams(t, msgKey, {
    kind: tr(t, kindKey),
    gate: gateLabel,
    count: String(breaker.count),
    threshold: String(breaker.threshold),
  })
}

export function ProcessTab(props: HubSectionViewProps): ReactElement {
  const t = props.t
  const cwd = props.useSessions
    ? props.useSessions((state) => {
      const session = state.byId && props.sessionId ? state.byId[props.sessionId] : undefined
      return session?.cwd
    })
    : undefined
  const key = cwdKey(props, cwd)
  const base = useProjection(key)
  const detail = useProcess(key)
  const p = base.data
  const d = detail.data
  const vm = deriveCaseViewModel({ view: base, processDetail: d, missingWorkspace: !cwd && !props.sessionId })
  const level = p?.run?.id ?? null
  const readiness = p?.readiness?.state
    ? { label: tr(t, `readiness.${p.readiness.state}`, p.readiness.state), tone: toneForReadiness(p.readiness.state) }
    : null

  const guardBody = renderCaseGuardState({
    t,
    status: vm.status,
    failureCode: vm.failureCode,
    workspace: vm.workspace,
    cwd,
    sessionId: props.sessionId,
    runPath: vm.runPath,
    finalExists: vm.finalExists,
    openDocument: props.openDocument,
  })
  let body: ReactElement
  if (guardBody) {
    body = guardBody
  } else if (detail.loading && !d) {
    body = <Skeleton />
  } else if (!d) {
    body = <StateBox error>{tr(t, 'process.error')}</StateBox>
  } else {
    body = processDocument({
      t,
      p: p ?? {},
      d,
      cwd,
      sessionId: props.sessionId,
      locale: props.locale,
      openDocument: props.openDocument,
      openResource: props.openResource,
    })
  }
  if (props.embedded) {
    return <div className="bsim-embedded">{body}</div>
  }
  return (
    <CockpitShell
      kind="process"
      header={(
        <SurfaceHeader
          t={t}
          title={tr(t, 'process.title')}
          level={level}
          readiness={readiness}
          asOf={p?.run?.as_of ?? null}
          locale={props.locale}
        />
      )}
    >
      {body}
    </CockpitShell>
  )
}

export function processDocument(props: {
  t: Translator
  p: ProjectionData
  d: ProcessDetail
  cwd?: string | undefined
  sessionId?: string | undefined
  locale?: LocaleGetter | undefined
  openDocument?: OpenDocumentFn | undefined
  openResource?: OpenResourceFn | undefined
}): ReactElement {
  const { t, p, d } = props
  const scope = d.scope ?? { kind: 'unknown', counts: {} }
  const scopeText = scope.kind === 'simulated'
    ? tr(t, 'process.scopeSimulated')
    : scope.kind === 'human'
      ? tr(t, 'process.scopeHuman')
      : scope.kind === 'mixed'
        ? trParams(t, 'process.scopeMixed', { o: scope.counts?.operator ?? 0, u: (scope.counts?.user ?? 0) + (scope.counts?.human ?? 0) })
        : tr(t, 'process.scopeUnknown')
  const scopeTone: TagTone = scope.kind === 'simulated' || scope.kind === 'mixed' ? 'warn' : 'neutral'
  const exceptions = (d.phases ?? []).filter(phase => Boolean(phase.exception))
  const attempts = (d.gates ?? []).reduce((sum, gate) => sum + gate.attempts, 0)
  const fails = (d.gates ?? []).reduce((sum, gate) => sum + gate.fails, 0)
  const autoFixed = autoFixedCountOf(d)
  const breakerNotice = breakerNoticeOf(t, p.breaker)
  const selfHealParts = [
    autoFixed > 0 ? trParams(t, 'process.selfHealFixed', { count: String(autoFixed) }) : '',
    breakerNotice ?? '',
  ].filter(Boolean)
  const techTitle = `${tr(t, 'process.techDetail')} · ${trParams(t, 'process.techSummary', { attempts, fails })}`
  const subagents = collectSubagents(d)
  const vm = deriveCaseViewModel({ projection: p, processDetail: d })
  const conditions = vm.conditions
  const detailErrors = vm.errors.process
  const checks = d.checks ?? { total: 0, shown: 0, rows: [] }
  const findings = d.pev?.findings ?? { total: 0, minor: 0, major: 0, critical: 0 }
  const sessionId = props.sessionId
  const openRes = props.openResource

  return (
    <div className="bsim-doc">
      {detailErrors.length
        ? (
          <div className="bsim-state bsim-state--error" style={{ marginBottom: 10 }}>
            <div>{tr(t, 'process.degraded')}</div>
            <div className="bsim-note" style={{ marginTop: 4, marginBottom: 0 }}>{detailErrors.slice(0, 5).join('; ')}</div>
          </div>
        )
        : null}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
        <Tag tone={scopeTone}>{scopeText}</Tag>
        <span className="bsim-note" style={{ margin: 0 }}>{tr(t, 'process.notBoard')}</span>
      </div>
      {exceptions.length
        ? (
          <Section title={tr(t, 'process.exceptionTitle')}>
            {exceptions.map(phase => (
              <p key={phase.id} className="bsim-exception">
                {`${tr(t, `phase.${phase.id}`, phase.id)}: ${exceptionText(t, phase.exception)}`}
              </p>
            ))}
          </Section>
        )
        : null}
      <Section title={tr(t, 'process.phases')}>
        <div className="bsim-rail">
          {(d.phases ?? []).map((phase) => {
            const stage = phase.stage ?? phase.state
            const stageLabel = tr(t, `process.stage.${stage}`, stage)
            return (
              <div
                key={phase.id}
                className={`bsim-phase${stage === 'active' ? ' bsim-phase--current' : ''}${stage === 'blocked' ? ' bsim-phase--blocked' : ''}`}
              >
                <DshStateDot state={stage} style={{ marginTop: 5 }} />
                <span className="bsim-phase-id">{tr(t, `phase.${phase.id}`, phase.id)}</span>
                <span className="bsim-note" style={{ margin: 0 }}>{stageLabel}</span>
                <div className="bsim-phase-meta">
                  <span>{summaryText(t, phase.summary)}</span>
                  {phase.exception ? <span className="bsim-exception">{exceptionText(t, phase.exception)}</span> : null}
                </div>
              </div>
            )
          })}
        </div>
      </Section>
      {selfHealParts.length > 0
        ? <p className="bsim-self-heal-line">{selfHealParts.join(' · ')}</p>
        : null}
      <details className="bsim-tech">
        <summary>{techTitle}</summary>
        <div style={{ marginTop: 6 }}>
          {p.breaker && (p.breaker.active || p.breaker.warning)
            ? (
              <Row
                label={tr(t, 'process.breakerDetailLabel')}
                value={`${p.breaker.signature} (${p.breaker.count}/${p.breaker.threshold})`}
              />
            )
            : null}
          {(d.phases ?? []).map(phase => (
            <div key={phase.id} className="bsim-tech-phase">
              <strong>{tr(t, `phase.${phase.id}`, phase.id)}</strong>
              {(phase.gates ?? []).map(gate => (
                <Row key={gate.gate} label={gate.gate} value={`${gate.last} · ${gate.attempts} / ${gate.fails}`} />
              ))}
            </div>
          ))}
          <div>
            <span className="bsim-note">{`${checks.total ?? 0} → ${checks.shown ?? 0}`}</span>
            {d.truncated ? <Tag tone="warn">{tr(t, 'process.truncated')}</Tag> : null}
          </div>
          {checks.rows?.length
            ? (
              <div style={{ marginTop: 4 }}>
                {checks.rows.slice(-10).reverse().map(row => (
                  <Row
                    key={row.at + row.gate + row.result}
                    label={row.gate}
                    value={`${row.result} · ${relativeTime(row.at, localeOf(props)) ?? row.at}`}
                  />
                ))}
              </div>
            )
            : <Paragraph muted>{tr(t, 'process.noChecks')}</Paragraph>}
        </div>
      </details>
      {d.verdicts?.length
        ? (
          <Section title={tr(t, 'process.verdicts')}>
            {d.verdicts.map((verdict) => {
              const conf = confidenceDisplay(verdict.confidence)
              const verdictTone: TagTone = verdict.verdict === 'conditional'
                ? 'warn'
                : (verdict.verdict === 'oppose' || verdict.verdict === 'strong_oppose' ? 'danger' : 'neutral')
              return (
                <div key={verdict.lens} className="bsim-verdict">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <strong title={verdict.lens}>{canonicalSeatLabel(t, verdict.lens)}</strong>
                    <Tag tone={verdictTone}>{verdictLabel(t, verdict.verdict)}</Tag>
                    {conf ? <span className="bsim-note" style={{ margin: 0 }}>{conf.spaced}</span> : null}
                  </div>
                  {verdict.dissent ? <p className="bsim-note">{`${tr(t, 'process.dissent')}: ${verdict.dissent}`}</p> : null}
                </div>
              )
            })}
          </Section>
        )
        : null}
      {d.pev?.iteration
        ? (
          <Section title={tr(t, 'process.pev')}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <Tag tone={d.pev.verdict === 'pass' ? 'success' : (d.pev.verdict ? 'danger' : 'neutral')}>
                {tr(t, `process.verdict.${d.pev.verdict ?? ''}`, d.pev.verdict || '—')}
              </Tag>
              <span className="bsim-note" style={{ margin: 0 }}>
                {fill(tr(t, 'process.pevSummary'), {
                  iteration: String(d.pev.iteration).replace(/^iter-/i, ''),
                  total: findings.total ?? 0,
                  minor: findings.minor ?? 0,
                  major: findings.major ?? 0,
                  critical: findings.critical ?? 0,
                })}
              </span>
            </div>
            {d.pev.items?.length
              ? (
                <div style={{ marginTop: 6 }}>
                  {d.pev.items.map((item) => {
                    const sev = item.severity ?? ''
                    const sevLabel = sev ? tr(t, `process.${sev.toLowerCase()}`, sev) : ''
                    return (
                      <Paragraph key={item.id} muted>{`${item.id} ${sevLabel} — ${item.summary}`}</Paragraph>
                    )
                  })}
                </div>
              )
              : null}
            <ValidationConditions t={t} conditions={conditions} />
          </Section>
        )
        : (conditions.length
          ? (
            <Section title={tr(t, 'process.conditions')}>
              <ValidationConditions t={t} conditions={conditions} hideTitle />
            </Section>
          )
          : null)}
      {d.hitl?.length
        ? (
          <Section title={tr(t, 'process.hitl')}>
            {d.hitl.map(row => (
              <Row
                key={row.id}
                label={`${row.id} · ${tr(t, `hitl.${row.type}`, row.type)}`}
                value={`${tr(t, `hitl.option.${row.option}`, row.option)} · ${tr(t, `hitl.owner.${row.owner}`, row.owner)} · ${tr(t, `hitl.status.${row.status}`, row.status)}`}
              />
            ))}
          </Section>
        )
        : null}
      {subagents.length && sessionId && typeof openRes === 'function'
        ? (
          <Section title={tr(t, 'process.subagentSection')}>
            <div className="bsim-doc-actions">
              {subagents.map((sub) => {
                const available = sub.available !== false
                const roleText = sub.role ? tr(t, `tool.role.${sub.role}`, sub.role) : ''
                const label = tr(t, 'process.openSubagent') + (roleText ? ` (${roleText})` : '')
                return (
                  <DshButton
                    key={sub.sessionId}
                    variant="ghost"
                    size="sm"
                    disabled={!available}
                    title={available ? undefined : tr(t, 'process.subagentUnavailable')}
                    onClick={available
                      ? () => { openRes(subagentChatAddress(sessionId, sub.sessionId, sub.mode), { preferNewPane: true }) }
                      : undefined}
                  >
                    {available ? label : `${label} · ${tr(t, 'process.subagentUnavailable')}`}
                  </DshButton>
                )
              })}
            </div>
          </Section>
        )
        : null}
      <EvidenceFooter
        t={t}
        cwd={props.cwd}
        sessionId={sessionId}
        runPath={p.run?.path}
        finalExists={p.final?.exists === true}
        openDocument={props.openDocument}
        finalLabel={tr(t, 'brief.final')}
        steps={p.process?.steps}
      />
    </div>
  )
}
