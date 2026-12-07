import { requireDir, validateFlags, type CliCommand } from '../args.ts'
import { assertAgentPack } from '../../../src/lib/gates/agent-pack.ts'
import { basisUnits, computeMetric, numericBasisValues } from '../../../src/lib/calc.ts'
import { describeArtifactProblem, readJsonObject } from '../../../src/lib/read.ts'
import { writeAtomic } from '../../../src/lib/write.ts'
import { asText, isRecord } from '../../../src/lib/value.ts'

/** CLI command for `bsim calc <runDir>`. */
export const calc = {
  usage: 'bsim calc <runDir>',
  positionalMax: 1,
  flags: {},
  run({ positional, flags }) {
    validateFlags(flags, calc.flags)
    const runDir = requireDir(positional[1])
    assertAgentPack(runDir)
    const modelRes = readJsonObject(runDir, 'scenarios/model.json')
    if (!modelRes.ok) {
      throw new Error(modelRes.status === 'absent'
        ? 'scenarios/model.json is missing; this run has not reached the scenario phase'
        : describeArtifactProblem('scenarios/model.json', modelRes))
    }
    const basisRes = readJsonObject(runDir, 'basis/basis.json')
    if (!basisRes.ok) {
      throw new Error(basisRes.status === 'absent'
        ? 'basis/basis.json is missing; this run has not reached the basis phase'
        : describeArtifactProblem('basis/basis.json', basisRes))
    }
    const model = modelRes.value
    const basis = basisRes.value
    if (!Array.isArray(model.derived)) throw new Error('scenarios/model.json needs a derived array')
    const naReason = typeof model.derived_not_applicable_reason === 'string'
      ? model.derived_not_applicable_reason.trim()
      : ''
    if (model.derived.length === 0 && naReason) {
      process.stdout.write(`derived: not applicable (${naReason})\n`)
      return 0
    }
    const values = numericBasisValues(basis.items)
    const units = basisUnits(basis.items)
    for (const entry of model.derived) {
      if (!isRecord(entry)) throw new Error('scenarios/model.json derived entry must be an object')
      const metricId = asText(entry.metric_id, 'undefined')
      const rawInputs = isRecord(entry.inputs) ? entry.inputs : {}
      const args: Record<string, number> = {}
      const inputUnits: Record<string, string> = {}
      for (const [param, rawBasisId] of Object.entries(rawInputs)) {
        const basisId = asText(rawBasisId, 'undefined')
        const value = typeof rawBasisId === 'string' ? values.get(rawBasisId) : undefined
        if (value === undefined) throw new Error(`${metricId} input ${basisId} is missing or non-numeric`)
        args[param] = value
        const unit = units.get(rawBasisId as string)
        if (unit !== undefined) inputUnits[param] = unit
      }
      const formulaRef = typeof entry.formula_ref === 'string' ? entry.formula_ref : asText(entry.formula_ref, 'undefined')
      const result = computeMetric(formulaRef, args, { inputUnits })
      entry.output = result.value
      entry.unit = result.unit
      process.stdout.write(`${metricId} ${formulaRef} = ${result.value} ${result.unit}\n`)
    }
    writeAtomic(runDir, 'scenarios/model.json', `${JSON.stringify(model, null, 2)}\n`)
    return 0
  },
} satisfies CliCommand
