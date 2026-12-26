import { requireDir, validateFlags, type CliCommand } from '../args.ts'
import { previewBasisProjection, writeBasisProjection } from '../../../src/lib/basis-render.ts'

/** CLI command for `bsim basis <runDir> [--write] [--json]`. */
export const basis = {
  usage: 'bsim basis <runDir> [--write] [--json]',
  positionalMax: 1,
  flags: {
    write: { type: 'boolean' },
    json: { type: 'boolean' },
  },
  run({ positional, flags }) {
    validateFlags(flags, basis.flags)
    const runDir = requireDir(positional[1])
    if (flags.write) {
      const result = writeBasisProjection(runDir)
      if (!result.ok) {
        if (flags.json) {
          process.stdout.write(`${JSON.stringify({ ok: false, errors: result.errors }, null, 2)}\n`)
          return 2
        }
        throw new Error(result.errors.join('; '))
      }
      if (flags.json) {
        process.stdout.write(`${JSON.stringify(result, null, 2)}\n`)
      } else {
        process.stdout.write(`projected ${result.count} row(s) -> ${result.file}\n`)
      }
      return 0
    }
    const preview = previewBasisProjection(runDir)
    if (!preview.ok) {
      if (flags.json) {
        process.stdout.write(`${JSON.stringify({ ok: false, errors: preview.errors }, null, 2)}\n`)
        return 2
      }
      throw new Error(preview.errors.join('; '))
    }
    if (flags.json) {
      process.stdout.write(`${JSON.stringify(preview, null, 2)}\n`)
    } else {
      process.stdout.write(`${preview.table}\n`)
    }
    return 0
  },
} satisfies CliCommand
