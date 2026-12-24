import { requireDir, validateFlags, type CliCommand } from '../args.ts'
import { withGuardedCaseLock } from '../../../src/lib/state.ts'
import { briefDigest, briefStatus, renderBriefText, writeBrief } from '../../../src/lib/brief.ts'

/** CLI command for `bsim brief <runDir> [--write] [--json]`. */
export const brief = {
  usage: 'bsim brief <runDir> [--write] [--json]',
  positionalMax: 1,
  flags: {
    write: { type: 'boolean' },
    json: { type: 'boolean' },
  },
  run({ positional, flags }) {
    validateFlags(flags, brief.flags)
    const runDir = requireDir(positional[1])
    if (flags.write) {
      const result = withGuardedCaseLock(runDir, () => writeBrief(runDir))
      if (!result.ok) {
        if (flags.json) {
          const status = briefStatus(runDir)
          process.stdout.write(`${JSON.stringify({
            readiness: status.readiness,
            digest: status.digest,
            errors: result.errors.length > 0 ? result.errors : status.errors,
          }, null, 2)}\n`)
          return 2
        }
        throw new Error(result.errors.join('; '))
      }
      if (flags.json) {
        process.stdout.write(`${JSON.stringify({ ok: true, digest: result.digest }, null, 2)}\n`)
      } else {
        process.stdout.write(`${result.digest}\n`)
      }
      return 0
    }
    const status = briefStatus(runDir)
    if (flags.json) {
      process.stdout.write(`${JSON.stringify({
        readiness: status.readiness,
        digest: status.digest,
        errors: status.errors,
      }, null, 2)}\n`)
      return status.brief && status.errors.length === 0 ? 0 : 2
    }
    if (!status.brief) throw new Error(status.errors.join('; ') || 'assessment/DECISION.json is missing')
    process.stdout.write(`${renderBriefText(status.brief, status.digest ?? briefDigest(runDir, status.brief))}\n`)
    return 0
  },
} satisfies CliCommand
