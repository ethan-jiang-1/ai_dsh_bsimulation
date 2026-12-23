#!/usr/bin/env node
/**
 * Scaffold one `_backlog` work item from the shape templates.
 *
 *   node tools/backlog/new.ts issue|bug|research --slug <slug> [flags]
 *
 *   issue:    [--title "..."] [--type Feature|Task|未定]
 *   bug:      [--title "..."] [--severity P0|P1|P2] [--source runtime|e2e|contract|audit|toolchain|gate]
 *   research: [--title "..."] [--question "..."] [--consumer <card-id>]...
 *
 * Issue/research stems are `YYYY-MM-DD-<slug>`; bug stems are
 * `BUG-<ID>-<slug>` with a monotonic ID allocated from active + archived bug
 * cards (`pad3` zero-pads to three digits and carries into four past 999).
 * Templates live in `tools/backlog/templates/`; this command is the
 * only scaffolder, so the initial status and section skeleton cannot drift.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { localDate, repoRoot } from '../../checks/gates/lib.ts'
import { readBacklogLedgerStrict } from './archive-ledger.ts'
import { BUG_SOURCES } from './card.ts'
import { errorMessageOf } from '../lib/errors.ts'

const KINDS = ['issue', 'bug', 'research']
const TYPES = ['Feature', 'Task', '未定']
const SEVERITIES = ['P0', 'P1', 'P2']
const TEMPLATES = path.join(path.dirname(fileURLToPath(import.meta.url)), 'templates')

function fail(message: string): void {
  process.stderr.write(`backlog:new: ${message}\n`)
  process.exitCode = 2
}

interface NewArgs {
  kind: string | undefined
  slug: string | null
  title: string | null
  type: string | null
  severity: string | null
  source: string | null
  question: string | null
  consumers: string[]
}

function parse(argv: string[]): NewArgs {
  const [kind, ...rest] = argv
  const flag = (name: string, fallback: string | null = null): string | null => {
    const index = rest.indexOf(name)
    if (index < 0) return fallback
    const value = rest[index + 1]
    if (!value || value.startsWith('--')) throw new Error(`missing value for ${name}`)
    return value
  }
  const values = (name: string): string[] => {
    const out: string[] = []
    for (let i = 0; i < rest.length; i += 1) {
      if (rest[i] !== name) continue
      const value = rest[i + 1]
      if (!value || value.startsWith('--')) throw new Error(`missing value for ${name}`)
      out.push(value)
    }
    return out
  }
  return {
    kind,
    slug: flag('--slug'),
    title: flag('--title'),
    type: flag('--type'),
    severity: flag('--severity'),
    source: flag('--source'),
    question: flag('--question'),
    consumers: values('--consumer'),
  }
}

function today(): string {
  return localDate()
}

function pad3(value: string | number): string {
  return String(value).padStart(3, '0')
}

/** Return next monotonic bug id: max(scan active + hot archive, README counter, ledger floor) + 1. */
export function nextBugId(root: string): number {
  let max = readBacklogLedgerStrict(root)?.watermark.nextBugIdFloor ?? 0
  for (const dir of [path.join(root, '_backlog/bugs'), path.join(root, '_backlog/_archive/bugs')]) {
    if (!fs.existsSync(dir)) continue
    for (const name of fs.readdirSync(dir)) {
      const match = /^BUG-(\d+)-.*\.md$/.exec(name)
      if (match) max = Math.max(max, Number(match[1] ?? 0))
    }
  }
  const readme = path.join(root, '_backlog/bugs/README.md')
  if (fs.existsSync(readme)) {
    const match = /Next BUG ID = (\d+)/.exec(fs.readFileSync(readme, 'utf8'))
    if (match) max = Math.max(max, Number(match[1] ?? 0) - 1)
  }
  return max + 1
}

function bumpBugReadme(root: string, next: number): void {
  const file = path.join(root, '_backlog/bugs/README.md')
  if (!fs.existsSync(file)) return
  const text = fs.readFileSync(file, 'utf8')
  const nextText = `Next BUG ID = ${pad3(next)}`
  const updated = /Next BUG ID = \d+/.test(text)
    ? text.replace(/Next BUG ID = \d+/, nextText)
    : `${text.trimEnd()}\n\n**下一个缺陷号**：${nextText}；ID 是身份，opened 是日期。\n`
  fs.writeFileSync(file, updated, 'utf8')
}

function cell(value: unknown): string {
  return String(value).replaceAll('|', '\\|').replace(/\s*\n\s*/g, ' ').trim()
}

function appendResearchIndex(root: string, stem: string, question: string, consumers: string): boolean {
  const file = path.join(root, '_backlog/research/README.md')
  if (!fs.existsSync(file)) return false
  const lines = fs.readFileSync(file, 'utf8').split('\n')
  const header = lines.findIndex(line => /^\|\s*名头\s*\|\s*问题\s*\|\s*消费者\s*\|\s*材料\s*\|/.test(line.trim()))
  if (header < 0) return false
  let insertAt = header + 1
  if (/^\|[\s:|-]+\|$/.test(lines[insertAt]?.trim() ?? '')) insertAt += 1
  lines.splice(insertAt, 0, `| [${stem}/](${stem}/README.md) | ${cell(question)} | ${cell(consumers)} | — |`)
  fs.writeFileSync(file, lines.join('\n'), 'utf8')
  return true
}

function main(): void {
  const args = parse(process.argv.slice(2))
  const kind = args.kind
  if (!kind || !KINDS.includes(kind)) throw new Error(`kind must be one of ${KINDS.join('|')}`)
  if (!KINDS.includes(kind)) throw new Error(`kind must be one of ${KINDS.join('|')}`)
  if (!args.slug) throw new Error('missing --slug')
  const slug = args.slug
  if (!/^[a-z0-9][a-z0-9-]*$/.test(slug)) throw new Error(`invalid slug: ${slug} (use kebab-case)`)
  const title = args.title ?? slug
  const root = repoRoot()
  let stem: string
  let bugId: string | null = null
  if (kind === 'bug') {
    bugId = String(nextBugId(root))
    stem = `BUG-${pad3(bugId)}-${slug}`
  } else {
    stem = /^\d{4}-\d{2}-\d{2}-/.test(slug) ? slug : `${today()}-${slug}`
  }

  if (kind === 'issue' || kind === 'bug') {
    const pool = kind === 'issue' ? 'issues' : 'bugs'
    const dir = path.join(root, '_backlog', pool)
    const file = path.join(dir, `${stem}.md`)
    if (fs.existsSync(file)) throw new Error(`card already exists: ${path.relative(root, file)}`)
    fs.mkdirSync(dir, { recursive: true })
    let template: string
    if (kind === 'issue') {
      const type = args.type ?? '未定'
      if (!TYPES.includes(type)) throw new Error(`--type must be one of ${TYPES.join('|')}`)
      template = fs.readFileSync(path.join(TEMPLATES, 'issue.md'), 'utf8')
        .replaceAll('{{date}}', today())
        .replaceAll('{{type}}', type)
        .replaceAll('{{title}}', title)
    } else {
      const severity = args.severity ?? 'P1'
      if (!SEVERITIES.includes(severity)) throw new Error(`--severity must be one of ${SEVERITIES.join('|')}`)
      const source = args.source ?? 'runtime'
      if (!(BUG_SOURCES as readonly string[]).includes(source)) {
        throw new Error(`--source must be one of ${BUG_SOURCES.join('|')}`)
      }
      template = fs.readFileSync(path.join(TEMPLATES, 'bug.md'), 'utf8')
        .replaceAll('{{date}}', today())
        .replaceAll('{{severity}}', severity)
        .replaceAll('{{source}}', source)
        .replaceAll('{{id}}', pad3(bugId ?? ''))
        .replaceAll('{{title}}', title)
    }
    fs.writeFileSync(file, template, 'utf8')
    if (kind === 'bug') bumpBugReadme(root, Number(bugId) + 1)
    process.stdout.write(`created ${path.relative(root, file)} (${kind === 'issue' ? '推敲中' : '调查中'})\n`)
    process.stdout.write(`next: fill the evidence sections, then pnpm backlog:move ${stem} --status ${kind === 'issue' ? '待落地' : '修就绪'}\n`)
    return
  }

  const question = args.question ?? title
  const consumers = args.consumers.length > 0 ? args.consumers.join('、') : '—'
  const dir = path.join(root, '_backlog/research', stem)
  const file = path.join(dir, 'README.md')
  if (fs.existsSync(dir)) throw new Error(`thread already exists: ${path.relative(root, dir)}`)
  fs.mkdirSync(dir, { recursive: true })
  const template = fs.readFileSync(path.join(TEMPLATES, 'research.md'), 'utf8')
    .replaceAll('{{date}}', today())
    .replaceAll('{{title}}', title)
    .replaceAll('{{question}}', question)
    .replaceAll('{{consumers}}', consumers)
  fs.writeFileSync(file, template, 'utf8')
  const indexed = appendResearchIndex(root, stem, question, consumers)
  process.stdout.write(`created ${path.relative(root, file)} (调研中)\n`)
  if (!indexed) process.stdout.write(`warning: add the ${stem} row to _backlog/research/README.md\n`)
  process.stdout.write(`next: write materials, then pnpm backlog:move ${stem} --status 已定性\n`)
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  try {
    main()
  } catch (error) {
    fail(errorMessageOf(error))
  }
}
