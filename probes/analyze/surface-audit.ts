#!/usr/bin/env node
/**
 * Read-only model surface and KV-Cache hygiene analyzer (`show` surface).
 *
 * Audits `snapshots/surface/assembled.json`, live root `AGENTS.md`, shipped
 * BizSim presets/skills/scaffold prompts, >4KB hotspots, KV-Cache prefix
 * invalidation risks, and pinned DSH `spill-policy` / `tool-result-pruner` configs.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { errorMessageOf } from '../../tools/lib/errors.ts'
import { formatScalar } from '../../checks/gates/lib.ts'
import {
  DEFAULT_SURFACE_THRESHOLD_BYTES,
  SURFACE_HOTSPOT_CEILINGS,
  inspectSurfaceBudgetAndPrefix,
  type BudgetViolation,
  type KvCacheRisk,
  type SurfaceFile,
  type SurfaceHotspot,
} from '../../checks/gates/surface-source.ts'

export { SURFACE_HOTSPOT_CEILINGS, type BudgetViolation, type KvCacheRisk, type SurfaceFile, type SurfaceHotspot }

export interface SurfaceAuditReport {
  schema: 1
  root: string
  thresholdBytes: number
  assembledSnapshot: {
    present: boolean
    bytes: number
    hostVersion: string | null
    packVersion: string | null
    presets: Array<{ id: string; patchBytes: number; skillCount: number }>
  }
  rootAgents: { bytes: number; lines: number; nonEmptyLines: number } | null
  fileCount: number
  totalLiveSurfaceBytes: number
  hotspots: SurfaceHotspot[]
  budgetViolations: BudgetViolation[]
  kvCacheRisks: KvCacheRisk[]
  dshPrimitives: DshPrimitives
  summary: {
    status: 'clean' | 'warn'
    hotspotCount: number
    budgetViolationCount: number
    kvCacheRiskCount: number
  }
}

export interface DshPrimitives {
  available: boolean
  spillPolicy: { id: string; maxInlineTokens: unknown } | null
  toolResultPruner: { id: string; thresholdChars: unknown; headChars: unknown; tailChars: unknown } | null
}

const HERE = path.dirname(fileURLToPath(import.meta.url))
export const REPO_ROOT = path.resolve(HERE, '../..')

const DEFAULT_THRESHOLD_BYTES = DEFAULT_SURFACE_THRESHOLD_BYTES

const USAGE = `Usage: pnpm probe:surface-audit -- [options]

Options:
  --root <dir>             Repository root to inspect (default: workspace root)
  --threshold-bytes <n>    Hotspot threshold in bytes (default: 4096)
  --json                   Emit structured JSON instead of text summary
  --help                   Show this help
`

async function readDshCompactionPrimitives(rootDir: string): Promise<DshPrimitives> {
  const basePatch = path.join(rootDir, 'vendor/dsh/packages/bundle/base/cordis.patch.yml')
  const includeMod = path.join(rootDir, 'vendor/dsh/vendor/include/lib/index.js')
  if (!fs.existsSync(basePatch) || !fs.existsSync(includeMod)) {
    return { available: false, spillPolicy: null, toolResultPruner: null }
  }
  try {
    const includeModule = await import(pathToFileURL(includeMod).href) as { parseEntryYaml: (content: string) => unknown }
    const parsed = includeModule.parseEntryYaml(fs.readFileSync(basePatch, 'utf8'))
    const rows: Array<{ id?: string; config?: Record<string, unknown>; insert?: unknown }> = []
    const collect = (list: unknown): void => {
      for (const item of Array.isArray(list) ? list : []) {
        if (!item || typeof item !== 'object') continue
        const row = item as { id?: string; config?: Record<string, unknown>; insert?: unknown }
        if (row.id) rows.push(row)
        if (Array.isArray(row.insert)) collect(row.insert)
        if (Array.isArray(row.config)) collect(row.config)
      }
    }
    collect(parsed)
    const spill = rows.find(r => r.id === 'spill-policy')
    const pruner = rows.find(r => r.id === 'tool-result-pruner')
    return {
      available: Boolean(spill || pruner),
      spillPolicy: spill?.config ? { id: spill.id ?? 'spill-policy', maxInlineTokens: spill.config.maxInlineTokens ?? null } : null,
      toolResultPruner: pruner?.config
        ? {
          id: pruner.id ?? 'tool-result-pruner',
          thresholdChars: pruner.config.thresholdChars ?? null,
          headChars: pruner.config.headChars ?? null,
          tailChars: pruner.config.tailChars ?? null,
        }
        : null,
    }
  } catch {
    return { available: false, spillPolicy: null, toolResultPruner: null }
  }
}

/**
 * Audit model-visible surface files, snapshot weights, hotspots (>4KB),
 * KV-Cache prefix risks, and DSH spill/compaction primitives cleanly without writes.
 */
export async function auditModelSurface(
  rootDir: string = REPO_ROOT,
  options: { thresholdBytes?: number } = {},
): Promise<SurfaceAuditReport> {
  const thresholdBytes = options.thresholdBytes ?? DEFAULT_THRESHOLD_BYTES
  if (!Number.isInteger(thresholdBytes) || thresholdBytes < 1) {
    throw new RangeError(`thresholdBytes must be a positive integer (got ${thresholdBytes})`)
  }

  const resolvedRoot = path.resolve(rootDir)
  const assembledPath = path.join(resolvedRoot, 'snapshots/surface/assembled.json')
  interface AssembledSnapshotDoc {
    host?: { version?: string }
    pack?: { version?: string }
    presets?: Record<string, { patch?: unknown; skills?: unknown }>
  }
  let assembled: AssembledSnapshotDoc | null = null
  if (fs.existsSync(assembledPath)) {
    assembled = JSON.parse(fs.readFileSync(assembledPath, 'utf8')) as AssembledSnapshotDoc
  }

  const {
    rootAgents,
    surfaceFiles,
    hotspots,
    budgetViolations,
    kvCacheRisks,
  } = inspectSurfaceBudgetAndPrefix(resolvedRoot, thresholdBytes)

  const presetsSummary: Array<{ id: string; patchBytes: number; skillCount: number }> = []
  if (assembled?.presets && typeof assembled.presets === 'object') {
    for (const [name, entry] of Object.entries(assembled.presets).sort(([a], [b]) => a.localeCompare(b))) {
      presetsSummary.push({
        id: name,
        patchBytes: typeof entry.patch === 'string' ? Buffer.byteLength(entry.patch, 'utf8') : 0,
        skillCount: Array.isArray(entry.skills) ? entry.skills.length : 0,
      })
    }
  }

  const dshPrimitives = await readDshCompactionPrimitives(resolvedRoot)
  const totalLiveSurfaceBytes = surfaceFiles.reduce((sum, f) => sum + f.bytes, 0)

  return {
    schema: 1,
    root: resolvedRoot,
    thresholdBytes,
    assembledSnapshot: assembled
      ? {
        present: true,
        bytes: Buffer.byteLength(fs.readFileSync(assembledPath), 'utf8'),
        hostVersion: assembled.host?.version ?? null,
        packVersion: assembled.pack?.version ?? null,
        presets: presetsSummary,
      }
      : { present: false, bytes: 0, hostVersion: null, packVersion: null, presets: [] },
    rootAgents,
    fileCount: surfaceFiles.length,
    totalLiveSurfaceBytes,
    hotspots,
    budgetViolations,
    kvCacheRisks,
    dshPrimitives,
    summary: {
      status: kvCacheRisks.length === 0 && budgetViolations.length === 0 ? 'clean' : 'warn',
      hotspotCount: hotspots.length,
      budgetViolationCount: budgetViolations.length,
      kvCacheRiskCount: kvCacheRisks.length,
    },
  }
}

/** Render a concise human-readable surface & KV-Cache audit report. */
export function formatSurfaceAuditText(report: SurfaceAuditReport): string {
  const lines: string[] = []
  lines.push(`surface-audit: status=${report.summary.status}, files=${report.fileCount}, totalBytes=${report.totalLiveSurfaceBytes}, threshold=${report.thresholdBytes}B`)
  if (report.rootAgents) {
    lines.push(`  root AGENTS.md: ${report.rootAgents.lines} lines (${report.rootAgents.nonEmptyLines} non-empty), ${report.rootAgents.bytes} bytes`)
  }
  if (report.assembledSnapshot.present) {
    const presetLine = report.assembledSnapshot.presets.map(p => `${p.id}=${p.patchBytes}B/${p.skillCount}sk`).join(', ')
    lines.push(`  assembled.json: ${report.assembledSnapshot.bytes}B (${presetLine})`)
  }
  lines.push(`  hotspots (> ${report.thresholdBytes}B): ${report.hotspots.length} (violations: ${report.budgetViolations.length})`)
  for (const spot of report.hotspots) {
    const cap = spot.ceilingBytes ? ` [cap=${spot.ceilingBytes}B]` : ' [UNBUDGETED]'
    lines.push(`    - ${spot.relPath}: ${spot.bytes}B (${spot.lines}L)${cap}`)
  }
  for (const violation of report.budgetViolations) {
    lines.push(`    ! budget: ${violation.relPath} (${violation.bytes}B > ${violation.ceilingBytes}B: ${violation.reason})`)
  }
  lines.push(`  kv-cache prefix risks: ${report.kvCacheRisks.length}`)
  for (const risk of report.kvCacheRisks) {
    lines.push(`    ! ${risk.relPath} [${risk.kind}]: ${risk.hint}`)
  }
  if (report.dshPrimitives.available) {
    const spill = report.dshPrimitives.spillPolicy
    const pruner = report.dshPrimitives.toolResultPruner
    lines.push(`  dsh primitives: spill-policy(maxInlineTokens=${formatScalar(spill?.maxInlineTokens ?? 'n/a')}), tool-result-pruner(thresholdChars=${formatScalar(pruner?.thresholdChars ?? 'n/a')}, head=${formatScalar(pruner?.headChars ?? 'n/a')}, tail=${formatScalar(pruner?.tailChars ?? 'n/a')})`)
  } else {
    lines.push('  dsh primitives: not present in target root')
  }
  return `${lines.join('\n')}\n`
}

export async function main(argv: string[] = process.argv.slice(2)): Promise<number> {
  const normalized = argv[0] === '--' ? argv.slice(1) : argv
  let parsed: ReturnType<typeof parseArgs>
  try {
    parsed = parseArgs({
      args: normalized,
      allowPositionals: false,
      options: {
        help: { type: 'boolean', default: false },
        json: { type: 'boolean', default: false },
        root: { type: 'string', default: REPO_ROOT },
        'threshold-bytes': { type: 'string', default: String(DEFAULT_THRESHOLD_BYTES) },
      },
    })
  } catch (error) {
    process.stderr.write(`surface-audit: ${errorMessageOf(error)}\n${USAGE}`)
    return 2
  }

  const { values } = parsed
  if (values.help) {
    process.stdout.write(USAGE)
    return 0
  }

  const rawThreshold = values['threshold-bytes']
  const thresholdText = typeof rawThreshold === 'string' ? rawThreshold : String(DEFAULT_THRESHOLD_BYTES)
  const thresholdBytes = Number.parseInt(thresholdText, 10)
  if (thresholdText.trim() !== String(thresholdBytes) || Number.isNaN(thresholdBytes) || thresholdBytes < 1) {
    process.stderr.write(`surface-audit: invalid --threshold-bytes "${thresholdText}"\n`)
    return 2
  }

  const report = await auditModelSurface(typeof values.root === 'string' ? values.root : REPO_ROOT, { thresholdBytes })
  if (values.json) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`)
  } else {
    process.stdout.write(formatSurfaceAuditText(report))
  }
  return 0
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  main().then(
    code => process.exit(code),
    (err: unknown) => {
      process.stderr.write(`surface-audit: ${errorMessageOf(err)}\n`)
      process.exit(1)
    },
  )
}
