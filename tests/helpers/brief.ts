import fs from 'node:fs'
import path from 'node:path'
import {
  REGION_END,
  REGION_START,
  briefDigest,
  readBrief,
  renderBriefText,
  writeBrief,
} from '../../packages/bizsim-pack/src/lib/brief.ts'
import { readState } from '../../packages/bizsim-pack/src/lib/state.ts'
import { headerValue } from '../../packages/bizsim-pack/src/lib/md.ts'
import { iterationNumber } from '../../packages/bizsim-pack/src/lib/decisions.ts'
import { parseStrictNumeric } from '../../packages/bizsim-pack/src/shared/what-if.ts'

function alignSampleBriefFromDisk(runDir: string): {
  current: number
  effect: number
  unit: string
  formulaRef: string
  metricId?: string
  strategyId?: string
  assessmentVerdict: string
} {
  let current = 600000
  let effect = 119264
  let unit = 'EUR'
  let formulaRef = 'calc.runway.v1'
  let metricId: string | undefined
  let strategyId: string | undefined
  let assessmentVerdict = 'not run'

  const basisFile = path.join(runDir, 'basis/basis.json')
  if (fs.existsSync(basisFile)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(basisFile, 'utf8')) as { items?: Array<{ basis_id?: unknown; value?: unknown }> }
      const b001 = parsed.items?.find(item => item.basis_id === 'B-001')
      const num = parseStrictNumeric(b001?.value)
      if (num !== null) current = num
    } catch { /* fallback to default */ }
  }

  const tsFile = path.join(runDir, 'scenarios/timeseries.json')
  const modelFile = path.join(runDir, 'scenarios/model.json')
  if (fs.existsSync(tsFile)) {
    try {
      const ts = JSON.parse(fs.readFileSync(tsFile, 'utf8')) as {
        currency?: string
        strategies?: Array<{ id?: string; computed?: { summary?: { ending_cash?: unknown } } }>
      }
      const base = ts.strategies?.find(s => s.id === 'base')
      const ending = parseStrictNumeric(base?.computed?.summary?.ending_cash)
      if (ending !== null) {
        effect = ending
        unit = ts.currency || unit
        formulaRef = 'cf.ending_cash.v1'
        strategyId = 'base'
      }
    } catch { /* fallback to default */ }
  } else if (fs.existsSync(modelFile)) {
    try {
      const model = JSON.parse(fs.readFileSync(modelFile, 'utf8')) as {
        derived?: Array<{ metric_id?: string; formula_ref?: string; output?: unknown; unit?: string }>
      }
      const first = model.derived?.[0]
      const out = parseStrictNumeric(first?.output)
      if (first && out !== null) {
        effect = out
        unit = first.unit || unit
        formulaRef = first.formula_ref || formulaRef
        metricId = first.metric_id
      }
    } catch { /* fallback to default */ }
  }

  const pevDir = path.join(runDir, 'pev/a')
  if (fs.existsSync(pevDir)) {
    try {
      const iters = fs.readdirSync(pevDir)
        .filter(name => name.startsWith('iter-'))
        .map(name => ({ name, num: iterationNumber(name) }))
        .filter(entry => entry.num !== null)
        .sort((a, b) => Number(a.num) - Number(b.num))
      const newest = iters[iters.length - 1]
      const validateFile = newest ? path.join(pevDir, newest.name, 'VALIDATE.md') : ''
      if (validateFile && fs.existsSync(validateFile)) {
        const raw = headerValue(fs.readFileSync(validateFile, 'utf8'), 'validation_verdict')
        const firstWord = raw ? (raw.split(/\s+/)[0] ?? '').toLowerCase() : ''
        if (firstWord) assessmentVerdict = firstWord
      }
    } catch { /* fallback to default */ }
  }

  return {
    current,
    effect,
    unit,
    formulaRef,
    ...(metricId ? { metricId } : {}),
    ...(strategyId ? { strategyId } : {}),
    assessmentVerdict,
  }
}

/** A complete v9 brief; every run type accepts this depth. */
export function sampleBrief(runDir: string, overrides: Record<string, unknown> = {}) {
  const state = readState(runDir)
  const aligned = alignSampleBriefFromDisk(runDir)
  const base = {
    schema: 'decision-brief/1',
    call: {
      recommendation: 'no_go',
      confidence: 'medium',
      confidence_reason: 'the cash math is computed; DACH economics is not verified',
      owner: 'founder',
      clock: 'before signing',
      reversibility: 'two_way',
      review_date: '2026-11-30',
      trigger: 'reopen if external cash is committed and churn < 5%',
    },
    criteria: {
      used: ['speed over cost'],
      risk_posture: 'balanced',
      opposite_branch: 'if cost is fixed, launch now',
    },
    crux: [{
      id: 'K1',
      claim: 'Cash is tight before DACH',
      why: '12-month net burn',
      status: 'verified',
      refs: ['B-001'],
      formula_ref: aligned.formulaRef,
      inputs: ['B-001'],
      falsifier: 'external cash arrives',
      owner: 'lead',
      route: 'evidence',
    }],
    change: [{
      variable: 'starting cash',
      current: aligned.current,
      unit: aligned.unit,
      period: 'month 0',
      threshold: '>= 500000',
      effect: aligned.effect,
      effect_kind: 'ending_cash',
      ...(aligned.metricId ? { metric_id: aligned.metricId } : {}),
      ...(aligned.strategyId ? { strategy_id: aligned.strategyId } : {}),
      formula_ref: aligned.formulaRef,
      rank: 1,
      source: 'B-001',
    }],
    against: {
      dissent: [{
        lens: 'cfo',
        claim: 'the pilot needs external cash',
        what_would_resolve: 'committed cash',
        resolved_by: '',
      }],
      red_team: [{ failure_mode: 'churn understated', kill_criterion: 'churn > 5%' }],
    },
    gaps: [{
      gap: 'DACH willingness to pay',
      critical: true,
      impact: 'pricing',
      owner: 'analyst',
      route: 'interviews',
      route_kind: 'evidence',
      due: '2026-11-15',
    }],
    instrument: {
      inputs: 'BP + 24 B-* rows',
      analysis: 'stress test; 3 lenses; one red team',
      panel: {
        nature: 'model personas',
        personas: ['CFO', 'CMO', 'Ops'],
        confidence: 3,
        scale: '1-5',
      },
      validation: {
        assessment: aligned.assessmentVerdict,
        candidate: 'round 2 pass',
        conditions: [{ id: 'PEV-C-1', severity: 'major', status: 'open', text: 'cap period unexplained' }],
      },
      decisions: ['H0', 'H1'],
      not_done: 'no primary research, no actuals',
    },
    ask: {
      question: 'Proceed with DACH?',
      options: [
        { label: 'Defer 12 months', consequence: 'protect cash', protocol_option: 'finalize' },
        { label: 'Capped pilot', consequence: 'cap 13.3k', protocol_option: 'finalize' },
      ],
      recommended: 'Defer 12 months',
    },
    provenance: {
      as_of: state.updated_at,
      decisions_recorded: ['H0', 'H1'],
      source_iteration: state.iteration,
      source_basis_digest: state.basis_digest,
    },
  }
  return { ...base, ...overrides }
}

export function writeBriefFile(runDir: string, brief: unknown): unknown {
  fs.mkdirSync(path.join(runDir, 'assessment'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'assessment/DECISION.json'), `${JSON.stringify(brief, null, 2)}\n`, 'utf8')
  return brief
}

/** Ensure a rendered brief exists; safe to call twice. */
export function ensureBrief(runDir: string, overrides: Record<string, unknown> = {}) {
  const file = path.join(runDir, 'assessment/DECISION.json')
  if (!fs.existsSync(file)) writeBriefFile(runDir, sampleBrief(runDir, overrides))
  const assessment = path.join(runDir, 'assessment/ASSESSMENT.md')
  fs.mkdirSync(path.dirname(assessment), { recursive: true })
  let text = fs.existsSync(assessment) ? fs.readFileSync(assessment, 'utf8') : '# Assessment\n'
  if (!text.includes(REGION_START)) {
    text = `${text.trimEnd()}\n\n${REGION_START}\n${REGION_END}\n`
    fs.writeFileSync(assessment, text, 'utf8')
  }
  const result = writeBrief(runDir)
  if (!result.ok) throw new Error(`ensureBrief: ${result.errors.join('; ')}`)
  return readBrief(runDir).brief
}

export function briefBlock(runDir: string): string {
  const { brief, raw } = readBrief(runDir)
  if (!brief || !raw) throw new Error('briefBlock: no assessment/DECISION.json')
  return renderBriefText(brief, briefDigest(runDir, raw))
}

export { briefDigest, REGION_END, REGION_START }
