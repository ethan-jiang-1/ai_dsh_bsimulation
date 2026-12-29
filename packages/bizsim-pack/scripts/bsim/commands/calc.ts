import { emitCliJsonFailure, requireDir, validateFlags, type CliCommand } from '../args.ts'
import { runCaseCalculation } from '../../../src/lib/methods/run-calc.ts'
import {
  preflightScenarioProjection,
  projectScenarioTables,
  type ScenarioProjectionResult,
} from '../../../src/lib/scenario-render.ts'
import { errorMessageOf } from '../../../src/lib/value.ts'
import { BIZSIM_ERROR_CODES } from '../../../src/shared/contracts.ts'

/** CLI command for `bsim calc <runDir> [--project] [--json]`. */
export const calc = {
  usage: 'bsim calc <runDir> [--project] [--json]',
  positionalMax: 1,
  flags: {
    project: { type: 'boolean' },
    json: { type: 'boolean' },
  },
  run({ positional, flags }) {
    validateFlags(flags, calc.flags)
    const runDir = requireDir(positional[1])
    const asJson = flags.json === true
    // Preflight target Markdown sections/columns before mutating the declared scenario artifact.
    if (flags.project) {
      const preflight = preflightScenarioProjection(runDir)
      if (!preflight.ok) {
        return emitCliJsonFailure(BIZSIM_ERROR_CODES.PROJECTION_INVALID, preflight.errors, asJson)
      }
    }
    let result
    try {
      result = runCaseCalculation(runDir, { write: true })
    } catch (error) {
      return emitCliJsonFailure(BIZSIM_ERROR_CODES.PROJECTION_INVALID, [errorMessageOf(error)], asJson)
    }
    let projection: ScenarioProjectionResult | null = null
    if (flags.project) {
      projection = projectScenarioTables(runDir)
      if (!projection.ok) {
        return emitCliJsonFailure(BIZSIM_ERROR_CODES.PROJECTION_INVALID, projection.errors, asJson)
      }
    }
    if (asJson) {
      process.stdout.write(`${JSON.stringify({
        ok: true,
        method: result.method,
        model_path: result.modelPath,
        outputs: result.outputs,
        ...(result.scenarios ? { scenarios: result.scenarios } : {}),
        ...(result.notApplicableReason ? { not_applicable_reason: result.notApplicableReason } : {}),
        ...(result.conditional_refs ? { conditional_refs: result.conditional_refs } : {}),
        ...(projection ? { projection } : {}),
      }, null, 2)}\n`)
      return 0
    }
    if (result.outputs.length === 0 && result.notApplicableReason) {
      process.stdout.write(`derived: not applicable (${result.notApplicableReason})\n`)
    } else {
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
    }
    if (projection) {
      process.stdout.write(
        `projected ${projection.projected_derived} derived row(s), ${projection.projected_scenarios} scenario row(s) -> ${projection.file}\n`,
      )
    }
    return 0
  },
} satisfies CliCommand
