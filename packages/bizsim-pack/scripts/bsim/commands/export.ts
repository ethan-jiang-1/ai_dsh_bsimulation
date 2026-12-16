import path from 'node:path'
import { optionalText, requireDir, validateFlags, type CliCommand } from '../args.ts'
import { exportCase, importCase } from '../../../src/lib/case-export.ts'
import { assertWorkspace } from '../workspace.ts'

/** CLI command for `bsim export <runDir> [--out <file>] [--no-history] [--force] [--json]`. */
export const exportCaseCommand = {
  usage: 'bsim export <runDir> [--out <file>] [--no-history] [--force] [--json]',
  positionalMax: 1,
  flags: {
    out: { type: 'string', role: 'outFile' },
    'no-history': { type: 'boolean' },
    force: { type: 'boolean' },
    json: { type: 'boolean' },
  },
  run({ positional, flags }) {
    validateFlags(flags, exportCaseCommand.flags)
    const runDir = requireDir(positional[1])
    const out = optionalText(flags, 'out', null)
    const result = exportCase(runDir, {
      out,
      noHistory: flags['no-history'] === true,
      force: flags.force === true,
    })
    if (flags.json === true) {
      const payload = {
        out: result.out,
        files: result.manifest.files.length,
        case: result.manifest.case,
        pack: result.manifest.pack,
      }
      process.stdout.write(`${JSON.stringify(payload, null, 2)}\n`)
    } else {
      process.stdout.write(`exported ${result.manifest.files.length} file(s) to ${result.out}\n`)
    }
    return 0
  },
} satisfies CliCommand

/** CLI command for `bsim import <archive.tar> <newRunDir> [--json]`. */
export const importCaseCommand = {
  usage: 'bsim import <archive.tar> <newRunDir> [--json]',
  positionalMax: 2,
  flags: {
    json: { type: 'boolean' },
  },
  run({ positional, flags }) {
    validateFlags(flags, importCaseCommand.flags)
    if (!positional[1] || !positional[2]) throw new Error('usage: bsim import <archive.tar> <newRunDir>')
    const target = path.resolve(positional[2])
    const parent = path.dirname(target)
    if (path.basename(parent) !== 'runs') {
      throw new Error(`import target ${target} must sit inside a workspace runs/ run set (<workspace>/runs/case-<slug>)`)
    }
    assertWorkspace(path.dirname(parent))
    const result = importCase(path.resolve(positional[1]), target)
    if (flags.json === true) {
      const payload = { target: result.target, case: result.manifest.case, pack: result.manifest.pack }
      process.stdout.write(`${JSON.stringify(payload, null, 2)}\n`)
    } else {
      process.stdout.write(`imported ${result.manifest.case.run_id} to ${result.target}\n`)
    }
    return 0
  },
} satisfies CliCommand
