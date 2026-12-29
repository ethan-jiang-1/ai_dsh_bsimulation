/**
 * CLI commands for `bsim method set <runDir> --method <id> [--reason <text>]`
 * and `bsim methods [--json] [--describe <id>]`.
 */
import { assertAgentPack } from '../../../src/lib/gates/agent-pack.ts'
import { setCaseSimulationMethod } from '../../../src/lib/method-set.ts'
import { getSimulationMethodGuide } from '../../../src/lib/methods/guides.generated.ts'
import { getNodeSimulationMethod } from '../../../src/lib/methods/registry.ts'
import { getSimulationMethodManifest } from '../../../src/shared/methods/manifests.generated.ts'
import { getSharedSimulationMethod, listSharedSimulationMethods } from '../../../src/shared/methods/registry.ts'
import { requireDir, requireText, validateFlags, type CliCommand } from '../args.ts'

const methodSet: CliCommand = {
  usage: 'bsim method set <runDir> --method <id> [--reason <text>] [--json]',
  positionalMax: 1,
  flags: {
    method: { type: 'string' },
    reason: { type: 'string' },
    json: { type: 'boolean' },
  },
  run({ positional, flags }) {
    validateFlags(flags, methodSet.flags)
    const runDir = requireDir(positional[1])
    const targetMethod = requireText(flags, 'method')
    const reason = typeof flags.reason === 'string' && flags.reason.trim() !== '' ? flags.reason.trim() : undefined
    assertAgentPack(runDir)
    const res = setCaseSimulationMethod(runDir, targetMethod, { reason })
    if (flags.json) {
      process.stdout.write(`${JSON.stringify({
        changed: res.changed,
        previous_method: res.previousMethod,
        method: res.method,
        method_version: res.methodVersion,
        phase: res.state.phase,
        revision: res.state.revision,
      }, null, 2)}\n`)
    } else {
      const verb = res.changed ? `${res.previousMethod} -> ${res.method}` : `${res.method} (unchanged)`
      process.stdout.write(`method set: ${verb} (v${res.methodVersion})\n`)
    }
    return 0
  },
}

/** CLI command group `bsim method <set>`. */
export const method: CliCommand = {
  usage: 'bsim method set <runDir> --method <id> [--reason <text>] [--json]',
  subcommands: {
    set: methodSet,
  },
}

/** CLI command `bsim methods [--json] [--describe <id>]` listing/describing registered simulation methods. */
export const methods: CliCommand = {
  usage: 'bsim methods [--json] [--describe <id>]',
  positionalMax: 0,
  flags: {
    json: { type: 'boolean' },
    describe: { type: 'string' },
  },
  run({ flags }) {
    validateFlags(flags, methods.flags)
    const describeId = typeof flags.describe === 'string' && flags.describe.trim() !== ''
      ? flags.describe.trim()
      : null
    if (describeId) {
      const shared = getSharedSimulationMethod(describeId)
      const node = getNodeSimulationMethod(describeId)
      const manifest = getSimulationMethodManifest(describeId)
      const guideMarkdown = getSimulationMethodGuide(describeId)
      const payload = {
        ...manifest,
        label: shared.label,
        description: shared.description,
        formula_ids: shared.formulaIds,
        metric_ids: shared.metricIds,
        guide_markdown: guideMarkdown,
        minimal_example: node.minimalExampleJson(),
      }
      if (flags.json) {
        process.stdout.write(`${JSON.stringify(payload, null, 2)}\n`)
      } else {
        process.stdout.write(
          `${payload.id} (v${payload.version}) — ${payload.title_zh} / ${payload.title_en}\n`
          + `boss_question: ${payload.boss_question_zh}\n`
          + `artifact: ${payload.artifact_file} (${payload.schema_tag})\n`
          + `formulas: ${payload.key_formulas.join(', ')}\n\n`
          + `${payload.guide_markdown}\n\n`
          + `minimal_example:\n${JSON.stringify(payload.minimal_example, null, 2)}\n`,
        )
      }
      return 0
    }
    const items = listSharedSimulationMethods().map((shared) => {
      const manifest = getSimulationMethodManifest(shared.id)
      return {
        ...manifest,
        label: shared.label,
        description: shared.description,
        formula_ids: shared.formulaIds,
      }
    })
    if (flags.json) {
      process.stdout.write(`${JSON.stringify({ methods: items }, null, 2)}\n`)
    } else {
      for (const item of items) {
        process.stdout.write(`${item.id} (v${item.version}) [${item.artifact_file}] — ${item.title_zh} | ${item.boss_question_zh}\n`)
      }
    }
    return 0
  },
}
