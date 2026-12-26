import { requireDir, validateFlags, type CliCommand } from '../args.ts'
import { withGuardedCaseLock } from '../../../src/lib/state.ts'
import {
  briefDigest,
  briefStatus,
  readBrief,
  renderBriefText,
  syncBriefFacts,
  syncFinalSections,
  writeBrief,
} from '../../../src/lib/brief.ts'
import { BIZSIM_ERROR_CODES } from '../../../src/shared/contracts.ts'

/** CLI command for `bsim brief <runDir> [--sync-facts] [--sync-final] [--write] [--json]`. */
export const brief = {
  usage: 'bsim brief <runDir> [--sync-facts] [--sync-final] [--write] [--json]',
  positionalMax: 1,
  flags: {
    'sync-facts': { type: 'boolean' },
    'sync-final': { type: 'boolean' },
    write: { type: 'boolean' },
    json: { type: 'boolean' },
  },
  run({ positional, flags }) {
    validateFlags(flags, brief.flags)
    const runDir = requireDir(positional[1])
    if (flags['sync-facts'] || flags['sync-final'] || flags.write) {
      const outcome = withGuardedCaseLock(runDir, () => {
        let updated: readonly string[] = []
        let finalUpdated: readonly string[] = []
        let digest: string | null = null
        if (flags['sync-facts']) {
          const synced = syncBriefFacts(runDir)
          if (!synced.ok) return { ok: false as const, errors: synced.errors, updated: synced.updated, finalUpdated, digest }
          updated = synced.updated
        }
        if (flags.write) {
          const rendered = writeBrief(runDir)
          if (!rendered.ok) return { ok: false as const, errors: rendered.errors, updated, finalUpdated, digest }
          digest = rendered.digest
        }
        if (flags['sync-final']) {
          const syncedFinal = syncFinalSections(runDir)
          if (!syncedFinal.ok) return { ok: false as const, errors: syncedFinal.errors, updated, finalUpdated, digest }
          finalUpdated = syncedFinal.updated
        }
        return { ok: true as const, errors: [] as string[], updated, finalUpdated, digest }
      })
      if (!outcome.ok) {
        if (flags.json) {
          const status = briefStatus(runDir)
          process.stdout.write(`${JSON.stringify({
            ok: false,
            code: BIZSIM_ERROR_CODES.PROJECTION_INVALID,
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
          ...(flags['sync-final'] ? { final_updated: outcome.finalUpdated } : {}),
          ...(outcome.digest !== null ? { digest: outcome.digest } : {}),
        }, null, 2)}\n`)
      } else {
        const parts = outcome.digest ?? [...outcome.updated, ...outcome.finalUpdated].join(',')
        process.stdout.write(`${parts}\n`)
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
