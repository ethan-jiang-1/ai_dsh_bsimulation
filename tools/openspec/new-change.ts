#!/usr/bin/env node
/**
 * Scaffold an OpenSpec change with this repo's required shape.
 *
 *   node tools/openspec/new-change.ts <change-id> --issue <card-id> \
 *     [--domain <d>]... [--count 1] [--no-spec] [--conforms-to <cap>::<req>]...
 *
 * `openspec new change` creates the directory and `.openspec.yaml` from the
 * project schema (`openspec/schemas/bizsim/`), then stops; artifacts are written
 * by the agent. This wrapper creates through the CLI, renders the schema's own
 * templates, and resolves `source_issue` so the shape has one owner.
 */
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { flagValues } from '../lib/cli-flags.ts'
import { localDate, repoRoot, resolveChange } from '../../checks/gates/lib.ts'
import { findPrunedChangeCollision, readOpenspecLedgerStrict } from './archive-ledger.ts'
import { conformsToErrors } from '../../checks/gates/openspec.ts'
import { expectedRejectedDomains } from '../../checks/gates/rejected.ts'
import { formatRejectedReport, queryRejected } from '../../probes/analyze/rejected.ts'
import { readCard } from '../backlog/card.ts'
import { linkCard } from '../backlog/move.ts'

const root = repoRoot()
const [changeId, ...rest] = process.argv.slice(2)
const flag = (name: string, fallback: string | null): string | null => {
  const index = rest.indexOf(name)
  return index >= 0 ? rest[index + 1] ?? fallback : fallback
}
const values = (name: string): string[] => {
  try {
    return flagValues(rest, name)
  } catch {
    // Keep this command's own contract: a repeatable flag with no value is a
    // usage error with exit 2, not an unhandled exception.
    console.error(`missing value for ${name}`)
    process.exit(2)
  }
}
const has = (name: string): boolean => rest.includes(name)

if (!changeId || changeId.startsWith('-')) {
  console.error('usage: node tools/openspec/new-change.ts <change-id> --issue <card-id> [--domain <d>]... [--carried <card-id>]... [--count N] [--this-change n/N] [--no-spec] [--conforms-to <cap>::<req>]...')
  process.exit(2)
}
if (!/^[a-z0-9][a-z0-9-]*$/.test(changeId)) {
  console.error(`invalid change id: ${changeId} (use kebab-case)`)
  process.exit(2)
}
const issue = flag('--issue', null)
const carried = values('--carried')
const conformsTo = values('--conforms-to')
const explicitDomains = values('--domain')
const skipSpecs = has('--no-spec') || conformsTo.length > 0
const validDomains = expectedRejectedDomains(root)
for (const domain of explicitDomains) {
  if (!validDomains.includes(domain)) {
    console.error(`unknown --domain: ${domain} (expected one of ${validDomains.join(', ')})`)
    process.exit(2)
  }
}
if (!issue && !has('--no-issue')) {
  console.error('missing --issue <card-id>; pass --no-issue only when no card exists')
  process.exit(2)
}
if (!issue && carried.length > 0) {
  console.error('--carried needs a primary --issue')
  process.exit(2)
}

const formatYamlScalar = (value: string): string => (/[:#[\]{},&*!?|>'"%@`]/.test(value) ? JSON.stringify(value) : value)
const conformsYaml = conformsTo.length === 0
  ? ''
  : conformsTo.length === 1
    ? `x-conforms-to: ${formatYamlScalar(conformsTo[0] ?? '')}\n`
    : `x-conforms-to:\n${conformsTo.map(item => `  - ${formatYamlScalar(item)}`).join('\n')}\n`
if (conformsTo.length > 0) {
  const errors = conformsToErrors(root, `skip_specs: true\n${conformsYaml}`)
  if (errors.length > 0) {
    console.error(`invalid --conforms-to: ${errors.join('; ')}`)
    process.exit(2)
  }
}

const card = issue ? readCard(root, issue) : null
if (issue && !card) {
  console.error(`card not found: ${issue}`)
  process.exit(2)
}
if (card) {
  const status = card.header.status ?? ''
  if (card.pool === 'bugs') {
    if (!['修就绪', '已落修', '需要人'].includes(status)) {
      console.error(`bug ${issue} is not ready (status ${status || 'missing'})`)
      process.exit(2)
    }
  } else {
    if (!['待落地', '需要人'].includes(status)) {
      console.error(`issue ${issue} is not 待落地 (status ${status || 'missing'})`)
      process.exit(2)
    }
    if (!card.map) {
      console.error(`issue ${issue} has no Change map`)
      process.exit(2)
    }
    if (['pending', '0'].includes(card.map.count ?? '')) {
      console.error(`issue ${issue} has no owned change (change_count: ${card.map.count}); decide the map first`)
      process.exit(2)
    }
    const owns = card.map.changes.some(id => id === changeId || resolveChange(root, id)?.id === changeId)
    if (!owns) {
      console.error(`issue ${issue} does not name ${changeId} in its Change map`)
      process.exit(2)
    }
  }
}

for (const id of carried) {
  const carriedCard = readCard(root, id)
  if (!carriedCard) {
    console.error(`carried card not found: ${id}`)
    process.exit(2)
  }
  if (carriedCard.pool === 'bugs') {
    // One fix change may carry several bugs with the same root cause/domain.
    if (!['修就绪', '已落修'].includes(carriedCard.header.status ?? '')) {
      console.error(`carried bug ${id} is not 修就绪/已落修 (status ${carriedCard.header.status ?? 'missing'})`)
      process.exit(2)
    }
    const fix = (carriedCard.fm?.fix ?? '').replaceAll('`', '').trim()
    if (fix && !['none', changeId].includes(fix)) {
      console.error(`carried bug ${id} already names ${fix}, not ${changeId}`)
      process.exit(2)
    }
    continue
  }
  if (!['待落地', '需要人'].includes(carriedCard.header.status ?? '')) {
    console.error(`carried card ${id} is not 待落地 (status ${carriedCard.header.status ?? 'missing'})`)
    process.exit(2)
  }
  if (!carriedCard.map || carriedCard.map.count !== '0' || carriedCard.map.changes.length > 0) {
    console.error(`carried card ${id} must use change_count: 0 with changes: none`)
    process.exit(2)
  }
  if ((carriedCard.map.carriedBy ?? '').replaceAll('`', '').trim() !== changeId) {
    console.error(`carried card ${id} must set carried_by: ${changeId}`)
    process.exit(2)
  }
}

const dir = path.join(root, 'openspec/changes', changeId)
if (fs.existsSync(dir)) {
  console.error(`change already exists: ${path.relative(root, dir)}`)
  process.exit(2)
}
let sealedLedger
try {
  sealedLedger = readOpenspecLedgerStrict(root)
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error))
  process.exit(2)
}
const sealedCollision = findPrunedChangeCollision(sealedLedger, changeId, localDate())
if (sealedCollision) {
  console.error(`change id "${changeId}" collides with sealed archive entry ${sealedCollision}`)
  process.exit(2)
}

const changesDir = path.join(root, 'openspec/changes')
const otherActive = fs.existsSync(changesDir)
  ? fs.readdirSync(changesDir, { withFileTypes: true })
    .filter(entry => entry.isDirectory() && entry.name !== 'archive' && entry.name !== changeId && !entry.name.startsWith('.'))
    .map(entry => entry.name)
    .sort()
  : []
if (otherActive.length > 0) {
  console.error(`openspec:new: warning: ${otherActive.length} other active change(s) already exist (${otherActive.join(', ')}); OpenSpec changes are sequential by default — finish and archive one before opening the next (openspec/AGENTS.md)`)
}

const cli = path.join(root, 'node_modules/.bin/openspec')
const schema = path.join(root, 'openspec/schemas/bizsim')
const template = (name: string): string => fs.readFileSync(path.join(schema, 'templates', name), 'utf8')
const replacement = issue ? `\`${issue}\`` : 'none'
let count: string | null = flag('--count', null)
if (!count && card?.map && /^(\d+|N)$/.test(card.map.count ?? '')) count = card.map.count ?? null
if (!count) count = issue ? '1' : '0'
const thisChange = flag('--this-change', null)
if (Number(count) > 1 && !thisChange) {
  console.error(`--this-change n/${count} is required for a ${count}-change card`)
  process.exit(2)
}
const carriedValue = carried.length > 0 ? carried.map(id => `\`${id}\``).join(', ') : 'none'

execFileSync(cli, ['new', 'change', changeId, '--schema', 'bizsim'], { cwd: root, stdio: ['ignore', 'ignore', 'pipe'] })

const proposal = template('proposal.md')
  .replaceAll('<change-name>', changeId)
  .replaceAll('- source_issue:', `- source_issue: ${replacement}`)
  .replaceAll('change_count: 1', `change_count: ${count}`)
  .replaceAll('- this_change: none', `- this_change: ${thisChange ?? 'none'}`)
  .replaceAll('- carried_issues: none', `- carried_issues: ${carriedValue}`)

fs.mkdirSync(path.join(dir, 'specs'), { recursive: true })
fs.writeFileSync(path.join(dir, 'proposal.md'), proposal, 'utf8')
fs.writeFileSync(path.join(dir, 'design.md'), template('design.md'), 'utf8')
fs.writeFileSync(path.join(dir, 'tasks.md'), template('tasks.md'), 'utf8')
if (skipSpecs) fs.appendFileSync(path.join(dir, '.openspec.yaml'), 'skip_specs: true\n')
if (conformsYaml) fs.appendFileSync(path.join(dir, '.openspec.yaml'), conformsYaml)
// v4 shape: observable claim (v2), ladder fields (v3), and rejected-route reconciliation (v4).
fs.appendFileSync(path.join(dir, '.openspec.yaml'), 'x-schema-rev: 4\n')

if (issue) {
  linkCard(root, { id: issue, change: changeId })
  for (const id of carried) linkCard(root, { id, change: changeId })
}

const inferredDomains = new Set(explicitDomains)
for (const target of conformsTo) {
  const cap = target.split('::')[0] ?? ''
  if (cap.includes('/')) {
    const dom = cap.split('/')[0] ?? ''
    if (validDomains.includes(dom)) inferredDomains.add(dom)
  }
}
if (inferredDomains.size === 0) {
  for (const token of changeId.split('-')) {
    if (validDomains.includes(token)) inferredDomains.add(token)
  }
}

console.log(`created ${path.relative(root, dir)}`)
console.log(conformsTo.length > 0
  ? `next: run \`openspec instructions proposal --change ${changeId} --json\`, fill proposal/design/tasks (x-conforms-to recorded; no spec delta); record regression test evidence and archive with --skip-specs`
  : skipSpecs
    ? `next: run \`openspec instructions proposal --change ${changeId} --json\`, fill proposal/design/tasks; archive with --skip-specs`
    : `next: read \`openspec/CAPABILITIES.md\` (or \`openspec list --specs --json\` + \`openspec show <cap> --type spec --json --no-scenarios\`), then \`openspec instructions specs --change ${changeId} --json\`; add specs/<capability>/spec.md and run \`pnpm verify:fast\``)

if (inferredDomains.size > 0 && fs.existsSync(path.join(root, 'openspec/rejected'))) {
  for (const domain of inferredDomains) {
    const report = queryRejected(root, { domain })
    if (report.ok && (report.entries.length > 0 || report.triggers.length > 0)) {
      process.stdout.write(`\n${formatRejectedReport(report, { compact: true })}`)
    }
  }
} else {
  console.log('tip: run `pnpm openspec:rejected --domain <domain>` before filling design.md (`Checked rejected:` / `Promote to openspec/rejected/:`)')
}
