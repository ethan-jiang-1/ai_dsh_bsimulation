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

/** A complete v9 brief; every run type accepts this depth. */
export function sampleBrief(runDir: string, overrides: Record<string, unknown> = {}) {
  const state = readState(runDir)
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
      formula_ref: 'calc.runway.v1',
      inputs: ['B-001'],
      falsifier: 'external cash arrives',
      owner: 'lead',
      route: 'evidence',
    }],
    change: [{
      variable: 'starting cash',
      current: 600000,
      unit: 'EUR',
      period: 'month 0',
      threshold: '>= 500000',
      effect: 119264,
      effect_kind: 'ending_cash',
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
        assessment: 'not run',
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
  const { brief } = readBrief(runDir)
  if (!brief) throw new Error('briefBlock: no assessment/DECISION.json')
  return renderBriefText(brief, briefDigest(runDir, brief))
}

export { briefDigest, REGION_END, REGION_START }
