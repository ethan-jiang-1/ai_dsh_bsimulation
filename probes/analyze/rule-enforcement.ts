#!/usr/bin/env node
/**
 * Read-only rule ↔ enforcer report over `CHARTER.md`.
 *
 *   node probes/analyze/rule-enforcement.ts [--json]
 *
 * `show` surface: it writes nothing and exits 0 unless its arguments are
 * malformed. The reader is `checks/gates/charter-detectors.ts`, the same one the
 * `process` gate uses, so the column this prints and the column the gate
 * enforces cannot drift.
 *
 * The column that matters is `无`: an invariant whose enforcement is prose
 * alone. That is the state in which a rule can fail twice without anyone
 * noticing, so the two iron rules live next to it — escalate a `无` rule the next
 * time it fails, and delete a rule the structure has made unnecessary.
 */
import { runProbeCli } from './cli-io.ts'
import { repoRoot } from '../../checks/gates/lib.ts'
import { charterDetectorRows, type DetectorRow } from '../../checks/gates/charter-detectors.ts'

interface Args {
  json: boolean
  help: boolean
}

function parseArgs(argv: readonly string[]): Args {
  const args: Args = { json: false, help: false }
  for (const token of argv) {
    if (token === '--json') args.json = true
    else if (token === '--help' || token === '-h') args.help = true
    else throw new Error(`unknown argument: ${token}`)
  }
  return args
}

function rowOf(row: DetectorRow): Record<string, unknown> {
  return {
    number: row.number,
    title: row.title,
    line: row.line,
    enforced: row.enforced,
    declaresNone: row.declaresNone,
    noneReason: row.noneReason,
    refs: row.refs.map(ref => ({ raw: ref.raw, kind: ref.kind, resolved: ref.resolved })),
  }
}

function formatRows(rows: readonly DetectorRow[]): string {
  const lines: string[] = []
  const none = rows.filter(row => !row.enforced)
  lines.push(`charter invariants: ${rows.length}; enforced by a resolving detector: ${rows.length - none.length}; 无: ${none.length}`)
  for (const row of rows) {
    const refs = row.refs.map(ref => `${ref.raw}${ref.resolved ? '' : ' (unresolved)'}`).join(', ')
    lines.push(
      `- §${row.number} ${row.title}: `
      + (row.enforced ? `enforced by ${refs}` : `无（${row.noneReason ?? 'no reason recorded'}）`),
    )
  }
  if (none.length > 0) {
    lines.push('')
    lines.push('iron rules for a 无 invariant:')
    lines.push('- it fails again -> escalate in the same change: name the layer that can carry it and why the harder one was impossible')
    lines.push('- the structure now makes it unnecessary -> delete the rule from CHARTER.md / AGENTS.md / docs in the same change')
  }
  return lines.join('\n')
}

function main(argv: readonly string[]): number {
  const args = parseArgs(argv)
  if (args.help) {
    process.stdout.write('usage: rule-enforcement [--json]\n')
    return 0
  }
  const rows = charterDetectorRows(repoRoot())
  if (args.json) {
    process.stdout.write(`${JSON.stringify({ invariants: rows.map(rowOf) }, null, 2)}\n`)
    return 0
  }
  process.stdout.write(`${formatRows(rows)}\n`)
  return 0
}

runProbeCli('rule-enforcement', main, import.meta.url)
