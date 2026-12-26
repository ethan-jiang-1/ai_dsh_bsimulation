import { requireDir, validateFlags, type CliCommand } from '../args.ts'
import { withGuardedCaseLock } from '../../../src/lib/state.ts'
import { briefDigest, briefStatus, readBrief, renderBriefText, syncBriefFacts, writeBrief } from '../../../src/lib/brief.ts'

/** CLI command for `bsim brief <runDir> [--sync-facts] [--write] [--json]`. */
export const brief = {
  usage: 'bsim brief <runDir> [--sync-facts] [--write] [--json]',
  positionalMax: 1,
  flags: {
    'sync-facts': { type: 'boolean' },
    write: { type: 'boolean' },
    json: { type: 'boolean' },
  },
  run({ positional, flags }) {
    validateFlags(flags, brief.flags)
    const runDir = requireDir(positional[1])
    if (flags['sync-facts'] || flags.write) {
      const outcome = withGuardedCaseLock(runDir, () => {
        if (flags['sync-facts']) {
          const synced = syncBriefFacts(runDir)
          if (!synced.ok) return { ok: false as const, errors: synced.errors, updated: synced.updated, digest: null }
          if (!flags.write) return { ok: true as const, errors: [] as string[], updated: synced.updated, digest: null }
          const rendered = writeBrief(runDir)
          return rendered.ok
            ? { ok: true as const, errors: [] as string[], updated: synced.updated, digest: rendered.digest }
            : { ok: false as const, errors: rendered.errors, updated: synced.updated, digest: null }
        }
        const rendered = writeBrief(runDir)
        return rendered.ok
          ? { ok: true as const, errors: [] as string[], updated: [] as readonly string[], digest: rendered.digest }
          : { ok: false as const, errors: rendered.errors, updated: [] as readonly string[], digest: null }
      })
      if (!outcome.ok) {
        if (flags.json) {
          const status = briefStatus(runDir)
          process.stdout.write(`${JSON.stringify({
            readiness: status.readiness,
            digest: status.digest,
            errors: outcome.errors.length > 0 ? outcome.errors : status.errors,
          }, null, 2)}\n`)
          return 2
        }
        throw new Error(outcome.errors.join('; '))
      }
      if (flags.json) {
        process.stdout.write(`${JSON.stringify({
          ok: true,
          ...(flags['sync-facts'] ? { updated: outcome.updated } : {}),
          ...(outcome.digest !== null ? { digest: outcome.digest } : {}),
        }, null, 2)}\n`)
      } else {
        process.stdout.write(`${outcome.digest ?? outcome.updated.join(',')}\n`)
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
    const digest = status.digest ?? briefDigest(runDir, readBrief(runDir).raw ?? {})
    process.stdout.write(`${renderBriefText(status.brief, digest)}\n`)
    return 0
  },
} satisfies CliCommand
