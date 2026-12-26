/**
 * The pack half of the assembled surface must match its recorded snapshot, and
 * model-visible surface files must stay inside byte ceilings and KV-Cache
 * prefix hygiene rules.
 *
 * `pack-install` owns the other half (the clean-tarball composition). This gate
 * owns the cheap half at the commit tier: a preset, skill, client-inject, or
 * version edit without a re-record fails `pnpm verify:fast` in seconds instead
 * of surfacing at push. The comparison stays in `tools/evidence/surface.ts`
 * (`surfaceDiff`) so this gate, `tests/contracts/surface.spec.ts`, and the
 * release smoke cannot drift into three private definitions of "changed".
 *
 * The snapshot has one writer — `tsx checks/release/profile-smoke.ts
 * --record-surface` — because it records from a clean tarball install.
 *
 * Byte ceilings and KV-Cache prefix checks live here as pure predicates reused
 * by `probes/analyze/surface-audit.ts`, avoiding a 33rd gate.
 */
import fs from 'node:fs'
import path from 'node:path'
import { readSurface, surfaceDiff, surfaceOf, type Surface } from '../../tools/evidence/surface.ts'

export const SURFACE_SNAPSHOT = 'snapshots/surface/assembled.json'

export const SURFACE_RECORD_COMMAND = 'tsx checks/release/profile-smoke.ts --record-surface'

export const DEFAULT_SURFACE_THRESHOLD_BYTES = 4096

/**
 * Audited byte ceilings for surface carriers that legitimately hold
 * multi-section reference tables or pinned DSH replay prompts above 4KB.
 * `COMMUNICATION.md` and `OPERATIONS.md` are split into `<4KB` topic files and
 * intentionally removed from this exception map.
 */
export const SURFACE_HOTSPOT_CEILINGS: Record<string, number> = {
  'AGENTS.md': 7900,
  'packages/bizsim-pack/presets/lead/preset.patch.yml': 6800,
  'packages/bizsim-pack/presets/lead/skills/basis/SKILL.md': 4730,
  'packages/bizsim-pack/presets/lead/skills/start/SKILL.md': 6270,
  'packages/bizsim-pack/scaffold/templates/run/reference/PHASES.md': 5720,
}

/** A model-visible text file measured by the surface budget and prefix checks. */
export interface SurfaceFile {
  relPath: string
  absPath: string
  bytes: number
  lines: number
  text: string
}

export interface SurfaceHotspot {
  relPath: string
  bytes: number
  lines: number
  ceilingBytes: number | null
}

export interface BudgetViolation {
  relPath: string
  bytes: number
  ceilingBytes: number
  reason: string
}

export interface KvCacheRisk {
  relPath: string
  kind: string
  hint: string
}

const PREFIX_RISK_RULES = [
  {
    kind: 'volatile-runtime-expression',
    pattern: /\b(?:Date\.now\s*\(|new\s+Date\s*\(|Math\.random\s*\(|randomUUID\s*\()/,
    hint: 'Move runtime timestamps/randomness out of static prefix into dynamic turn/runtime context.',
  },
  {
    kind: 'static-iso-timestamp',
    pattern: /\b20\d{2}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z?\b/,
    hint: 'Avoid baking literal timestamps inside static instructions so KV-Cache prefix hashes stay stable.',
  },
  {
    kind: 'volatile-prefix-variable',
    pattern: /\{\{(?:now|timestamp|random|uuid|session_id|turn_id)\}\}/i,
    hint: 'Dynamic per-turn variables inside system prefix bust prefix caches across turns.',
  },
] as const

function walkSurfaceFiles(dir: string, rootDir: string, acc: SurfaceFile[] = []): SurfaceFile[] {
  if (!fs.existsSync(dir)) return acc
  for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const abs = path.join(dir, entry.name)
    if (entry.isDirectory()) walkSurfaceFiles(abs, rootDir, acc)
    else if (entry.isFile() && /\.(?:md|yml|yaml|json)$/i.test(entry.name)) {
      const text = fs.readFileSync(abs, 'utf8')
      acc.push({
        relPath: path.relative(rootDir, abs).replaceAll('\\', '/'),
        absPath: abs,
        bytes: Buffer.byteLength(text, 'utf8'),
        lines: text.split('\n').length,
        text,
      })
    }
  }
  return acc
}

/**
 * Measure live model-visible surface files, >threshold hotspots, byte-ceiling
 * violations, and KV-Cache prefix invalidation risks synchronously without writes.
 */
export function inspectSurfaceBudgetAndPrefix(
  root: string,
  thresholdBytes: number = DEFAULT_SURFACE_THRESHOLD_BYTES,
): {
  rootAgents: { bytes: number; lines: number; nonEmptyLines: number } | null
  surfaceFiles: SurfaceFile[]
  hotspots: SurfaceHotspot[]
  budgetViolations: BudgetViolation[]
  kvCacheRisks: KvCacheRisk[]
} {
  if (!Number.isInteger(thresholdBytes) || thresholdBytes < 1) {
    throw new RangeError(`thresholdBytes must be a positive integer (got ${thresholdBytes})`)
  }
  const resolvedRoot = path.resolve(root)
  const rootAgentsPath = path.join(resolvedRoot, 'AGENTS.md')
  const rootAgents = fs.existsSync(rootAgentsPath)
    ? (() => {
      const text = fs.readFileSync(rootAgentsPath, 'utf8')
      return {
        relPath: 'AGENTS.md',
        absPath: rootAgentsPath,
        bytes: Buffer.byteLength(text, 'utf8'),
        lines: text.split('\n').length,
        nonEmptyLines: text.split('\n').filter(l => l.trim() !== '').length,
        text,
      }
    })()
    : null

  const surfaceFiles: SurfaceFile[] = [
    ...(rootAgents ? [{
      relPath: rootAgents.relPath,
      absPath: rootAgents.absPath,
      bytes: rootAgents.bytes,
      lines: rootAgents.lines,
      text: rootAgents.text,
    }] : []),
    ...walkSurfaceFiles(path.join(resolvedRoot, 'packages/bizsim-pack/presets'), resolvedRoot),
    ...walkSurfaceFiles(path.join(resolvedRoot, 'packages/bizsim-pack/scaffold'), resolvedRoot),
  ]

  const hotspots = surfaceFiles
    .filter(f => f.bytes > thresholdBytes)
    .map(({ relPath, bytes, lines }) => ({
      relPath,
      bytes,
      lines,
      ceilingBytes: SURFACE_HOTSPOT_CEILINGS[relPath] ?? null,
    }))
    .sort((a, b) => b.bytes - a.bytes || a.relPath.localeCompare(b.relPath))

  const budgetViolations: BudgetViolation[] = []
  for (const spot of hotspots) {
    if (spot.ceilingBytes === null) {
      budgetViolations.push({
        relPath: spot.relPath,
        bytes: spot.bytes,
        ceilingBytes: thresholdBytes,
        reason: 'unbudgeted surface file exceeds thresholdBytes',
      })
    } else if (spot.bytes > spot.ceilingBytes) {
      budgetViolations.push({
        relPath: spot.relPath,
        bytes: spot.bytes,
        ceilingBytes: spot.ceilingBytes,
        reason: 'surface file exceeds audited ceilingBytes',
      })
    }
  }

  const kvCacheRisks: KvCacheRisk[] = []
  for (const file of surfaceFiles) {
    for (const rule of PREFIX_RISK_RULES) {
      if (rule.pattern.test(file.text)) {
        kvCacheRisks.push({
          relPath: file.relPath,
          kind: rule.kind,
          hint: rule.hint,
        })
      }
    }
  }
  if (rootAgents && rootAgents.lines > 100) {
    kvCacheRisks.push({
      relPath: 'AGENTS.md',
      kind: 'root-agents-line-budget',
      hint: `Root AGENTS.md has ${rootAgents.lines} lines (>100); slim to <=100 lines and offload detail to docs/.`,
    })
  }

  return {
    rootAgents: rootAgents
      ? { bytes: rootAgents.bytes, lines: rootAgents.lines, nonEmptyLines: rootAgents.nonEmptyLines }
      : null,
    surfaceFiles,
    hotspots,
    budgetViolations,
    kvCacheRisks,
  }
}

/**
 * Pure problem-list check for model-visible surface byte ceilings and KV-Cache
 * prefix risks, shared by the `surface-source` gate.
 */
export function surfaceBudgetAndPrefixProblems(
  root: string,
  options: { thresholdBytes?: number } = {},
): string[] {
  const inspection = inspectSurfaceBudgetAndPrefix(root, options.thresholdBytes ?? DEFAULT_SURFACE_THRESHOLD_BYTES)
  const problems: string[] = []
  for (const violation of inspection.budgetViolations) {
    problems.push(`surface budget: ${violation.relPath} (${violation.bytes}B > ${violation.ceilingBytes}B: ${violation.reason})`)
  }
  for (const risk of inspection.kvCacheRisks) {
    problems.push(`kv-cache prefix risk: ${risk.relPath} [${risk.kind}]: ${risk.hint}`)
  }
  return problems
}

/**
 * Compare the recorded snapshot's pack half with the working tree and enforce
 * surface byte ceilings and KV-Cache prefix hygiene.
 *
 * `host` and `composition` are excluded from the snapshot diff: the host
 * version only exists inside a real install, and the composition belongs to
 * `pack-install`. Everything a preset/skill/client edit can move is compared.
 */
export function surfaceSourceProblems(root: string, snapshotRel: string = SURFACE_SNAPSHOT): string[] {
  const snapshotPath = path.join(root, snapshotRel)
  let snapshot: Surface
  try {
    snapshot = readSurface(snapshotPath)
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error)
    const missing = !fs.existsSync(snapshotPath)
    return [`${snapshotRel}: ${missing ? 'missing' : 'unreadable'} (${detail}); record it with \`${SURFACE_RECORD_COMMAND}\``]
  }
  let actual: Surface
  try {
    actual = surfaceOf({ packRoot: path.join(root, 'packages/bizsim-pack') })
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error)
    return [`packages/bizsim-pack: cannot assemble the surface (${detail})`]
  }
  const comparable: Surface = { ...snapshot, host: actual.host, composition: null }
  const snapshotProblems = surfaceDiff(comparable, actual)
    .map(problem => `${snapshotRel}: ${problem}; re-record with \`${SURFACE_RECORD_COMMAND}\``)
  let budgetProblems: string[]
  try {
    budgetProblems = surfaceBudgetAndPrefixProblems(root)
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error)
    budgetProblems = [`surface budget: cannot inspect live surface (${detail})`]
  }
  return [...snapshotProblems, ...budgetProblems]
}

export function checkSurfaceSource(root: string): { ok: boolean; errors: string[] } {
  const errors = surfaceSourceProblems(root)
  return { ok: errors.length === 0, errors }
}
