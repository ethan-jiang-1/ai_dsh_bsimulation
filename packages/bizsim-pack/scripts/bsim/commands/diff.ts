import { requireDir, validateFlags, type CliCommand } from '../args.ts'
import { computeIterationDiff, formatIterationDiffText } from '../../../src/lib/iteration-diff.ts'

function parseIterFlag(value: unknown, name: string): number | undefined {
  if (value === undefined || value === false || value === null || value === '') return undefined
  if (typeof value !== 'string' && typeof value !== 'number') {
    throw new Error(`${name} must be a non-negative integer`)
  }
  const raw = String(value).trim()
  if (!/^\d+$/.test(raw)) throw new Error(`${name} must be a non-negative integer (got "${raw}")`)
  return Number(raw)
}

/** CLI command for read-only `bsim diff <runDir> [--from <n>] [--to <n>] [--json]`. */
export const diff = {
  usage: 'bsim diff <runDir> [--from <n>] [--to <n>] [--json]',
  positionalMax: 1,
  flags: {
    from: { type: 'string' },
    to: { type: 'string' },
    json: { type: 'boolean' },
  },
  run({ positional, flags }) {
    validateFlags(flags, diff.flags)
    const runDir = requireDir(positional[1])
    const from = parseIterFlag(flags.from, '--from')
    const to = parseIterFlag(flags.to, '--to')
    const report = computeIterationDiff(runDir, { from, to })
    if (flags.json === true) {
      process.stdout.write(`${JSON.stringify(report, null, 2)}\n`)
    } else {
      process.stdout.write(formatIterationDiffText(report))
    }
    return 0
  },
} satisfies CliCommand
