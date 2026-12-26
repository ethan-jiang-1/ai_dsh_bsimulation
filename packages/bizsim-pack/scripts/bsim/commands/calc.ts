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
    const unitsByMetric = new Map(result.outputs.map(row => [row.metric_id, row.unit]))
    for (const row of result.outputs) {
      const condSuffix = row.conditional_refs && row.conditional_refs.length > 0
        ? ` [conditional: ${row.conditional_refs.join(', ')}]`
        : ''
      process.stdout.write(`${row.metric_id} ${row.formula_ref} = ${row.value} ${row.unit}${condSuffix}\n`)
    }
    for (const scenario of result.scenarios ?? []) {
      if (scenario.uncomputed_reason) {
        process.stdout.write(`scenario ${scenario.id}: uncomputed (${scenario.uncomputed_reason})\n`)
        continue
      }
      const isBase = scenario.id.toLowerCase() === 'base'
      const parts = Object.entries(scenario.outputs ?? {}).map(([metricId, value]) => {
        if (value === null) return `${metricId}=unrecoverable`
        const unit = unitsByMetric.get(metricId)
        const valText = unit ? `${value} ${unit}` : String(value)
        if (isBase) return `${metricId}=${valText}`
        const delta = scenario.deltas?.[metricId]
        if (delta === null || delta === undefined) return `${metricId}=${valText}`
        const sign = delta > 0 ? '+' : ''
        return `${metricId}=${valText} (delta ${sign}${delta})`
      })
      const condSuffix = scenario.conditional_refs && scenario.conditional_refs.length > 0
        ? ` [conditional: ${scenario.conditional_refs.join(', ')}]`
        : ''
      process.stdout.write(`scenario ${scenario.id}: ${parts.join('; ')}${condSuffix}\n`)
    }
    return 0
  },
} satisfies CliCommand
