import { requireDir, validateFlags, type CliCommand } from '../args.ts'
import { assertAgentPack } from '../../../src/lib/gates/agent-pack.ts'
import { getNodeSimulationMethod } from '../../../src/lib/methods/registry.ts'
import { readState, simulationMethodOf } from '../../../src/lib/state.ts'

/** CLI command for `bsim calc <runDir>`. */
export const calc = {
  usage: 'bsim calc <runDir>',
  positionalMax: 1,
  flags: {},
  run({ positional, flags }) {
    validateFlags(flags, calc.flags)
    const runDir = requireDir(positional[1])
    assertAgentPack(runDir)
    const { method } = simulationMethodOf(readState(runDir))
    const result = getNodeSimulationMethod(method).runCalc(runDir, { write: true })
    if (result.outputs.length === 0 && result.notApplicableReason) {
      process.stdout.write(`derived: not applicable (${result.notApplicableReason})\n`)
      return 0
    }
    for (const row of result.outputs) {
      process.stdout.write(`${row.metric_id} ${row.formula_ref} = ${row.value} ${row.unit}\n`)
    }
    return 0
  },
} satisfies CliCommand
