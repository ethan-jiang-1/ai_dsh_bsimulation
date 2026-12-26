import { emitCliJsonFailure, requireDir, validateFlags, type CliCommand } from '../args.ts'
import { previewBasisProjection, seedBasisSources, writeBasisProjection } from '../../../src/lib/basis-render.ts'
import { BIZSIM_ERROR_CODES } from '../../../src/shared/contracts.ts'

/** CLI command for `bsim basis <runDir> [--write] [--seed-sources] [--json]`. */
export const basis = {
  usage: 'bsim basis <runDir> [--write] [--seed-sources] [--json]',
  positionalMax: 1,
  flags: {
    write: { type: 'boolean' },
    'seed-sources': { type: 'boolean' },
    json: { type: 'boolean' },
  },
  run({ positional, flags }) {
    validateFlags(flags, basis.flags)
    const runDir = requireDir(positional[1])
    const asJson = flags.json === true
    if (flags['seed-sources']) {
      const seeded = seedBasisSources(runDir)
      if (!seeded.ok) return emitCliJsonFailure(BIZSIM_ERROR_CODES.PROJECTION_INVALID, seeded.errors, asJson)
      if (flags.write) {
        const result = writeBasisProjection(runDir)
        if (!result.ok) {
          if (asJson) {
            process.stdout.write(`${JSON.stringify({ ok: false, code: BIZSIM_ERROR_CODES.PROJECTION_INVALID, errors: result.errors, seeded }, null, 2)}\n`)
            return 2
          }
          throw new Error(result.errors.join('; '))
        }
        if (asJson) {
          process.stdout.write(`${JSON.stringify({ ...result, seeded }, null, 2)}\n`)
        } else {
          process.stdout.write(`seeded ${seeded.source_count} source(s), ${seeded.seeded_coverage} coverage gap(s); projected ${result.count} row(s) -> ${result.file}\n`)
        }
        return 0
      }
      if (asJson) {
        process.stdout.write(`${JSON.stringify(seeded, null, 2)}\n`)
      } else {
        process.stdout.write(
          `seeded ${seeded.source_count} source(s) (src1=${seeded.seeded_src1 ? 'added' : 'kept'}, coverage_added=${seeded.seeded_coverage})\n`,
        )
      }
      return 0
    }
    if (flags.write) {
      const result = writeBasisProjection(runDir)
      if (!result.ok) return emitCliJsonFailure(BIZSIM_ERROR_CODES.PROJECTION_INVALID, result.errors, asJson)
      if (asJson) {
        process.stdout.write(`${JSON.stringify(result, null, 2)}\n`)
      } else {
        process.stdout.write(`projected ${result.count} row(s) -> ${result.file}\n`)
      }
      return 0
    }
    const preview = previewBasisProjection(runDir)
    if (!preview.ok) return emitCliJsonFailure(BIZSIM_ERROR_CODES.PROJECTION_INVALID, preview.errors, asJson)
    if (asJson) {
      process.stdout.write(`${JSON.stringify(preview, null, 2)}\n`)
    } else {
      process.stdout.write(`${preview.table}\n`)
    }
    return 0
  },
} satisfies CliCommand
