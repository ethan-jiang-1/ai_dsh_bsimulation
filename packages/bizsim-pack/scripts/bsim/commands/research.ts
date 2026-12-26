import fs from 'node:fs'
import path from 'node:path'
import { requireDir, requireText, optionalText, validateFlags, type CliCommand } from '../args.ts'
import { appendDecision, journalAppend } from '../../../src/lib/ledger.ts'
import {
  hasDecision,
  nextSourceId,
  basisWithSourceRow,
  readPlan,
  readResults,
  readSources,
  readinessDocument,
  researchApprovalOf,
  planDocuments,
  resultsDocuments,
  sourcesDocument,
  validatePlan,
  writePlan,
} from '../../../src/lib/research.ts'
import { writeTransaction } from '../../../src/lib/write.ts'
import { readEvidencePosture } from '../../../src/lib/posture.ts'
import { nowIso, withGuardedCaseLock, withLock } from '../../../src/lib/state.ts'
import { errorCodeOf } from '../../../src/lib/value.ts'

function assertResearchAllowedByPosture(runDir: string, verb: string): void {
  const posture = readEvidencePosture(runDir)
  if (posture.status === 'unreadable') {
    throw new Error(`research ${verb} refused: ${posture.error}`)
  }
  if (posture.evidence === 'bp_only') {
    throw new Error(`research ${verb} refused: frame/GOAL.md declares evidence: bp_only`)
  }
}

const plan = {
  usage: 'bsim research plan <runDir> --file <plan.json>',
  positionalMax: 1,
  flags: {
    file: { type: 'string' },
  },
  run({ positional, flags }) {
    validateFlags(flags, plan.flags)
    const runDir = requireDir(positional[1])
    const file = path.resolve(requireText(flags, 'file'))
    let raw: string
    try {
      // bizsim-lint-allow no-raw-case-fs: reads external --file <plan.json> supplied on CLI
      raw = fs.readFileSync(file, 'utf8')
    } catch (error) {
      // Name the input and the class, never a kernel errno on the caller's path
      // (BUG-778).
      const code = errorCodeOf(error) ?? ''
      if (code === 'ENOENT') throw new Error(`research plan file not found: ${file}`)
      if (code === 'EISDIR') throw new Error(`research plan file is not a regular file: ${file}`)
      throw new Error(`research plan file cannot be read: ${file}`)
    }
    let data: unknown
    try {
      data = JSON.parse(raw)
    } catch {
      throw new Error(`research plan file is not valid JSON: ${file}`)
    }
    if (!validatePlan(data)) throw new Error(`invalid research plan: ${file}`)
    withGuardedCaseLock(runDir, (state) => {
      // A terminal or blocked case must not have its artifact set rewritten;
      // `approve`/`record`/`accept` are all phase-bound, `plan` was not (BUG-779).
      const status = state.status
      if (status === 'blocked' || status === 'superseded' || state.phase === 'closed') {
        throw new Error(`research plan refused: case is ${status === 'blocked' || status === 'superseded' ? status : 'closed'}`)
      }
      assertResearchAllowedByPosture(runDir, 'plan')
      writePlan(runDir, data)
    })
    process.stdout.write(`wrote research/plan.json (${data.urls.length} URL(s)); approve it before execution\n`)
    return 0
  },
} satisfies CliCommand

const approve = {
  usage: 'bsim research approve <runDir> --plan <id> [--owner human|operator]',
  positionalMax: 1,
  flags: {
    plan: { type: 'string' },
    owner: { type: 'string' },
  },
  run({ positional, flags }) {
    validateFlags(flags, approve.flags)
    const runDir = requireDir(positional[1])
    const planId = requireText(flags, 'plan')
    const owner = optionalText(flags, 'owner', 'human')
    const id = withLock(runDir, () => {
      assertResearchAllowedByPosture(runDir, 'approve')
      const currentPlan = readPlan(runDir)
      if (currentPlan.plan_id !== planId) throw new Error(`research plan is ${currentPlan.plan_id}, not ${planId}`)
      if (currentPlan.status !== 'draft') throw new Error(`research plan is already ${currentPlan.status}`)
      // The decision row and the plan it approves are one fact: the mirror is
      // rendered from the id the same commit issues, so a failed plan write
      // cannot leave an approval the ledger records but the plan does not
      // (BUG-784).
      return appendDecision(runDir, {
        type: 'research_approve',
        option: 'approve',
        owner,
        note: `plan=${currentPlan.plan_id}`,
        documents: decisionId => planDocuments({
          ...currentPlan,
          status: 'approved',
          approved_by: decisionId,
          approved_at: nowIso(),
        }),
      })
    })
    process.stdout.write(`${id}\n`)
    return 0
  },
} satisfies CliCommand

const record = {
  usage: 'bsim research record <runDir> --url <https> --sha256 <hex> --retrieved-at <iso> --license <text> --freshness <text> --quality <text> [--note <text>]',
  positionalMax: 1,
  flags: {
    url: { type: 'string' },
    sha256: { type: 'string' },
    'retrieved-at': { type: 'string' },
    license: { type: 'string' },
    freshness: { type: 'string' },
    quality: { type: 'string' },
    note: { type: 'string' },
  },
  run({ positional, flags }) {
    validateFlags(flags, record.flags)
    const runDir = requireDir(positional[1])
    const url = requireText(flags, 'url')
    const sha256 = requireText(flags, 'sha256')
    const retrievedAt = requireText(flags, 'retrieved-at')
    const license = requireText(flags, 'license')
    const freshness = requireText(flags, 'freshness')
    const quality = requireText(flags, 'quality')
    const note = optionalText(flags, 'note', '')
    let parsedUrl: URL
    try {
      parsedUrl = new URL(url)
    } catch {
      throw new Error('research URL must be a valid https URL')
    }
    if (parsedUrl.protocol !== 'https:' || !parsedUrl.hostname || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(url)) {
      throw new Error('research URL must be a valid https URL')
    }
    if (!/^[a-f0-9]{64}$/.test(sha256)) throw new Error('--sha256 must be 64 lowercase hex')
    const isoRe = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2}))?$/
    if (!isoRe.test(retrievedAt) || Number.isNaN(Date.parse(retrievedAt))) {
      throw new Error('--retrieved-at must be an ISO-8601 timestamp')
    }

    const sourceId = withGuardedCaseLock(runDir, (state) => {
      const currentPlan = readPlan(runDir)
      if (currentPlan.status !== 'approved') throw new Error('research plan is not approved')
      const approval = researchApprovalOf(runDir, currentPlan)
      if (!approval.approved) throw new Error(`research plan is not approved in the decision ledger: ${approval.reason}`)
      if (!currentPlan.urls.some(entry => entry.url === url)) throw new Error(`URL ${url} is not in the approved plan`)
      if (!['intake', 'framed', 'basis'].includes(state.phase)) {
        throw new Error(`research record is pre-simulation (intake|framed|basis); current: ${state.phase}`)
      }

      const sources = readSources(runDir)
      const id = nextSourceId(sources.sources)
      const results = readResults(runDir)
      results.results.push({ source_id: id, url, retrieved_at: retrievedAt, sha256, license, freshness, quality, note })
      const source = {
        source_id: id,
        kind: 'url',
        locator: url,
        owner: 'lead',
        sha256,
        readiness: 'reference_only',
        sensitivity: 'public',
        note: `research ${currentPlan.plan_id}; license ${license}; freshness ${freshness}; quality ${quality}`,
      }
      sources.sources.push(source)
      // One capture is four views of the same row: results.json, RESULTS.md,
      // sources.json, and the ## Sources row land together or not at all, so a
      // retry cannot allocate SRC-3 for the same URL (BUG-785).
      writeTransaction(runDir, [
        ...resultsDocuments(results),
        sourcesDocument(sources),
        { file: 'basis/BASIS.md', text: basisWithSourceRow(runDir, source) },
      ])
      return id
    })
    process.stdout.write(`${sourceId}\n`)
    return 0
  },
} satisfies CliCommand

const accept = {
  usage: 'bsim research accept <runDir> --source <id> --reviewer <DEC-id>',
  positionalMax: 1,
  flags: {
    source: { type: 'string' },
    reviewer: { type: 'string' },
  },
  run({ positional, flags }) {
    validateFlags(flags, accept.flags)
    const runDir = requireDir(positional[1])
    const sourceId = requireText(flags, 'source')
    const reviewer = requireText(flags, 'reviewer')
    if (!/^DEC-\d+$/.test(reviewer)) throw new Error('--reviewer must be a DEC-* id')
    withGuardedCaseLock(runDir, (state) => {
      if (state.status === 'blocked' || state.status === 'superseded') {
        throw new Error(`research accept refused: case status is ${state.status}`)
      }
      if (state.phase !== 'reviewed') throw new Error(`research accept is an H1 review at reviewed (current: ${state.phase})`)
      const currentPlan = readPlan(runDir)
      const approval = researchApprovalOf(runDir, currentPlan)
      if (!approval.approved) {
        throw new Error(`research accept refused: research approval is not active (${approval.reason})`)
      }
      if (!hasDecision(runDir, reviewer)) throw new Error(`reviewer ${reviewer} is not in decisions/DECISIONS.md`)
      const sources = readSources(runDir)
      const source = sources.sources.find(entry => entry.source_id === sourceId)
      if (!source) throw new Error(`source ${sourceId} is not in basis/sources.json`)
      if (source.kind !== 'url') throw new Error(`source ${sourceId} is not a captured URL`)
      source.readiness = 'evidence_ready'
      source.reviewed_by = reviewer
      // The readiness is one fact with two views and one journal entry; a
      // disagreement between them is not a state anyone can act on (BUG-792).
      writeTransaction(runDir, [
        sourcesDocument(sources),
        { file: 'basis/BASIS.md', text: readinessDocument(runDir, sourceId, 'evidence_ready') },
        { ...journalAppend('lead', `Research source ${sourceId} accepted by ${reviewer}`), append: true },
      ])
    })
    process.stdout.write(`${sourceId} -> evidence_ready (${reviewer})\n`)
    return 0
  },
} satisfies CliCommand

const SUBCOMMANDS: Readonly<Record<string, CliCommand>> = { plan, approve, record, accept }

/** CLI command for `bsim research <plan|approve|record|accept> <runDir> ...`. */
export const research = {
  usage: 'bsim research <plan|approve|record|accept> <runDir> ...',
  subcommands: SUBCOMMANDS,
  run({ positional, flags }) {
    const sub = positional[1]
    const target = sub && Object.hasOwn(SUBCOMMANDS, sub) ? SUBCOMMANDS[sub] : undefined
    if (!sub || !target?.run) {
      throw new Error(`unknown research subcommand: ${sub ?? '(none)'}; expected plan|approve|record|accept`)
    }
    return target.run({ positional: positional.slice(1), flags })
  },
} satisfies CliCommand
