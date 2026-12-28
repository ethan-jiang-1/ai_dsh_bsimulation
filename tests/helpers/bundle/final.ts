import fs from 'node:fs'
import path from 'node:path'
import { planDigest } from '../../../packages/bizsim-pack/src/lib/digest.ts'
import { latestDecision } from '../../../packages/bizsim-pack/src/lib/ledger.ts'
import { V9_FINAL_SECTIONS } from '../../../packages/bizsim-pack/src/lib/gates/final.ts'
import { REGION_START, syncBriefFacts, writeBrief } from '../../../packages/bizsim-pack/src/lib/brief.ts'
import { briefBlock, ensureBrief } from '../brief.ts'
import { readStateDoc } from './state-doc.ts'

export const FINAL_SECTIONS = [
  'One-minute summary',
  'Decision question',
  'BP basis and fragile assumptions',
  'Scenario table',
  'Key judgments',
  'Expert panel',
  'Red team',
  'Risks and triggers',
  '90-day actions',
  'Evidence map',
  'Human decision record',
  'Open gaps',
]

/**
 * Write deliverables/FINAL.md in `runDir`.
 * @param {string} runDir
 * @param {{ sections?: string[] | null; body?: string }} [opts]
 * @returns {void}
 */
export function writeFinal(
  runDir: string,
  { sections = null, body = 'The plan depends on seat pricing and cash.' }: { sections?: string[] | null; body?: string } = {},
): void {
  const state = readStateDoc(runDir)
  const disposition = latestDecision(runDir, 'candidate_disposition', ['reviewed', 'validated'])
  const decision = disposition?.id ?? 'DEC-001'
  const v9 = Number.isInteger(state.run_schema_version) && (state.run_schema_version ?? 0) >= 9
  const list = (sections ?? (v9 ? V9_FINAL_SECTIONS : FINAL_SECTIONS))
    .map(section => (v9 && section === 'One-minute summary' ? 'Decision brief' : section))
  if (v9) ensureBrief(runDir)
  const block = v9 ? briefBlock(runDir) : null
  const text = list
    .map((section) => {
      if (section === 'Decision brief') return block
      if (section === 'Evidence map') {
        return `## Evidence map\n\n| claim | basis | judgment | decision | evidence |\n|---|---|---|---|---|\n| summary | B-001 | none | ${decision} | BP |`
      }
      if (section === 'Human decision record') return `## Human decision record\n\n${decision} adopted.`
      if (section === 'Open gaps') return '## Open gaps\n\nnone'
      return `## ${section}\n\n${body}`
    })
    .join('\n\n')
  fs.writeFileSync(path.join(runDir, 'deliverables/FINAL.md'), `# FINAL\n\n- outcome_kind: adopted\n\n${text}\n`, 'utf8')
}

function setHeader(text: string, key: string, value: string): string {
  const pattern = new RegExp(`^\\s*-\\s*${key}:.*$`, 'im')
  if (pattern.test(text)) return text.replace(pattern, `- ${key}: ${value}`)
  const lines = text.split('\n')
  lines.splice(1, 0, '', `- ${key}: ${value}`)
  return lines.join('\n')
}

/**
 * Put the current iteration/digests into the evidence the gates inspect.
 * @param {string} runDir
 * @returns {void}
 */
export function syncEvidenceHeaders(runDir: string): void {
  const state = readStateDoc(runDir)
  const iteration = String(state.iteration ?? 0)
  const basis = state.basis_digest ?? 'null'
  // A frozen basis binds the brief's provenance: the fixture keeps the authored
  // brief in step with the case the way an author re-rendering it would.
  const briefPath = path.join(runDir, 'assessment/DECISION.json')
  if (fs.existsSync(briefPath)) {
    const brief = JSON.parse(fs.readFileSync(briefPath, 'utf8')) as { provenance?: Record<string, unknown> }
    if (brief.provenance && brief.provenance.source_basis_digest !== state.basis_digest) {
      brief.provenance.source_basis_digest = state.basis_digest ?? null
      fs.writeFileSync(briefPath, `${JSON.stringify(brief, null, 2)}\n`, 'utf8')
    }
  }
  const assessment = path.join(runDir, 'assessment/ASSESSMENT.md')
  if (fs.existsSync(assessment)) {
    let text = fs.readFileSync(assessment, 'utf8')
    text = setHeader(text, 'source_iteration', iteration)
    text = setHeader(text, 'source_basis_digest', basis)
    fs.writeFileSync(assessment, text, 'utf8')
    if (
      Number.isInteger(state.run_schema_version)
      && (state.run_schema_version ?? 0) >= 9
      && fs.existsSync(path.join(runDir, 'assessment/DECISION.json'))
      && text.includes(REGION_START)
    ) {
      if (
        state.phase !== 'closed'
        && state.status !== 'blocked'
        && state.status !== 'superseded'
        && state.status !== 'accepted_working_view'
        && state.status !== 'closed_unpublished'
      ) {
        const synced = syncBriefFacts(runDir)
        if (!synced.ok) throw new Error(`syncEvidenceHeaders syncBriefFacts: ${synced.errors.join('; ')}`)
        const res = writeBrief(runDir)
        if (!res.ok) throw new Error(`syncEvidenceHeaders writeBrief: ${res.errors.join('; ')}`)
      }
    }
  }
  const pevA = path.join(runDir, 'pev/a')
  if (fs.existsSync(pevA)) {
    for (const entry of fs.readdirSync(pevA).filter(name => name.startsWith('iter-'))) {
      for (const file of ['PLAN.md', 'VALIDATE.md']) {
        const target = path.join(pevA, entry, file)
        if (!fs.existsSync(target)) continue
        let text = fs.readFileSync(target, 'utf8')
        text = setHeader(text, 'source_iteration', iteration)
        text = setHeader(text, 'source_basis_digest', basis)
        fs.writeFileSync(target, text, 'utf8')
      }
    }
  }
  const active = state.active_candidate
  if (!active) return
  const plan = path.join(runDir, 'candidates', active, 'PLAN.md')
  if (fs.existsSync(plan)) {
    let text = fs.readFileSync(plan, 'utf8')
    text = setHeader(text, 'source_iteration', iteration)
    text = setHeader(text, 'source_basis_digest', basis)
    fs.writeFileSync(plan, text, 'utf8')
  }
  const lane = path.join(runDir, 'candidates', active, 'pev/c')
  if (!fs.existsSync(lane) || !fs.existsSync(plan)) return
  const digest = planDigest(runDir, active)
  for (const entry of fs.readdirSync(lane).filter(name => name.startsWith('iter-'))) {
    for (const file of ['PLAN.md', 'VALIDATE.md']) {
      const target = path.join(lane, entry, file)
      if (!fs.existsSync(target)) continue
      let text = fs.readFileSync(target, 'utf8')
      text = setHeader(text, 'source_iteration', iteration)
      text = setHeader(text, 'plan_digest', digest)
      fs.writeFileSync(target, text, 'utf8')
    }
  }
}
