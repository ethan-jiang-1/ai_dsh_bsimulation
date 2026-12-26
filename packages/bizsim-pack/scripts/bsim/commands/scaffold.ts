import { emitCliJsonFailure, optionalText, requireDir, requireText, validateFlags, type CliCommand } from '../args.ts'
import { scaffoldAssessment, scaffoldCandidate, scaffoldFinal, scaffoldPev, type ScaffoldResult } from '../../../src/lib/scaffold.ts'
import { asText } from '../../../src/lib/value.ts'
import { BIZSIM_ERROR_CODES } from '../../../src/shared/contracts.ts'

function emitScaffoldResult(result: ScaffoldResult, asJson: boolean): number {
  if (!result.ok) return emitCliJsonFailure(BIZSIM_ERROR_CODES.PROJECTION_INVALID, result.errors, asJson)
  if (asJson) {
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`)
  } else {
    const action = result.wrote ? 'scaffolded' : 'previewed'
    process.stdout.write(`${action} ${result.target}: ${result.files.join(', ')}\n`)
  }
  return 0
}

const scaffoldAssessmentCmd = {
  usage: 'bsim scaffold assessment <runDir> [--write] [--json]',
  positionalMax: 1,
  flags: {
    write: { type: 'boolean' },
    json: { type: 'boolean' },
  },
  run({ positional, flags }) {
    validateFlags(flags, scaffoldAssessmentCmd.flags)
    const result = scaffoldAssessment(requireDir(positional[1]), { write: flags.write === true })
    return emitScaffoldResult(result, flags.json === true)
  },
} satisfies CliCommand

const scaffoldPevCmd = {
  usage: 'bsim scaffold pev <runDir> --lane <a|c> [--candidate <id>] [--iter <n>] [--write] [--json]',
  positionalMax: 1,
  flags: {
    lane: { type: 'string', missingMessage: 'missing --lane <a|c>' },
    candidate: { type: 'string' },
    iter: { type: 'string', allowNumber: true },
    write: { type: 'boolean' },
    json: { type: 'boolean' },
  },
  run({ positional, flags }) {
    validateFlags(flags, scaffoldPevCmd.flags)
    let iter: number | undefined
    if (flags.iter !== undefined) {
      const raw = asText(flags.iter).trim()
      if (!/^[1-3]$/.test(raw)) {
        const msg = `--iter must be an integer between 1 and 3 (got "${raw}"); PEV allows at most 3 attempts`
        if (flags.json === true) {
          process.stdout.write(`${JSON.stringify({ ok: false, code: BIZSIM_ERROR_CODES.PROJECTION_INVALID, errors: [msg] }, null, 2)}\n`)
          return 2
        }
        throw new Error(msg)
      }
      iter = Number(raw)
    }
    const result = scaffoldPev(requireDir(positional[1]), {
      lane: requireText(flags, 'lane', 'missing --lane <a|c>'),
      candidate: optionalText(flags, 'candidate'),
      iter,
      write: flags.write === true,
    })
    return emitScaffoldResult(result, flags.json === true)
  },
} satisfies CliCommand

const scaffoldCandidateCmd = {
  usage: 'bsim scaffold candidate <runDir> --candidate <id> [--level <sketch|draft|candidate>] [--write] [--json]',
  positionalMax: 1,
  flags: {
    candidate: { type: 'string', missingMessage: 'missing --candidate <id>' },
    level: { type: 'string' },
    write: { type: 'boolean' },
    json: { type: 'boolean' },
  },
  run({ positional, flags }) {
    validateFlags(flags, scaffoldCandidateCmd.flags)
    const result = scaffoldCandidate(requireDir(positional[1]), {
      candidate: requireText(flags, 'candidate', 'missing --candidate <id>'),
      level: optionalText(flags, 'level'),
      write: flags.write === true,
    })
    return emitScaffoldResult(result, flags.json === true)
  },
} satisfies CliCommand

const scaffoldFinalCmd = {
  usage: 'bsim scaffold final <runDir> [--write] [--json]',
  positionalMax: 1,
  flags: {
    write: { type: 'boolean' },
    json: { type: 'boolean' },
  },
  run({ positional, flags }) {
    validateFlags(flags, scaffoldFinalCmd.flags)
    const result = scaffoldFinal(requireDir(positional[1]), { write: flags.write === true })
    return emitScaffoldResult(result, flags.json === true)
  },
} satisfies CliCommand

/** CLI command for `bsim scaffold <assessment|pev|candidate|final> <runDir> ...`. */
export const scaffold = {
  usage: 'bsim scaffold <assessment|pev|candidate|final> <runDir> [--write] [--json]',
  positionalMax: 2,
  subcommands: {
    assessment: scaffoldAssessmentCmd,
    pev: scaffoldPevCmd,
    candidate: scaffoldCandidateCmd,
    final: scaffoldFinalCmd,
  },
} satisfies CliCommand
