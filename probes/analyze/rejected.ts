#!/usr/bin/env node
/**
 * Read-only query over `openspec/rejected/` and linked active `openspec/triggers.md`
 * entries, so humans and agents can read domain guardrails before designing or fixing.
 *
 *   node probes/analyze/rejected.ts [--domain <d>] [--seam <s>] [--cap <domain/cap>] [--json]
 *
 * This is a show-face reporter, not a gate: `checks/gates/rejected.ts` owns
 * parsing and validation.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { exitOnEpipe } from './cli-io.ts'
import { exists, repoRoot, splitLedgerRow } from '../../checks/gates/lib.ts'
import {
  ALLOWED_SEAMS,
  REJECTED_DOMAINS,
  expectedRejectedDomains,
  loadRejectedCorpus,
  seamTokens,
} from '../../checks/gates/rejected.ts'

const SEPARATOR_CELL = /^:?-{3,}:?$/
const TRIGGER_ID_RE = /\bT-\d{3,}\b/g

/** One active `openspec/triggers.md` row. */
export interface RejectedTrigger {
  id: string
  deferred: string
  trigger: string
  reopen: string
  status: string
}

/** One rejected route as the reporter prints it. */
export interface RejectedQueryEntry {
  id: string
  domain: string
  title: string
  seam: string
  seams: string[]
  rejected: string
  why: string
  instead: string
  reopenWhen: string
  origin: string
}

export interface RejectedQueryOk {
  ok: true
  filters: { domain: string | null; seam: string | null; cap: string | null }
  domains: string[]
  entries: RejectedQueryEntry[]
  triggers: RejectedTrigger[]
}

export interface RejectedQueryError {
  ok: false
  error: string
  domains: string[]
  entries: []
  triggers: []
}

export type RejectedQuery = RejectedQueryOk | RejectedQueryError

/** Parse active rows from `openspec/triggers.md`. Pure over file contents. */
export function readActiveTriggers(root: string = repoRoot()): RejectedTrigger[] {
  const file = path.join(root, 'openspec/triggers.md')
  if (!exists(file)) return []
  const triggers: RejectedTrigger[] = []
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!line.trim().startsWith('|')) continue
    const cells = splitLedgerRow(line)
    if (cells.length < 5 || cells[0] === 'id' || SEPARATOR_CELL.test(cells[0] ?? '')) continue
    if (!/^active\b/i.test(cells[4] ?? '')) continue
    triggers.push({
      id: cells[0] ?? '',
      deferred: cells[1] ?? '',
      trigger: cells[2] ?? '',
      reopen: cells[3] ?? '',
      status: cells[4] ?? '',
    })
  }
  return triggers
}

/**
 * Query active rejected routes and their linked active triggers.
 * Shares `checks/gates/rejected.ts#loadRejectedCorpus` as the sole parser.
 */
export function queryRejected(
  root: string = repoRoot(),
  { domain = null, seam = null, cap = null }: { domain?: string | null; seam?: string | null; cap?: string | null } = {},
): RejectedQuery {
  const domains = expectedRejectedDomains(root)
  const rawDomain = domain ? domain.trim() : null
  const rawSeam = seam ? seam.trim() : null
  const rawCap = cap ? cap.trim() : null

  let effectiveDomain = rawDomain
  if (rawCap) {
    const capDomain = rawCap.includes('/') ? (rawCap.split('/')[0] ?? '').trim() : rawCap
    if (!domains.includes(capDomain)) {
      return {
        ok: false,
        error: `unknown domain "${capDomain}" from capability "${rawCap}" (expected one of ${domains.join(', ')})`,
        domains,
        entries: [],
        triggers: [],
      }
    }
    if (effectiveDomain && effectiveDomain !== capDomain) {
      return {
        ok: false,
        error: `domain "${effectiveDomain}" conflicts with capability "${rawCap}"`,
        domains,
        entries: [],
        triggers: [],
      }
    }
    effectiveDomain = capDomain
  }

  if (effectiveDomain && !domains.includes(effectiveDomain)) {
    return {
      ok: false,
      error: `unknown domain: ${effectiveDomain} (expected one of ${domains.join(', ')})`,
      domains,
      entries: [],
      triggers: [],
    }
  }
  if (rawSeam && !(ALLOWED_SEAMS as readonly string[]).includes(rawSeam)) {
    return {
      ok: false,
      error: `unknown seam: ${rawSeam} (expected one of ${ALLOWED_SEAMS.join(', ')})`,
      domains,
      entries: [],
      triggers: [],
    }
  }

  const corpus = loadRejectedCorpus(root)
  if (corpus.errors.length > 0) {
    return {
      ok: false,
      error: corpus.errors.join('; '),
      domains,
      entries: [],
      triggers: [],
    }
  }
  const matched = corpus.active.filter((entry) => {
    if (effectiveDomain && entry.domain !== effectiveDomain) return false
    if (rawSeam && !seamTokens(entry.seam).includes(rawSeam)) return false
    return true
  })

  const entries = matched.map(entry => ({
    id: entry.id,
    domain: entry.domain,
    title: entry.title,
    seam: entry.seam,
    seams: seamTokens(entry.seam),
    rejected: entry.rejected,
    why: entry.why,
    instead: entry.instead,
    reopenWhen: entry.reopenWhen,
    origin: entry.origin,
  }))

  const activeTriggers = readActiveTriggers(root)
  let triggers: RejectedTrigger[]
  if (!effectiveDomain && !rawSeam) {
    triggers = activeTriggers
  } else {
    const cited = new Set<string>()
    for (const entry of matched) {
      for (const hit of entry.raw.matchAll(TRIGGER_ID_RE)) cited.add(hit[0])
    }
    triggers = activeTriggers.filter(item => cited.has(item.id))
  }

  return {
    ok: true,
    filters: { domain: effectiveDomain, seam: rawSeam, cap: rawCap },
    domains,
    entries,
    triggers,
  }
}

/** Format a query result for terminal reading (`compact: true` for `openspec:new` briefing). */
export function formatRejectedReport(
  result: RejectedQuery,
  { compact = false }: { compact?: boolean } = {},
): string {
  if (!result.ok) return `openspec:rejected: ${result.error}\n`
  const parts: string[] = []
  if (result.filters.domain) parts.push(`domain=${result.filters.domain}`)
  if (result.filters.seam) parts.push(`seam=${result.filters.seam}`)
  if (result.filters.cap) parts.push(`cap=${result.filters.cap}`)
  const scope = parts.length > 0 ? ` (${parts.join(', ')})` : ''

  const lines = [`Rejected guardrails${scope}: ${result.entries.length} active`]
  if (result.entries.length === 0) {
    lines.push('  (none)')
  } else if (compact) {
    for (const entry of result.entries) {
      lines.push(`  ${entry.id} [${entry.domain} | ${entry.seam}] ${entry.title} — instead: ${entry.instead}`)
    }
  } else {
    for (const entry of result.entries) {
      lines.push(`- ${entry.id} [${entry.domain} | ${entry.seam}] ${entry.title}`)
      lines.push(`    rejected: ${entry.rejected}`)
      lines.push(`    why:      ${entry.why}`)
      lines.push(`    instead:  ${entry.instead}`)
      lines.push(`    reopen:   ${entry.reopenWhen}`)
    }
  }

  if (result.triggers.length > 0) {
    lines.push('')
    lines.push('Linked active triggers (openspec/triggers.md)')
    for (const trigger of result.triggers) {
      lines.push(`  ${trigger.id}  ${trigger.deferred}`)
      if (!compact) lines.push(`      when: ${trigger.trigger}`)
    }
  }
  return `${lines.join('\n')}\n`
}

const USAGE = [
  'usage: node probes/analyze/rejected.ts [--domain <d>] [--seam <s>] [--cap <domain/cap>] [--json] [--help]',
  '',
  'Query active openspec/rejected/<domain>.md guardrails and linked active openspec/triggers.md rows.',
  `  --domain <d>        filter by domain (${REJECTED_DOMAINS.join('|')})`,
  `  --seam <s>          filter by seam (${ALLOWED_SEAMS.join('|')})`,
  '  --cap <domain/cap>  resolve domain from a capability path (e.g. cockpit/ui)',
  '  --json              emit structured JSON',
  '  --help, -h          show this help',
].join('\n')

interface RejectedCliOptions {
  domain: string | null
  seam: string | null
  cap: string | null
  json: boolean
  help: boolean
  error?: string
}

function parseArgs(argv: string[]): RejectedCliOptions {
  const opts: RejectedCliOptions = { domain: null, seam: null, cap: null, json: false, help: false }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i] ?? ''
    if (arg === '--') continue
    if (arg === '--help' || arg === '-h') {
      opts.help = true
    } else if (arg === '--json') {
      opts.json = true
    } else if (arg === '--domain' || arg === '--seam' || arg === '--cap') {
      const value = argv[i + 1]
      if (!value || value.startsWith('-')) {
        return { ...opts, error: `missing value for ${arg}` }
      }
      const key = arg.slice(2) as 'domain' | 'seam' | 'cap'
      opts[key] = value
      i += 1
    } else {
      return { ...opts, error: `unknown option: ${arg}` }
    }
  }
  return opts
}

function main(): void {
  const parsed = parseArgs(process.argv.slice(2))
  if (parsed.error) {
    process.stderr.write(`openspec:rejected: ${parsed.error}\n${USAGE}\n`)
    process.exitCode = 2
    return
  }
  if (parsed.help) {
    process.stdout.write(`${USAGE}\n`)
    return
  }
  const result = queryRejected(repoRoot(), parsed)
  if (!result.ok) {
    process.stderr.write(`openspec:rejected: ${result.error}\n`)
    process.exitCode = 2
    return
  }
  if (parsed.json) {
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`)
    return
  }
  process.stdout.write(formatRejectedReport(result))
}

process.stdout.on('error', exitOnEpipe)

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) main()
