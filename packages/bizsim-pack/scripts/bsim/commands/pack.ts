import { optionalText, requireDir, validateFlags, type CliCommand } from '../args.ts'
import { withExternalCaseOutput } from '../../../src/lib/case-ops.ts'
import { renderDecisionPack } from '../../../src/lib/pack.ts'

/** CLI command for `bsim pack <runDir> [--out <file>] [--json]`. */
export const pack = {
  usage: 'bsim pack <runDir> [--out <file>] [--json]',
  positionalMax: 1,
  flags: {
    out: { type: 'string', role: 'outFile', missingMessage: 'missing --out <file>' },
    json: { type: 'boolean' },
  },
  run({ positional, flags }) {
    validateFlags(flags, pack.flags)
    const runDir = requireDir(positional[1])
    const result = renderDecisionPack(runDir)
    const out = optionalText(flags, 'out', null)
    if (out) {
      const file = withExternalCaseOutput(
        { caseDir: runDir, out, allowOverwrite: true, label: 'pack target' },
        () => result.markdown,
      )
      if (flags.json) {
        process.stdout.write(`${JSON.stringify({ degraded: result.degraded, errors: result.errors }, null, 2)}\n`)
      } else {
        process.stdout.write(`${file}\n`)
      }
      return 0
    }
    if (flags.json) {
      process.stdout.write(`${JSON.stringify({ degraded: result.degraded, errors: result.errors }, null, 2)}\n`)
      return 0
    }
    process.stdout.write(result.markdown)
    return 0
  },
} satisfies CliCommand
