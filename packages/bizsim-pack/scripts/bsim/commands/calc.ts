import { requireDir, validateFlags, type CliCommand } from '../args.ts'
import { runCaseCalculation } from '../../../src/lib/methods/run-calc.ts'

/** CLI command for `bsim calc <runDir>`. */
export const calc = {
  usage: 'bsim calc <runDir>',
  positionalMax: 1,
  flags: {},
  run({ positional, flags }) {
    validateFlags(flags, calc.flags)
    const runDir = requireDir(positional[1])
    const result = runCaseCalculation(runDir, { write: true })
    if (result.outputs.length === 0 && result.notApplicableReason) {
      process.stdout.write(`derived: not applicable (${result.notApplicableReason})\n`)
      return 0
    }
    for (const row of result.outputs) {
      const condSuffix = row.conditional_refs && row.conditional_refs.length > 0
        ? ` [conditional: ${row.conditional_refs.join(', ')}]`
        : ''
      process.stdout.write(`${row.metric_id} ${row.formula_ref} = ${row.value} ${row.unit}${condSuffix}\n`)
    }
    return 0
  },
} satisfies CliCommand
