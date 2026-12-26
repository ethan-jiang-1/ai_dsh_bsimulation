import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import React from 'react'
import { flushSync } from 'react-dom'
import { renderToStaticMarkup } from 'react-dom/server'
import { test, vi } from 'vitest'

import { readCases, type CaseRunRow as ServerCaseRunRow } from '../../packages/bizsim-pack/src/cockpit/cases.ts'
import { buildProcessDetail, type ProcessDetail as ServerProcessDetail } from '../../packages/bizsim-pack/src/cockpit/process.ts'
import { buildProjection, type RunProjection } from '../../packages/bizsim-pack/src/cockpit/projection.ts'
import { buildStudioDetail, type StudioDetail as ServerStudioDetail } from '../../packages/bizsim-pack/src/cockpit/studio.ts'
import { rowNeedsHuman, sessionLivenessOf } from '../../packages/bizsim-pack/src/client/contract/cases.ts'
import { ZH } from '../../packages/bizsim-pack/src/client/contract/dictionaries-zh.ts'
import { EN } from '../../packages/bizsim-pack/src/client/contract/dictionaries-en.ts'
import type {
  AskOptionItem,
  BriefCruxItem,
  BriefGapItem,
  CaseRunRow as ClientCaseRunRow,
  DissentRow,
  ProcessDetail as ClientProcessDetail,
  ProjectionBrief,
  ProjectionData,
  RedTeamRow,
  SensitivityRow,
  StudioData,
  Translator,
  ValidationCondition,
} from '../../packages/bizsim-pack/src/client/contract/types.ts'
import { resetStore } from '../../packages/bizsim-pack/src/client/contract/store.ts'
import { Brief, briefDocument } from '../../packages/bizsim-pack/src/client/decision/brief.tsx'
import { briefNotReady } from '../../packages/bizsim-pack/src/client/decision/brief-not-ready.tsx'
import { CaseCard } from '../../packages/bizsim-pack/src/client/cases/case-card.tsx'
import { decisionDocument } from '../../packages/bizsim-pack/src/client/decision/decision-studio.tsx'
import { renderFullDossier } from '../../packages/bizsim-pack/src/client/decision/dossier-sections.tsx'
import { processDocument } from '../../packages/bizsim-pack/src/client/process/process.tsx'
import { basisDigest } from '../../packages/bizsim-pack/src/lib/digest.ts'
import { initRun } from '../../packages/bizsim-pack/src/lib/init.ts'
import { readState } from '../../packages/bizsim-pack/src/lib/state.ts'
import { isRecord } from '../../packages/bizsim-pack/src/lib/value.ts'
import { advance as advanceCmd } from '../../packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts'
import { decide as decideCmd } from '../../packages/bizsim-pack/scripts/bsim/commands/ledger.ts'
import { ensureBrief, sampleBrief, writeBriefFile } from '../helpers/brief.ts'
import { BP, confirmFrame, syncEvidenceHeaders, writeAssessment, writeBasis, writeCandidate, writePanel, writePevLane, writeScenarios } from '../helpers/run.ts'
import { mountDomContainer, requestUrl, waitForCondition } from '../helpers/whole-client-harness.ts'

const resolveRealReact = () => ({ React, renderToStaticMarkup })
const DICTS: Record<'zh' | 'en', Record<string, string>> = {
  zh: ZH,
  en: EN,
}

function makeTranslator(locale: 'zh' | 'en'): Translator {
  const dict = DICTS[locale]
  return (key: string, fallback?: string) => (Object.hasOwn(dict, key) ? (dict[key] ?? fallback ?? key) : (fallback ?? key))
}

function quietInProcess<T>(fn: () => T): T {
  const outSpy = vi.spyOn(process.stdout, 'write').mockImplementation(() => true)
  const errSpy = vi.spyOn(process.stderr, 'write').mockImplementation(() => true)
  try {
    return fn()
  } finally {
    outSpy.mockRestore()
    errSpy.mockRestore()
  }
}

function stripTags(html: string): string {
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
}

const asStr = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined)
const asNum = (v: unknown): number | undefined => (typeof v === 'number' ? v : undefined)
const asBool = (v: unknown): boolean | undefined => (typeof v === 'boolean' ? v : undefined)
const asStrOrNum = (v: unknown): string | number | undefined => (typeof v === 'string' || typeof v === 'number' ? v : undefined)
const asBoolOrStr = (v: unknown): boolean | string | undefined => (typeof v === 'boolean' || typeof v === 'string' ? v : undefined)
const asStrList = (v: unknown): string[] | undefined => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : undefined)

function mapRecordList<T>(raw: unknown, mapper: (rec: Record<string, unknown>) => T): T[] | undefined {
  if (!Array.isArray(raw)) return undefined
  return raw.filter(isRecord).map(mapper)
}

function readJsonObject(filePath: string): Record<string, unknown> {
  const parsed: unknown = JSON.parse(fs.readFileSync(filePath, 'utf8'))
  if (!isRecord(parsed)) throw new Error(`Expected JSON object in ${filePath}`)
  return parsed
}

function toAskOptions(raw: readonly unknown[] | null | undefined): AskOptionItem[] | undefined {
  return mapRecordList(raw, item => ({
    label: asStr(item.label),
    labelKey: asStr(item.labelKey),
    protocol_option: asStr(item.protocol_option),
    consequence: asStr(item.consequence),
    consequenceKey: asStr(item.consequenceKey),
  }))
}

function toConditions(raw: readonly unknown[] | null | undefined): ValidationCondition[] | undefined {
  return mapRecordList(raw, item => ({
    id: asStr(item.id),
    severity: asStr(item.severity),
    status: asStr(item.status),
    text: asStr(item.text),
  }))
}

function toClientCaseRow(row: ServerCaseRunRow): ClientCaseRunRow {
  const out: ClientCaseRunRow = {
    path: row.path,
    isRun: row.isRun,
    slug: row.slug,
    question: row.question,
    phase: row.phase ?? undefined,
    status: row.status ?? undefined,
    updatedAt: row.updatedAt ?? undefined,
    ready: row.ready ?? undefined,
    recommendation: asStr(row.recommendation),
    session: row.session,
    sessionId: row.sessionId ?? undefined,
    pending: row.pending ?? undefined,
    error: row.error ?? undefined,
  }
  if (row.recommendation === null) Reflect.set(out, 'recommendation', null)
  return out
}

function toClientBrief(brief: RunProjection['brief']): ProjectionBrief | null {
  if (!brief) return null
  const call = brief.call
  const against = brief.against
  const inst = brief.instrument
  const panel = inst?.panel
  const validation = inst?.validation
  const ask = brief.ask
  const prov = brief.provenance
  const criteria = brief.criteria
  return {
    schema: asStr(brief.schema),
    call: call
      ? {
        recommendation: asStr(call.recommendation),
        confidence: asStr(call.confidence),
        confidence_reason: asStr(call.confidence_reason),
        owner: asStr(call.owner),
        clock: asStr(call.clock),
        reversibility: asStr(call.reversibility),
        review_date: asStr(call.review_date),
        trigger: asStr(call.trigger),
      }
      : undefined,
    criteria: criteria
      ? {
        opposite_branch: asStr(criteria.opposite_branch),
        used: asStrList(criteria.used),
        risk_posture: asStr(criteria.risk_posture),
      }
      : undefined,
    crux: mapRecordList(brief.crux, (item): BriefCruxItem => ({
      id: asStr(item.id),
      claim: asStr(item.claim),
      why: asStr(item.why),
      falsifier: asStr(item.falsifier),
      status: asStr(item.status),
      refs: asStrList(item.refs),
      formula_ref: asStr(item.formula_ref),
      owner: asStr(item.owner),
      route: asStr(item.route),
    })),
    against: against
      ? {
        dissent: mapRecordList(against.dissent, (item): DissentRow => ({
          lens: asStr(item.lens),
          claim: asStr(item.claim),
          what_would_resolve: asStr(item.what_would_resolve),
          resolved_by: asStr(item.resolved_by),
        })),
        red_team: mapRecordList(against.red_team, (item): RedTeamRow => ({
          failure_mode: asStr(item.failure_mode),
          kill_criterion: asStr(item.kill_criterion),
        })),
      }
      : undefined,
    gaps: mapRecordList(brief.gaps, (item): BriefGapItem => ({
      gap: asStr(item.gap),
      impact: asStr(item.impact),
      why: asStr(item.why),
      route: asStr(item.route),
      route_kind: asStr(item.route_kind),
      owner: asStr(item.owner),
      due: asStr(item.due),
      critical: asBool(item.critical),
    })),
    change: mapRecordList(brief.change, (item): SensitivityRow => ({
      variable: asStr(item.variable),
      current: asStrOrNum(item.current),
      threshold: asStrOrNum(item.threshold),
      effect: asStrOrNum(item.effect),
      effect_kind: asStr(item.effect_kind),
      unit: asStr(item.unit),
      period: asStr(item.period),
      source: asStr(item.source),
      verification_step: asStr(item.verification_step),
      not_computed: asBoolOrStr(item.not_computed),
      reason: asStr(item.reason),
    })),
    instrument: inst
      ? {
        inputs: asStr(inst.inputs),
        analysis: asStr(inst.analysis),
        not_done: asStr(inst.not_done),
        panel: panel
          ? { nature: asStr(panel.nature), confidence: asNum(panel.confidence), scale: asStr(panel.scale) }
          : undefined,
        validation: validation
          ? {
            assessment: asStr(validation.assessment),
            candidate: asStr(validation.candidate),
            conditions: toConditions(validation.conditions),
          }
          : undefined,
      }
      : undefined,
    ask: ask
      ? { question: asStr(ask.question) ?? null, options: toAskOptions(ask.options), recommended: asStr(ask.recommended) ?? null }
      : undefined,
    provenance: prov
      ? {
        as_of: asStr(prov.as_of),
        decisions_recorded: asStrList(prov.decisions_recorded),
        source_iteration: asNum(prov.source_iteration),
        source_basis_digest: asStr(prov.source_basis_digest) ?? null,
      }
      : undefined,
  }
}

function toClientProjection(p: RunProjection): ProjectionData {
  return {
    run: p.run,
    readiness: p.readiness,
    brief: toClientBrief(p.brief),
    missing: p.missing,
    process: { ...p.process, conditions: toConditions(p.process.conditions) },
    ask: {
      question: asStr(p.ask.question) ?? null,
      options: toAskOptions(p.ask.options),
      recommended: asStr(p.ask.recommended) ?? null,
      hitl: p.ask.hitl,
      recorded: p.ask.recorded,
    },
    provenance: {
      source_digest: asStr(p.provenance.source_digest) ?? null,
      sources: p.provenance.sources,
      reviewed_by: p.provenance.reviewed_by,
      as_of: p.provenance.as_of,
    },
    reliability: {
      evidence: p.reliability.evidence,
      panel: p.reliability.panel.state === 'ok'
        ? {
          state: 'ok',
          seats: p.reliability.panel.seats,
          distribution: {
            support: p.reliability.panel.distribution.support,
            conditional: p.reliability.panel.distribution.conditional,
            oppose: p.reliability.panel.distribution.oppose,
            other: p.reliability.panel.distribution.other,
          },
        }
        : p.reliability.panel,
      validation: p.reliability.validation,
    },
    audit: p.audit,
    final: p.final,
    session: p.session,
    legacy: p.legacy,
    errors: p.errors,
  }
}

function toSummaryRecipe(recipe: ServerProcessDetail['phases'][number]['summary']): {
  key?: string | undefined
  params?: Readonly<Record<string, string | number>> | undefined
} | undefined {
  if (!recipe) return undefined
  if (!recipe.params) return { key: recipe.key }
  const params: Record<string, string | number> = {}
  for (const [k, v] of Object.entries(recipe.params)) {
    if (typeof v === 'string' || typeof v === 'number') params[k] = v
  }
  return { key: recipe.key, params }
}

function toClientProcess(d: ServerProcessDetail): ClientProcessDetail {
  return {
    scope: { kind: d.scope.kind, counts: { operator: d.scope.counts.operator, user: d.scope.counts.user } },
    phases: d.phases.map(ph => ({
      id: ph.id,
      stage: ph.stage,
      state: ph.state,
      summary: toSummaryRecipe(ph.summary),
      exception: toSummaryRecipe(ph.exception),
      gates: ph.gates.map(g => ({ gate: g.gate, last: g.last ?? '', attempts: g.attempts, fails: g.fails })),
    })),
    gates: d.gates.map(g => ({ attempts: g.attempts, fails: g.fails })),
    checks: d.checks,
    truncated: d.truncated,
    verdicts: d.verdicts.map(v => ({
      lens: v.lens,
      verdict: asStr(v.verdict),
      confidence: asNum(v.confidence),
      dissent: v.dissent,
    })),
    pev: {
      iteration: d.pev.iteration ?? undefined,
      verdict: d.pev.verdict ?? undefined,
      findings: d.pev.findings,
      items: d.pev.items,
    },
    hitl: d.hitl,
    subagents: d.subagents,
    errors: d.errors,
  }
}

function toClientStudio(s: ServerStudioDetail): StudioData {
  return {
    method: s.method,
    basis: { counts: s.basis.counts, items: s.basis.items },
    sources: s.sources,
    model: {
      derived: s.model.derived,
      numericBasis: s.model.numericBasis,
      ...(s.model.cashflow ? { cashflow: s.model.cashflow } : {}),
    },
    scenarios: s.scenarios,
    verdicts: s.verdicts.map(v => ({
      lens: v.lens,
      verdict: v.verdict,
      bucket: v.bucket,
      confidence: v.confidence ?? undefined,
      top_risks: v.top_risks,
      kill_criteria: v.kill_criteria,
      dissent_note: v.dissent_note,
    })),
    criteria: s.criteria,
    errors: s.errors,
  }
}

function createCanonicalWorkspace() {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-parity-ws-'))
  const runs = path.join(ws, 'runs')
  fs.mkdirSync(runs, { recursive: true })

  const makeRun = (slug: string, runType: 'quick_review' | 'stress_test' | 'decision_review' = 'quick_review'): string => {
    const dir = path.join(runs, slug)
    initRun({ runDir: dir, bpPath: BP, runType })
    return dir
  }

  // 1. case-intake-h0: intake, not_ready, pending frame_run
  makeRun('case-intake-h0')

  // 2. case-basis-auth: framed + basis, not_ready, pending basis_authorize
  const basisDir = makeRun('case-basis-auth')
  confirmFrame(basisDir)
  quietInProcess(() => advanceCmd.run({ positional: ['advance', basisDir], flags: { to: 'framed' } }))
  writeBasis(basisDir)
  quietInProcess(() => advanceCmd.run({ positional: ['advance', basisDir], flags: { to: 'basis' } }))

  // Helper to seed a reviewed run cleanly in-process
  const seedReviewedDir = (slug: string, runType: 'quick_review' | 'stress_test' | 'decision_review' = 'decision_review'): string => {
    const dir = makeRun(slug, runType)
    confirmFrame(dir)
    quietInProcess(() => advanceCmd.run({ positional: ['advance', dir], flags: { to: 'framed' } }))
    writeBasis(dir)
    quietInProcess(() => advanceCmd.run({ positional: ['advance', dir], flags: { to: 'basis' } }))
    quietInProcess(() => decideCmd.run({
      positional: ['decide', dir, '--owner', 'operator'],
      flags: { type: 'basis_authorize', option: 'approve', digest: basisDigest(dir), owner: 'operator' },
    }))
    writeScenarios(dir)
    quietInProcess(() => advanceCmd.run({ positional: ['advance', dir], flags: { to: 'simulated' } }))
    writePanel(dir)
    writePevLane(dir, 'pev/a', 1, 'pass')
    writeAssessment(dir)
    quietInProcess(() => advanceCmd.run({ positional: ['advance', dir], flags: { to: 'reviewed' } }))
    return dir
  }

  // 3. case-direct-pev-pass: direct-lane pev/a pass, validated skipped
  const directDir = seedReviewedDir('case-direct-pev-pass')
  ensureBrief(directDir)

  // 4. case-h1-illegal-opt: pending review_route with illegal rework/abandon options in brief.ask
  const h1Dir = seedReviewedDir('case-h1-illegal-opt')
  const h1Brief = sampleBrief(h1Dir, {
    ask: {
      question: 'Choose route?',
      options: [
        { label: 'Rework analysis', consequence: 'illegal route', protocol_option: 'rework' },
        { label: 'Abandon project', consequence: 'illegal stop', protocol_option: 'abandon' },
        { label: 'Finalize brief', consequence: 'emit FINAL', protocol_option: 'finalize' },
      ],
      recommended: 'Finalize brief',
    },
  })
  writeBriefFile(h1Dir, h1Brief)
  ensureBrief(h1Dir)

  // 5. case-h2-pending: candidates route at validated BEFORE candidate_disposition, while brief.ask has Recommended
  const h2PendingDir = seedReviewedDir('case-h2-pending')
  quietInProcess(() => decideCmd.run({
    positional: ['decide', h2PendingDir, '--owner', 'operator'],
    flags: { type: 'review_route', option: 'candidates', owner: 'operator' },
  }))
  writeCandidate(h2PendingDir, 'C1')
  writeCandidate(h2PendingDir, 'C2')
  quietInProcess(() => decideCmd.run({
    positional: ['decide', h2PendingDir, '--owner', 'operator'],
    flags: { type: 'candidate_selection', option: 'select', candidate: 'C1', owner: 'operator' },
  }))
  quietInProcess(() => advanceCmd.run({ positional: ['advance', h2PendingDir], flags: { to: 'candidates' } }))
  writePevLane(h2PendingDir, 'candidates/C1/pev/c', 1, 'pass')
  syncEvidenceHeaders(h2PendingDir)
  quietInProcess(() => advanceCmd.run({ positional: ['advance', h2PendingDir], flags: { to: 'validated' } }))
  const h2PendingBrief = sampleBrief(h2PendingDir, {
    ask: {
      question: 'Adopt candidate?',
      options: [
        { label: 'Proceed capped', consequence: 'cap spend', protocol_option: 'finalize' },
        { label: 'Defer', consequence: 'wait', protocol_option: 'stop' },
      ],
      recommended: 'Proceed capped',
    },
  })
  writeBriefFile(h2PendingDir, h2PendingBrief)
  ensureBrief(h2PendingDir)

  // 5b. case-h2-recorded: validated AFTER candidate_disposition=adopt (unrelated brief options)
  const h2Dir = seedReviewedDir('case-h2-recorded')
  quietInProcess(() => decideCmd.run({
    positional: ['decide', h2Dir, '--owner', 'operator'],
    flags: { type: 'review_route', option: 'candidates', owner: 'operator' },
  }))
  writeCandidate(h2Dir, 'C1')
  writeCandidate(h2Dir, 'C2')
  quietInProcess(() => decideCmd.run({
    positional: ['decide', h2Dir, '--owner', 'operator'],
    flags: { type: 'candidate_selection', option: 'select', candidate: 'C1', owner: 'operator' },
  }))
  quietInProcess(() => advanceCmd.run({ positional: ['advance', h2Dir], flags: { to: 'candidates' } }))
  writePevLane(h2Dir, 'candidates/C1/pev/c', 1, 'pass')
  syncEvidenceHeaders(h2Dir)
  quietInProcess(() => advanceCmd.run({ positional: ['advance', h2Dir], flags: { to: 'validated' } }))
  quietInProcess(() => decideCmd.run({
    positional: ['decide', h2Dir, '--owner', 'operator'],
    flags: { type: 'candidate_disposition', option: 'adopt', candidate: 'C1', owner: 'operator' },
  }))
  const h2Brief = sampleBrief(h2Dir, {
    ask: {
      question: 'Adopt candidate?',
      options: [
        { label: 'Proceed capped', consequence: 'cap spend', protocol_option: 'proceed_capped' },
        { label: 'Defer', consequence: 'wait', protocol_option: 'defer' },
      ],
      recommended: 'Proceed capped',
    },
  })
  writeBriefFile(h2Dir, h2Brief)
  ensureBrief(h2Dir)

  // 6. case-open-condition: open major PEV condition in VALIDATE.md + brief
  const condDir = seedReviewedDir('case-open-condition')
  ensureBrief(condDir)
  const condValidate = path.join(condDir, 'pev/a/iter-1/VALIDATE.md')
  fs.writeFileSync(condValidate, `${fs.readFileSync(condValidate, 'utf8')}\n\n## Conditions\n\n| id | severity | status | owner | text |\n|---|---|---|---|---|\n| PEV-C-1 | major | open | lead | Cap period requires proof |\n`)

  // 7. case-human-review: status=human_review_needed without protocol HITL (framed after frame_run confirm)
  const hrDir = makeRun('case-human-review')
  confirmFrame(hrDir)
  quietInProcess(() => advanceCmd.run({ positional: ['advance', hrDir], flags: { to: 'framed' } }))
  const hrStatePath = path.join(hrDir, 'state.json')
  const hrState = readJsonObject(hrStatePath)
  hrState.status = 'human_review_needed'
  fs.writeFileSync(hrStatePath, JSON.stringify(hrState, null, 2))

  // 8. case-legacy: v8 legacy run carrying a draft DECISION.json
  const legacyDir = makeRun('case-legacy')
  const legacyStatePath = path.join(legacyDir, 'state.json')
  const legacyState = readJsonObject(legacyStatePath)
  legacyState.run_schema_version = 8
  fs.writeFileSync(legacyStatePath, JSON.stringify(legacyState, null, 2))
  writeBriefFile(legacyDir, sampleBrief(legacyDir))

  // 9. case-degraded-errors: ready brief + symlink FINAL.md + corrupt panel verdict & studio model.json
  const errDir = seedReviewedDir('case-degraded-errors')
  ensureBrief(errDir)
  const finalTarget = path.join(ws, 'outside-final.md')
  fs.writeFileSync(finalTarget, '# Outside\n')
  fs.mkdirSync(path.join(errDir, 'deliverables'), { recursive: true })
  fs.symlinkSync(finalTarget, path.join(errDir, 'deliverables/FINAL.md'))
  fs.writeFileSync(path.join(errDir, 'panel/verdicts/corrupt.json'), '{not-json')
  fs.writeFileSync(path.join(errDir, 'scenarios/model.json'), '{not-json')

  // 10. case-dead-link: state.session_id points to dead session absent from live DSH snapshot
  const deadDir = seedReviewedDir('case-dead-link')
  ensureBrief(deadDir)
  const deadStatePath = path.join(deadDir, 'state.json')
  const deadState = readJsonObject(deadStatePath)
  deadState.session_id = 'session-dead-1'
  fs.writeFileSync(deadStatePath, JSON.stringify(deadState, null, 2))

  return ws
}

test('real buildProjection() disk matrix enforces cross-surface invariants under real React in zh and en', () => {
  const ws = createCanonicalWorkspace()
  try {
    const casesResp = readCases([ws])
    const firstWs = casesResp[0]
    assert.ok(firstWs, 'expected workspace cases response')
    const rowsBySlug = new Map(firstWs.runs.map(r => [r.slug, r]))
    assert.equal(rowsBySlug.size, 11, 'expected all 11 canonical cases on disk')

    const liveSessionSnap = { byId: { 'sess-live-other': { id: 'sess-live-other', blank: false } } }
    const wsSnap = { items: [{ workspaceId: 'ws-parity', path: ws, title: 'Parity WS', sessionIds: ['sess-live-other'] }], archivedSessionIds: [] }

    for (const locale of ['zh', 'en'] as const) {
      const t = makeTranslator(locale)
      const workspaceMeta = { workspaceId: 'ws-parity', path: ws, title: 'Parity WS' }

      const renderAll = (slug: string) => {
        const runDir = path.join(ws, 'runs', slug)
        const serverRow = rowsBySlug.get(slug)
        assert.ok(serverRow, `missing case row for ${slug}`)
        const row = toClientCaseRow(serverRow)
        const p = toClientProjection(buildProjection(runDir))
        let d: ClientProcessDetail | null = null
        let studio: StudioData | null = null
        try {
          const st = readState(runDir)
          d = toClientProcess(buildProcessDetail(runDir, st))
          studio = toClientStudio(buildStudioDetail(runDir, st))
        } catch {
          d = null
          studio = null
        }
        const liveness = sessionLivenessOf(row, liveSessionSnap, wsSnap)

        const cardHtml = renderToStaticMarkup(React.createElement(CaseCard, {
          t, row, workspace: workspaceMeta, locale, sessionLiveness: liveness, open: () => {},
        }))
        const cardText = stripTags(cardHtml)
        const briefEl = p.legacy
          ? React.createElement('div', null, t('brief.legacy'))
          : p.readiness?.state === 'not_ready'
            ? briefNotReady({ t, p, cwd: runDir, sessionId: null })
            : briefDocument({ t, p, cwd: runDir, sessionId: null })
        const briefHtml = renderToStaticMarkup(briefEl)
        const briefText = stripTags(briefHtml)
        const studioHtml = studio
          ? renderToStaticMarkup(React.createElement(decisionDocument, {
            t, p, studio, cwd: runDir, locale,
          }))
          : ''
        const studioText = stripTags(studioHtml)
        const processHtml = d
          ? renderToStaticMarkup(React.createElement(processDocument, {
            t, p, d, cwd: runDir, locale,
          }))
          : ''
        const processText = stripTags(processHtml)
        return { row, p, d, studio, liveness, cardHtml, cardText, briefHtml, briefText, studioHtml, studioText, processHtml, processText }
      }

      // Invariant 1: not_ready and legacy never leak recommendation labels on CaseCard/Brief/Studio
      for (const slug of ['case-intake-h0', 'case-basis-auth', 'case-legacy']) {
        const r = renderAll(slug)
        assert.equal(r.row.recommendation, null, `${slug}: Cases row must suppress recommendation`)
        const nogoLabel = t('recommendation.no_go')
        assert.equal(r.cardText.includes(nogoLabel), false, `${slug} (${locale}): CaseCard leaked recommendation`)
        assert.equal(r.briefText.includes(nogoLabel), false, `${slug} (${locale}): Brief leaked recommendation`)
      }

      // Invariant 2: pending HITL appears on Cases (needsYou), not_ready Brief, AND Decision Studio;
      // pending-H0 cases display commercial pendingQuestion rather than raw case-* slug.
      const hitlPairs: ReadonlyArray<readonly [string, string]> = [
        ['case-intake-h0', 'hitl.frame_run'],
        ['case-basis-auth', 'hitl.basis_authorize'],
      ]
      for (const [slug, hitlKey] of hitlPairs) {
        const r = renderAll(slug)
        assert.equal(rowNeedsHuman(r.row), true, `${slug}: must be grouped as needing human`)
        assert.ok(r.briefText.includes(t(hitlKey)), `${slug} (${locale}): not_ready Brief missing pending HITL cue`)
        assert.ok(r.studioText.includes(t(hitlKey)), `${slug} (${locale}): Decision Studio missing pending HITL cue`)
        assert.ok(r.briefText.includes(t('brief.next')), `${slug} (${locale}): Brief missing next-step label`)
        assert.ok(r.studioText.includes(t('brief.next')), `${slug} (${locale}): Decision Studio missing next-step label`)
        if (slug === 'case-intake-h0') {
          assert.ok(r.studioText.includes(t('cases.pendingQuestion')), `${slug} (${locale}): Decision Studio must display pendingQuestion`)
          assert.equal(r.studioText.includes(slug), false, `${slug} (${locale}): Decision Studio must not leak raw slug in visible text`)
          assert.ok(r.studioHtml.includes(`title="${slug}"`), `${slug} (${locale}): Decision Studio keeps raw slug on title tooltip`)
        }
      }

      // Invariant 3: H1 review_route filters illegal rework/abandon options
      const h1 = renderAll('case-h1-illegal-opt')
      assert.equal(h1.briefText.includes('Rework analysis'), false, `H1 (${locale}) Brief must drop illegal rework`)
      assert.equal(h1.briefText.includes('Abandon project'), false, `H1 (${locale}) Brief must drop illegal abandon`)
      assert.equal(h1.studioText.includes('Rework analysis'), false, `H1 (${locale}) Studio must drop illegal rework`)
      assert.ok(h1.briefText.includes('Finalize brief'), `H1 (${locale}) Brief must keep legal finalize option`)

      // Invariant 4: H2 pending candidate_disposition suppresses Recommended & renders adopt/revise/alternative/reject;
      // recorded candidate_disposition=adopt renders recorded badge even with unmatched brief options
      const h2p = renderAll('case-h2-pending')
      const recBadgeTag = `>${t('view.recommended')}<`
      assert.equal(h2p.briefHtml.includes(recBadgeTag), false, `H2 pending (${locale}) Brief must never show Recommended tag`)
      assert.equal(h2p.studioHtml.includes(recBadgeTag), false, `H2 pending (${locale}) Studio must never show Recommended tag`)
      assert.ok(h2p.briefText.includes(t('ask.noRecommendation')), `H2 pending (${locale}) Brief must state noRecommendation`)
      assert.ok(h2p.briefText.includes(t('hitl.option.adopt')), `H2 pending (${locale}) Brief must render adopt option`)
      assert.ok(h2p.studioText.includes(t('hitl.option.adopt')), `H2 pending (${locale}) Studio must render adopt option`)

      const h2 = renderAll('case-h2-recorded')
      const recordedBadge = t('view.recorded')
      assert.ok(h2.briefText.includes(recordedBadge), `H2 (${locale}) Brief must render recorded badge`)
      assert.ok(h2.studioText.includes(recordedBadge), `H2 (${locale}) Studio must render recorded badge`)

      // Invariant 5: open major PEV condition renders in BOTH Brief and Process
      const cond = renderAll('case-open-condition')
      assert.ok(cond.briefText.includes('PEV-C-1'), `Brief (${locale}) must render open major PEV-C-1`)
      assert.ok(cond.processText.includes('PEV-C-1'), `Process (${locale}) must render open major PEV-C-1`)

      // Invariant 6: direct-lane PEV-A pass never contradicts validatedSkipped
      const direct = renderAll('case-direct-pev-pass')
      assert.equal(direct.processText.includes(t('process.validatedSkipped')), false, `direct-lane (${locale}) must not claim validation skipped`)

      // Invariant 7: human_review_needed grouped as needing human attention
      const hr = renderAll('case-human-review')
      assert.equal(rowNeedsHuman(hr.row), true, 'human_review_needed must be grouped in needsYou')
      assert.ok(hr.cardText.includes(t('cases.humanReview')), `CaseCard (${locale}) must label humanReview`)

      // Invariant 8: detail errors in Process and Studio render degraded banners instead of silent swallow
      const err = renderAll('case-degraded-errors')
      assert.ok((err.d?.errors?.length ?? 0) > 0, 'fixture must produce real process errors')
      assert.ok((err.studio?.errors?.length ?? 0) > 0, 'fixture must produce real studio errors')
      assert.ok(err.processText.includes(t('process.degraded')), `Process (${locale}) must render degraded error banner`)
      assert.ok(err.studioText.includes(t('studio.partialError')), `Studio (${locale}) must render partialError banner`)

      // Invariant 9: dead session_id is never labelled linked
      const dead = renderAll('case-dead-link')
      assert.equal(dead.liveness, 'stale', 'dead session_id must resolve to stale')
      assert.equal(dead.cardText.includes(t('cases.linked')), false, `CaseCard (${locale}) must not label dead session linked`)
      assert.ok(dead.cardText.includes(t('cases.sessionStale')), `CaseCard (${locale}) must label stale session`)

      // Invariant 10: structural a11y parity across all rendered surfaces in both locales
      for (const slug of ['case-intake-h0', 'case-h1-illegal-opt', 'case-h2-pending', 'case-degraded-errors']) {
        const s = renderAll(slug)
        assertAccessibleMarkup(s.cardHtml, `${slug} (${locale}) CaseCard`)
        assertAccessibleMarkup(s.briefHtml, `${slug} (${locale}) Brief`)
        assertAccessibleMarkup(s.studioHtml, `${slug} (${locale}) DecisionStudio`)
        assertAccessibleMarkup(s.processHtml, `${slug} (${locale}) Process`)
      }
    }
  } finally {
    fs.rmSync(ws, { recursive: true, force: true })
  }
}, 60_000)

/**
 * Pure structural accessibility oracle over rendered HTML:
 * - Zero nested interactive controls (<button> inside <button>/<a href>, or <a href> inside <button>)
 * - Every <button> has an accessible name (text, aria-label, aria-labelledby, or title)
 * - Every <input> (excluding hidden), <select>, and <textarea> has an associated label or aria-label
 * - Any present aria-expanded uses strictly "true" or "false"
 */
export function assertAccessibleMarkup(html: string, surfaceLabel = 'surface'): void {
  const src = html ?? ''
  const tagRe = /<\/?([a-zA-Z0-9-]+)\b([^>]*)>/g
  const buttonStack: Array<{
    tagStart: number
    contentStart: number
    ariaLabel: string | null
    ariaLabelledBy: string | null
    title: string | null
  }> = []
  const anchorStack: number[] = []
  const labelStack: number[] = []
  const explicitForIds = new Set(
    [...src.matchAll(/<label\b[^>]*\bfor\s*=\s*["']([^"']+)["']/gi)].map(m => m[1] ?? ''),
  )
  const attr = (attrs: string, name: string): string | null => {
    const m = attrs.match(new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i'))
    return m ? (m[1] ?? m[2] ?? '') : null
  }
  const VOID_TAGS = new Set(['input', 'img', 'br', 'hr', 'meta', 'link', 'path', 'circle', 'rect', 'line', 'polyline', 'polygon'])

  for (const match of src.matchAll(tagRe)) {
    const raw = match[0]
    const tag = (match[1] ?? '').toLowerCase()
    const attrs = match[2] ?? ''
    const isClose = raw.startsWith('</')
    const selfClose = raw.endsWith('/>') || VOID_TAGS.has(tag)

    if (isClose) {
      if (tag === 'button' && buttonStack.length > 0) {
        const opened = buttonStack.pop()
        if (!opened) continue
        const innerText = stripTags(src.slice(opened.contentStart, match.index))
        const hasName = Boolean(
          innerText
          || opened.ariaLabel?.trim()
          || opened.ariaLabelledBy?.trim()
          || opened.title?.trim(),
        )
        assert.ok(hasName, `${surfaceLabel}: <button> missing accessible name (text, aria-label, aria-labelledby, or title): ${src.slice(opened.tagStart, Math.min(src.length, opened.tagStart + 160))}`)
      } else if (tag === 'a' && anchorStack.length > 0) {
        anchorStack.pop()
      } else if (tag === 'label' && labelStack.length > 0) {
        labelStack.pop()
      }
      continue
    }

    const ariaExpanded = attr(attrs, 'aria-expanded')
    if (ariaExpanded !== null) {
      assert.ok(
        ariaExpanded === 'true' || ariaExpanded === 'false',
        `${surfaceLabel}: invalid aria-expanded="${ariaExpanded}" on <${tag}>`,
      )
    }

    const isHrefAnchor = tag === 'a' && attr(attrs, 'href') !== null
    if (tag === 'button' || isHrefAnchor || tag === 'input' || tag === 'select' || tag === 'textarea') {
      if (buttonStack.length > 0) {
        assert.fail(`${surfaceLabel}: nested interactive <${tag}> inside <button>`)
      }
      if ((tag === 'button' || isHrefAnchor) && anchorStack.length > 0) {
        assert.fail(`${surfaceLabel}: nested interactive <${tag}> inside <a href>`)
      }
    }

    if (tag === 'input' || tag === 'select' || tag === 'textarea') {
      const inputType = (attr(attrs, 'type') ?? '').toLowerCase()
      if (tag === 'input' && inputType === 'hidden') continue
      const ariaLabel = attr(attrs, 'aria-label')
      const ariaLabelledBy = attr(attrs, 'aria-labelledby')
      const id = attr(attrs, 'id')
      const labelled = Boolean(
        ariaLabel?.trim()
        || ariaLabelledBy?.trim()
        || (id && explicitForIds.has(id))
        || labelStack.length > 0,
      )
      assert.ok(labelled, `${surfaceLabel}: <${tag}> missing label (aria-label, aria-labelledby, or <label>): ${raw}`)
    }

    if (!selfClose) {
      if (tag === 'button') {
        buttonStack.push({
          tagStart: match.index,
          contentStart: match.index + raw.length,
          ariaLabel: attr(attrs, 'aria-label'),
          ariaLabelledBy: attr(attrs, 'aria-labelledby'),
          title: attr(attrs, 'title'),
        })
      } else if (isHrefAnchor) {
        anchorStack.push(match.index)
      } else if (tag === 'label') {
        labelStack.push(match.index)
      }
    }
  }
}

test('assertAccessibleMarkup negative controls catch nested interactive buttons, unlabelled inputs, icon-only nameless buttons, and bad aria-expanded', () => {
  assert.throws(
    () =>{  assertAccessibleMarkup('<button type="button">Outer <button type="button">Inner</button></button>', 'neg') },
    /nested interactive <button> inside <button>/,
  )
  assert.throws(
    () =>{  assertAccessibleMarkup('<input type="text" placeholder="Only placeholder">', 'neg') },
    /<input> missing label/,
  )
  assert.throws(
    () =>{  assertAccessibleMarkup('<button type="button"><svg></svg></button>', 'neg') },
    /<button> missing accessible name/,
  )
  assert.throws(
    () =>{  assertAccessibleMarkup('<button type="button" aria-expanded="open">Menu</button>', 'neg') },
    /invalid aria-expanded="open"/,
  )
  assertAccessibleMarkup('<label for="f1">Burn</label><input id="f1" type="number"><button type="button" aria-expanded="false">Save</button>', 'pos')
})

test('Decision Desk WhatIfLab never nests interactive BasisRefChip buttons inside slider label elements', () => {
  const { React: RealReact, renderToStaticMarkup: renderHtml } = resolveRealReact()
  const t: Translator = (key: string, fallback?: string) => ZH[key] ?? fallback ?? key
  const studio = {
    schema: 'bizsim-studio/1',
    basis: {
      counts: { total: 2, usable: 2, conditional: 0, missing: 0, conflicting: 0 },
      items: [
        { id: 'B-1', label: 'Initial cash', value: '600000', unit: 'CNY', status: 'usable', materiality: 'decision_critical' },
        { id: 'B-2', label: 'Monthly burn', value: '50000', unit: 'CNY', status: 'usable', materiality: 'decision_critical' },
      ],
    },
    sources: [],
    model: {
      numericBasis: { 'B-1': 600000, 'B-2': 50000 },
      derived: [{ metric_id: 'M-RUNWAY', formula_ref: 'calc.runway.v1', inputs: { cash: 'B-1', monthly_burn: 'B-2' }, output: 12, unit: 'months' }],
    },
    scenarios: [],
    verdicts: [],
    criteria: [],
    errors: [],
  }
  const whatIfBrief: NonNullable<ProjectionData['brief']> = {
    call: { recommendation: 'go', confidence: 'high', confidence_reason: 'ok' },
    change: [],
    crux: [],
    gaps: [],
    against: {},
  }
  Reflect.set(whatIfBrief, 'ask', null)
  const p: ProjectionData = {
    run: { id: 'case-whatif-a11y', path: '/ws/runs/case-whatif-a11y', question: 'Runway?', phase: 'reviewed', as_of: '2026-12-07T00:00:00Z' },
    readiness: { state: 'ready' },
    brief: whatIfBrief,
    process: { level: 'standard', steps: [{ id: 'basis', state: 'ran' }] },
    final: { exists: false },
  }
  const html = renderHtml(RealReact.createElement(decisionDocument, {
    t,
    p,
    studio,
    cwd: '/ws/runs/case-whatif-a11y',
    locale: 'zh',
  }))
  const labelBlocks = [...html.matchAll(/<label\b[^>]*>[\s\S]*?<\/label>/gi)].map(m => m[0])
  assert.ok(labelBlocks.length >= 2, 'WhatIfLab renders dedicated <label for="..."> elements for numeric drivers')
  for (const block of labelBlocks) {
    assert.doesNotMatch(block, /<button\b/i, 'slider <label> must never nest interactive <button> such as BasisRefChip')
    assert.match(block, /\bfor="bsim-whatif-/i, 'slider <label> must associate to range input via for/id')
  }
  assert.match(html, /class="bsim-ref-chip"/, 'BasisRefChip still renders alongside slider label')
})

test('Decision Desk renders six-section full-lifecycle dossier, preserves middle states under lock, and restores dropped fields', async () => {
  const { React: RealReact, renderToStaticMarkup: renderHtml } = resolveRealReact()
  const t = makeTranslator('zh')
  const studio: StudioData = {
    basis: {
      counts: { total: 2, usable: 2, conditional: 0, missing: 0, conflicting: 0 },
      items: [
        { id: 'B-1', label: 'Cash', value: '500000', unit: 'CNY', status: 'usable', materiality: 'decision_critical' },
        { id: 'B-2', label: 'Monthly burn', value: '50000', unit: 'CNY', status: 'usable', materiality: 'decision_critical' },
      ],
    },
    sources: [{ id: 'SRC-1', kind: 'bp', locator: 'input/bp.md', readiness: 'evidence_ready' }],
    model: {
      numericBasis: { 'B-1': 500000, 'B-2': 50000 },
      derived: [{ metric_id: 'M-RUNWAY', formula_ref: 'calc.runway.v1', inputs: { cash: 'B-1', monthly_burn: 'B-2' }, unit: 'months' }],
    },
    scenarios: [{ scenario: 'Base', delta: '+10%', trigger: 'Q4 churn < 5%', human_owner: 'founder' }],
    verdicts: [{ lens: 'cfo', verdict: 'conditional', bucket: 'conditional', dissent_note: 'Keep cap at 13.3k' }],
    criteria: [],
    errors: [],
  }
  const readyProjection: ProjectionData = {
    run: {
      id: 'case-b2-ready',
      path: '/ws/runs/case-b2-ready',
      type: 'decision_review',
      phase: 'reviewed',
      status: 'human_review_needed',
      revision: 4,
      question: 'Launch enterprise tier?',
      as_of: '2026-12-15T10:00:00Z',
    },
    readiness: { state: 'ready', completeness: 'complete', evidence: 'supported', judgments: 'settled' },
    brief: {
      call: {
        recommendation: 'conditional_go',
        confidence: 'medium',
        confidence_reason: 'Unit economics work if CAP stays bounded.',
        owner: 'founder',
        clock: '2026-12-31',
        reversibility: 'two_way',
        review_date: '2027-01-15',
      },
      crux: [
        {
          id: 'CRX-1',
          claim: 'Enterprise CAC stays under 18k',
          why: 'Drives payback under 9 months',
          status: 'contested',
          falsifier: 'Q1 pilot CAC exceeds 25k',
          refs: ['B-1'],
        },
      ],
      gaps: [
        {
          gap: 'Signed LOIs missing',
          impact: 'Delays ARR ramp by 2 quarters',
          owner: 'sales',
          route: 'collect',
          due: '2026-12-28',
          critical: true,
        },
      ],
      change: [],
      against: {
        dissent: [{ lens: 'cfo', claim: 'Cash buffer tight', what_would_resolve: 'Close 2 prepaid pilots' }],
      },
      instrument: {
        not_done: 'Legal review pending',
        validation: {
          assessment: 'pass',
          conditions: [{ id: 'CND-1', severity: 'critical', status: 'open', text: 'Board must ratify budget cap before adopt' }],
        },
      },
    },
    candidates: {
      comparisonSet: ['C1', 'C2'],
      retryRound: 1,
      retryExhausted: false,
      items: [{ id: 'C1', inSet: true, pevCount: 1, latestVerdict: 'pass' }],
    },
    research: { status: 'approved', urlCount: 2, approved: true },
    decisions: [{ id: 'DEC-001', type: 'frame_run', phase: 'framed', option: 'confirm', candidate: '-', owner: 'human', status: 'settled', call_id: 'call_h0' }],
    lineage: { parentRun: 'case-prev', iteration: 1, rerunCount: 1 },
    feedback_notes: { count: 1, pendingBlock: null, entries: [{ index: 1, source: 'agent', disposition: 'pending', route: 'polish', text: 'Agent scratch note only' }] },
    publish: { published: false, verified: false, finalExists: false, receiptCount: 0, status: 'closed_unpublished', closedUnpublished: true },
    process: { level: 'standard', steps: [{ id: 'basis', state: 'ran' }], conditions: [{ id: 'CND-1', severity: 'critical', status: 'open', text: 'Board must ratify budget cap before adopt' }] },
    ask: { question: 'Choose route?', hitl: { type: 'review_route', phase: 'reviewed' }, options: [{ protocol_option: 'finalize', label: 'Finalize' }] },
    audit: { dids: 2, sources: 1, decisions: 1, checks: 2 },
    final: { exists: false },
  }

  const readyHtml = renderHtml(RealReact.createElement(decisionDocument, {
    t,
    p: readyProjection,
    studio,
    cwd: '/ws/runs/case-b2-ready',
    sessionId: 's-b2',
    locale: 'zh',
    userQuestions: { active: [{ callId: 'call_rev_1', state: 'continued', questions: [{ id: 'h1_review_route' }] }] },
    onRevealQuestion: () => true,
  }))

  const idxNow = readyHtml.indexOf('data-dossier-section="now"')
  const idxConclusion = readyHtml.indexOf('data-dossier-section="conclusion"')
  const idxEvidence = readyHtml.indexOf('data-dossier-section="evidence"')
  const idxAgainst = readyHtml.indexOf('data-dossier-section="against"')
  const idxDecision = readyHtml.indexOf('data-dossier-section="decision"')
  const idxDelivery = readyHtml.indexOf('data-dossier-section="delivery"')
  assert.ok(
    idxNow >= 0 && idxNow < idxConclusion && idxConclusion < idxEvidence
    && idxEvidence < idxAgainst && idxAgainst < idxDecision && idxDecision < idxDelivery,
  )
  assert.match(readyHtml, /CND-1/)
  assert.match(readyHtml, /存疑|contested/)
  assert.match(readyHtml, /Q1 pilot CAC exceeds 25k/)
  assert.match(readyHtml, /Delays ARR ramp by 2 quarters/)
  assert.match(readyHtml, /C1/)
  assert.match(readyHtml, /DEC-001/)
  assert.match(readyHtml, /call_h0/)
  assert.match(readyHtml, /Agent scratch note only/)
  assert.match(readyHtml, /data-reveal-question="call_rev_1"/)

  // Middle-state not_ready keeps evidence, studio labs, and pack_compat while locking recommendation
  const notReadyProjection: ProjectionData = {
    ...readyProjection,
    run: { ...readyProjection.run, phase: 'simulated', status: 'draft_by_agent' },
    readiness: { state: 'not_ready', completeness: 'missing:crux[0].formula_ref' },
    pack_compat: { status: 'compatible_drift', recordedVersion: '0.6.1', installedVersion: '0.6.5', recoverable: true, commands: ['bsim accept-pack <run>'] },
    blockers: [{ kind: 'pack_compat', code: 'compatible_drift', message: 'agent pack compatible_drift (0.6.1 vs 0.6.5)', recoverable: true }],
    missing: [{ field: 'crux[0].formula_ref', why: 'must use registered formula ID' }],
    ask: undefined,
  }
  const notReadyHtml = renderHtml(RealReact.createElement(briefNotReady, {
    t,
    p: notReadyProjection,
    studio,
    cwd: '/ws/runs/case-b2-ready',
    sessionId: 's-b2',
    stayInDesk: true,
    inputActions: { setDraft: () => {} },
  }))
  const multiStudio: StudioData = {
    ...studio,
    sources: [
      { id: 'SRC-1', kind: 'bp', locator: 'input/bp.md', readiness: 'evidence_ready' },
      { id: 'SRC-2', kind: 'web', locator: 'https://ref.example', readiness: 'reference_only' },
      { id: 'SRC-3', kind: 'note', locator: 'missing/file.md', readiness: 'missing' },
      { id: 'SRC-4', kind: 'memo', locator: 'other/note.md', readiness: 'pending' },
    ],
  }
  const { mountEl, root, cleanup } = mountDomContainer()
  const openedDocs: string[] = []
  const openedViews: Array<{ view: string; arg: string }> = []
  const drafts: string[] = []
  const reveals: Array<{ sid: string; cid?: string | undefined }> = []
  let acked = false
  try {
    flushSync(() => {
      root.render(RealReact.createElement(decisionDocument, {
        t,
        p: { ...readyProjection, publish: { published: true, verified: true, finalExists: true, receiptCount: 2, status: 'published' } },
        studio: multiStudio,
        cwd: '/ws/runs/case-b2-ready',
        sessionId: 's-b2',
        locale: 'zh',
        openDocument: (_s, _r, rel) => { openedDocs.push(rel); return true },
        openView: (v, a) => { openedViews.push({ view: v, arg: a }) },
        userQuestions: { active: [{ callId: 'call_rev_1', state: 'continued', questions: [{ id: 'h1_review_route' }] }] },
        onRevealQuestion: (sid, cid) => { reveals.push({ sid, cid }); return true },
      }))
    })
    await waitForCondition(() => Boolean(mountEl.querySelector('[data-reveal-question="call_rev_1"]')), 2000, 'mounted ready dossier')
    mountEl.querySelector<HTMLButtonElement>('[data-reveal-question="call_rev_1"]')?.click()
    ;[...mountEl.querySelectorAll<HTMLButtonElement>('button')].find(b => b.getAttribute('title') === 'scenarios/SCENARIOS.md')?.click()
    ;[...mountEl.querySelectorAll<HTMLButtonElement>('button')].find(b => b.textContent?.includes(t('studio.backToChat')))?.click()

    const draftNotReady = {
      ...notReadyProjection,
      publish: { published: false, verified: false, finalExists: false, receiptCount: 0, status: 'draft' },
      ask: undefined,
    }
    flushSync(() => {
      root.render(RealReact.createElement(briefNotReady, {
        t,
        p: draftNotReady,
        studio: multiStudio,
        cwd: '/ws/runs/case-b2-ready',
        sessionId: 's-b2',
        stayInDesk: false,
        inputActions: { setDraft: (d) => { drafts.push(d) } },
        openView: (v, a) => { openedViews.push({ view: v, arg: a }) },
      }))
    })
    await waitForCondition(() => Boolean([...mountEl.querySelectorAll('button')].find(b => b.textContent?.includes(t('brief.askInChat')))), 2000, 'notReady askInChat with openView')
    ;[...mountEl.querySelectorAll<HTMLButtonElement>('button')].find(b => b.textContent?.includes(t('brief.askInChat')))?.click()

    const draftAck = { filled: false, onFilled: () => { acked = true } }
    flushSync(() => {
      root.render(RealReact.createElement(briefNotReady, {
        t,
        p: draftNotReady,
        studio: multiStudio,
        cwd: '/ws/runs/case-b2-ready',
        sessionId: 's-b2',
        stayInDesk: true,
        inputActions: { setDraft: (d) => { drafts.push(d) } },
        draftAck,
      }))
    })
    await waitForCondition(() => Boolean([...mountEl.querySelectorAll('button')].find(b => b.textContent?.includes(t('brief.askInChat')))), 2000, 'notReady askInChat inDesk')
    ;[...mountEl.querySelectorAll<HTMLButtonElement>('button')].find(b => b.textContent?.includes(t('brief.askInChat')))?.click()
    await waitForCondition(
      () => Boolean([...mountEl.querySelectorAll('button')].find(b => b.textContent?.includes(t('studio.whatIfAsk')))),
      2000,
      'WhatIfAsk button mounts after the stayInDesk askInChat click',
    )
    ;[...mountEl.querySelectorAll<HTMLButtonElement>('button')].find(b => b.textContent?.includes(t('studio.whatIfAsk')))?.click()
    await waitForCondition(() => acked, 2000, 'WhatIfLab invokes draftAck.onFilled under stayInDesk')

    draftAck.filled = true
    root.render(RealReact.createElement(briefNotReady, {
      t,
      p: draftNotReady,
      studio: multiStudio,
      cwd: '/ws/runs/case-b2-ready',
      sessionId: 's-b2',
      stayInDesk: true,
      inputActions: { setDraft: (d) => { drafts.push(d) } },
      draftAck,
    }))
    await waitForCondition(() => (mountEl.textContent ?? '').includes(t('brief.draftReady')), 2000, 'WhatIfLab shows draftReady status when draftAck.filled is true')

    assert.equal(reveals.length, 1)
    assert.ok(openedDocs.includes('scenarios/SCENARIOS.md'))
    assert.ok(openedViews.some(v => v.view === 'chat'))
    assert.equal(drafts.length, 3)
    assert.equal(acked, true)
  } finally {
    cleanup()
  }

  assert.match(notReadyHtml, /data-dossier-section="evidence"/)
  assert.match(notReadyHtml, /SRC-1/)
  assert.match(notReadyHtml, /bsim-whatif-lab/)
  assert.doesNotMatch(notReadyHtml, /Unit economics work if CAP stays bounded/)
})

test('Brief adapts between live pulse and blank historical six-section dossier while separating commercial terms', async () => {
  const { React: RealReact, renderToStaticMarkup: renderHtml } = resolveRealReact()
  const t = makeTranslator('zh')
  resetStore()
  const prevFetch = globalThis.fetch
  const sampleProj: ProjectionData = {
    run: {
      id: 'case-b3-adapt',
      path: '/ws/runs/case-b3-adapt',
      type: 'decision_review',
      phase: 'reviewed',
      status: 'human_review_needed',
      question: 'Open Berlin hub?',
      as_of: '2026-12-15T10:00:00Z',
    },
    readiness: { state: 'ready', completeness: 'complete', evidence: 'supported', judgments: 'settled' },
    brief: {
      call: { recommendation: 'conditional_go', confidence: 'medium', confidence_reason: 'Need local partner SLA' },
      crux: [{ claim: 'Partner SLA < 48h', why: 'Protects retention', status: 'verified', falsifier: 'SLA slips > 72h' }],
      gaps: [{ gap: 'Local counsel signoff', impact: 'Blocks contract', owner: 'legal', route: 'verify', due: '2026-12-22' }],
      against: { dissent: [{ lens: 'ops', claim: 'Hiring lag', what_would_resolve: 'Sign recruiter' }] },
      change: [],
    },
    ask: { question: 'Pick route?', hitl: { type: 'review_route', phase: 'reviewed' }, options: [] },
    audit: { dids: 1, sources: 1, decisions: 1, checks: 1 },
    final: { exists: true },
  }
  const notReadySampleProj: ProjectionData = {
    ...sampleProj,
    run: { ...sampleProj.run, phase: 'simulated', status: 'draft_by_agent' },
    readiness: { state: 'not_ready', completeness: 'missing:crux[0].formula_ref' },
    missing: [{ field: 'crux[0].formula_ref', why: 'must use registered formula ID' }],
    pack_compat: { status: 'compatible_drift', recordedVersion: '0.6.1', installedVersion: '0.6.5', recoverable: true, commands: ['bsim accept-pack <run>'] },
    breaker: { active: true, signature: 'error:write:EACCES', count: 3, threshold: 3 },
    readErrors: ['basis/BASIS.md: unreadable'],
    errors: ['basis/BASIS.md: unreadable'],
    process: { steps: [{ id: 'basis', state: 'ran' }], conditions: [{ id: 'CND-2', severity: 'critical', status: 'open', text: 'Board sign-off required' }] },
  }
  const studioPayload: StudioData = {
    scenarios: [{ scenario: 'Berlin Downside', delta: '-15%', trigger: 'Burn > 80k', human_owner: 'ops' }],
  }
  globalThis.fetch = (input: RequestInfo | URL): Promise<Response> => {
    const url = requestUrl(input)
    if (url.includes('detail=studio')) {
      return Promise.resolve(new Response(JSON.stringify(studioPayload), { status: 200, headers: { 'content-type': 'application/json' } }))
    }
    if (url.includes('s-b3-live-nr') || url.includes('s-b3-blank-nr')) {
      return Promise.resolve(new Response(JSON.stringify(notReadySampleProj), { status: 200, headers: { 'content-type': 'application/json' } }))
    }
    if (url.includes('bizsim/projection')) {
      return Promise.resolve(new Response(JSON.stringify(sampleProj), { status: 200, headers: { 'content-type': 'application/json' } }))
    }
    return Promise.resolve(new Response(JSON.stringify({}), { status: 200, headers: { 'content-type': 'application/json' } }))
  }
  const { mountEl, root, cleanup } = mountDomContainer()

  try {
    root.render(RealReact.createElement(Brief, {
      t,
      sessionId: 's-b3-live',
      cwd: '/ws',
      locale: 'zh',
      session: { id: 's-b3-live', cwd: '/ws', blank: false },
    }))
    await waitForCondition(() => Boolean(mountEl.querySelector('[data-brief-mode="pulse"]')), 4000, 'live Brief renders pulse')
    const liveHtml = mountEl.innerHTML
    assert.match(liveHtml, /data-brief-mode="pulse"/)
    assert.match(liveHtml, /data-pulse-stage="facts"/)
    assert.match(liveHtml, /data-pulse-stage="check"/)
    assert.match(liveHtml, /data-pulse-stage="next"/)
    assert.doesNotMatch(liveHtml, /data-dossier-section="against"/)
    assert.doesNotMatch(liveHtml, /Partner SLA < 48h/)
    assert.doesNotMatch(liveHtml, /ambient\.openStudio|在决策台继续/)

    root.render(RealReact.createElement(Brief, {
      t,
      sessionId: 's-b3-live-nr',
      cwd: '/ws',
      locale: 'zh',
      session: { id: 's-b3-live-nr', cwd: '/ws', blank: false },
    }))
    await waitForCondition(() => (mountEl.textContent ?? '').includes('1 项关键约束待闭环'), 4000, 'live not_ready Brief renders pulse warning')
    const liveNrHtml = mountEl.innerHTML
    const liveNrText = mountEl.textContent ?? ''
    assert.match(liveNrHtml, /data-brief-mode="pulse"/)
    assert.match(liveNrHtml, /1 项关键约束待闭环/)
    assert.match(liveNrText, /部分文件读取失败/)
    assert.match(liveNrText, /bsim accept-pack <run>/)
    assert.match(liveNrText, /error:write:EACCES/)
    assert.match(liveNrText, /简报还没准备好/)
    assert.doesNotMatch(liveNrText, /正在推进商业推演/)
    assert.doesNotMatch(liveNrHtml, /data-dossier-section="against"/)

    root.render(RealReact.createElement(Brief, {
      t,
      sessionId: 's-b3-blank',
      cwd: '/ws',
      locale: 'zh',
      session: { id: 's-b3-blank', cwd: '/ws', blank: true, projectionValues: { workingDirectory: '/ws/runs/case-b3-adapt' } },
    }))
    await waitForCondition(
      () => Boolean(mountEl.querySelector('[data-brief-mode="dossier"]')) && (mountEl.textContent ?? '').includes('Berlin Downside'),
      4000,
      'blank historical Brief renders full six-section dossier with studio',
    )
    const blankHtml = mountEl.innerHTML
    const blankText = mountEl.textContent ?? ''
    assert.match(blankHtml, /data-brief-mode="dossier"/)
    assert.match(blankHtml, /data-dossier-section="now"/)
    assert.match(blankHtml, /data-dossier-section="against"/)
    assert.match(blankText, /Partner SLA < 48h/)
    assert.match(blankText, /Blocks contract/)

    root.render(RealReact.createElement(Brief, {
      t,
      sessionId: 's-b3-blank-nr',
      cwd: '/ws',
      locale: 'zh',
      session: { id: 's-b3-blank-nr', cwd: '/ws', blank: true, projectionValues: { workingDirectory: '/ws/runs/case-b3-adapt' } },
    }))
    await waitForCondition(
      () => Boolean(mountEl.querySelector('[data-brief-mode="dossier"]')) && (mountEl.textContent ?? '').includes('Partner SLA < 48h'),
      4000,
      'blank not_ready Brief preserves full six-section dossier',
    )
    const blankNrHtml = mountEl.innerHTML
    assert.match(blankNrHtml, /data-brief-mode="dossier"/)
    assert.match(blankNrHtml, /data-dossier-section="now"/)
    assert.match(mountEl.textContent ?? '', /Partner SLA < 48h/)

    const casesPreviewHtml = renderHtml(renderFullDossier({
      t,
      p: { ...sampleProj, readiness: undefined },
      studio: studioPayload,
      cwd: '/ws/runs/case-b3-adapt',
      sessionId: 's-b3-blank',
      locale: 'zh',
      mode: 'preview',
      readonly: true,
    }))
    assert.match(casesPreviewHtml, /data-dossier-section="now"/)
    assert.match(casesPreviewHtml, /data-dossier-section="evidence"/)
    assert.match(casesPreviewHtml, /Berlin Downside/)
    assert.doesNotMatch(casesPreviewHtml, /bsim-studio-actions/)
    assert.doesNotMatch(casesPreviewHtml, /Need local partner SLA/, 'preview mode without readiness must never leak recommendation')

    assert.equal(ZH['term.assessmentVerdict'], '评估结论')
    assert.equal(EN['term.assessmentVerdict'], 'Assessment verdict')
    assert.equal(ZH['term.decisionBrief'], '决策简报')
    assert.equal(EN['term.decisionBrief'], 'Decision brief')
    assert.match(ZH['brief.unreadable'] ?? '', /评估结论/)
    assert.doesNotMatch(ZH['brief.unreadable'] ?? '', /简报文件/)
  } finally {
    cleanup()
    globalThis.fetch = prevFetch
    resetStore()
  }
})
