import { emitCliJsonFailure, requireDir, validateFlags, type CliCommand } from '../args.ts'
import { previewPanelBrief, tallyPanel, writePanelBrief, writePanelTally } from '../../../src/lib/panel-render.ts'
import { BIZSIM_ERROR_CODES } from '../../../src/shared/contracts.ts'

const panelBriefCmd = {
  usage: 'bsim panel brief <runDir> [--write] [--json]',
  positionalMax: 1,
  flags: {
    write: { type: 'boolean' },
    json: { type: 'boolean' },
  },
  run({ positional, flags }) {
    validateFlags(flags, panelBriefCmd.flags)
    const runDir = requireDir(positional[1])
    const asJson = flags.json === true
    const result = flags.write ? writePanelBrief(runDir) : previewPanelBrief(runDir)
    if (!result.ok) return emitCliJsonFailure(BIZSIM_ERROR_CODES.PROJECTION_INVALID, result.errors, asJson)
    if (asJson) {
      process.stdout.write(`${JSON.stringify(result, null, 2)}\n`)
    } else if (flags.write) {
      process.stdout.write(`${result.wrote ? 'wrote' : 'unchanged'} ${result.file}\n`)
    } else {
      process.stdout.write(result.content)
    }
    return 0
  },
} satisfies CliCommand

const panelTallyCmd = {
  usage: 'bsim panel tally <runDir> [--write] [--json]',
  positionalMax: 1,
  flags: {
    write: { type: 'boolean' },
    json: { type: 'boolean' },
  },
  run({ positional, flags }) {
    validateFlags(flags, panelTallyCmd.flags)
    const runDir = requireDir(positional[1])
    const asJson = flags.json === true
    const result = flags.write ? writePanelTally(runDir) : tallyPanel(runDir)
    if (!result.ok) return emitCliJsonFailure(BIZSIM_ERROR_CODES.PROJECTION_INVALID, result.errors, asJson)
    if (asJson) {
      process.stdout.write(`${JSON.stringify(result, null, 2)}\n`)
    } else {
      process.stdout.write(
        `${result.wrote ? 'wrote' : 'tally'} ${result.file}: ${result.seats} seat(s), unanimous=${result.unanimous}\n`
        + `Consensus: ${result.sections.consensus}\n`,
      )
    }
    return 0
  },
} satisfies CliCommand

/** CLI command for `bsim panel <brief|tally> <runDir> [--write] [--json]`. */
export const panel = {
  usage: 'bsim panel <brief|tally> <runDir> [--write] [--json]',
  positionalMax: 2,
  subcommands: {
    brief: panelBriefCmd,
    tally: panelTallyCmd,
  },
} satisfies CliCommand
