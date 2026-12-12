import { repoRoot } from './lib.ts'
import { checkBaselineGuard } from './baseline-guard.ts'
import { checkComplexity } from './complexity.ts'
import { checkDevIsolation } from './dev-isolation.ts'
import { checkDevParity } from './dev-parity.ts'
import { checkDocsLinks } from './docs-links.ts'
import { checkDocMaps } from './doc-maps.ts'
import { checkDocumentOnly } from './document-only.ts'
import { checkHostBoundary } from './host-boundary.ts'
import {
  checkHygiene,
  hygieneViolations,
  localMarkdownLinks,
  parseRuntimeSlots,
  runtimeSlotViolations,
} from './hygiene.ts'
import { checkRejected } from './rejected.ts'
import { checkOpenSpec, checkOpenSpecAsync } from './openspec.ts'
import { checkPack } from './pack.ts'
import { checkPackArtifact } from '../release/artifact.ts'
import { checkPackInstall } from '../release/install.ts'
import { checkProcess } from './process.ts'
import { checkReadmeLimitations } from './readme-limitations.ts'
import { checkRelease, distManualProblems, releaseViolations } from './release.ts'
import { checkRoot, parseRootLayout } from './root.ts'
import { checkStaticShapes, checkStaticShapesAsync } from './static-shapes.ts'
import { checkSurface } from './surface.ts'
import { checkSurfaceSource } from './surface-source.ts'
import { checkTerms } from './terms.ts'
import { checkVendor } from './vendor.ts'
import { checkWorkspace } from './workspace.ts'
import { checkLanguageDiscipline } from './language-discipline.ts'
import { checkLint } from './lint.ts'
import { checkNoUnknownCasts } from './verify-no-unknown-casts.ts'
import { checkPluginEntryExports } from './verify-plugin-entry-exports.ts'
import { checkClientDomainGraph } from './verify-client-domain-graph.ts'
import { checkNodeNextTypes } from './verify-node-next-types.ts'
import { checkExportJsdoc } from './verify-export-jsdoc.ts'

export {
  repoRoot,
  checkRoot,
  parseRootLayout,
  checkTerms,
  checkVendor,
  checkPack,
  checkPackArtifact,
  checkPackInstall,
  checkWorkspace,
  checkProcess,
  checkDevIsolation,
  checkDevParity,
  checkHostBoundary,
  checkStaticShapes,
  checkStaticShapesAsync,
  checkSurface,
  checkSurfaceSource,
  checkComplexity,
  checkBaselineGuard,
  checkDocsLinks,
  checkDocMaps,
  checkDocumentOnly,
  checkHygiene,
  checkRejected,
  checkOpenSpec,
  checkOpenSpecAsync,
  checkReadmeLimitations,
  checkRelease,
  checkLanguageDiscipline,
  checkLint,
  checkNoUnknownCasts,
  checkPluginEntryExports,
  checkClientDomainGraph,
  checkNodeNextTypes,
  checkExportJsdoc,
  hygieneViolations,
  localMarkdownLinks,
  parseRuntimeSlots,
  runtimeSlotViolations,
  distManualProblems,
  releaseViolations,
}

export interface GateOutput {
  readonly ok: boolean
  readonly errors: string[]
  readonly warnings?: string[]
  readonly skipped?: string[]
}

export type GateEntry = readonly [string, (root: string, opts?: { skip?: readonly string[] }) => GateOutput]

export interface GateRunResult {
  name: string
  ok: boolean
  errors: string[]
  warnings?: string[]
  skipped?: string[]
  crashed?: boolean
  stack?: string | null
  durationMs: number
}

export interface RunAllGatesResult {
  ok: boolean
  results: GateRunResult[]
  errors: string[]
  warnings: string[]
  skipped: string[]
}

/** A gate may be synchronous or asynchronous; both shapes run through the same aggregator. */
export type MaybeAsyncGate = (root: string, opts?: { skip?: readonly string[] }) => GateOutput | Promise<GateOutput>

/** An async gate entry keeps the same tuple shape as `GateEntry`. */
export type AsyncGateEntry = readonly [string, MaybeAsyncGate]

function crashedResult(name: string, error: unknown, started: number): GateRunResult {
  const errObj = error instanceof Error ? error : new Error(String(error))
  return {
    name,
    ok: false,
    errors: [`gate crashed: ${errObj.message}`],
    warnings: [],
    crashed: true,
    stack: errObj.stack ?? null,
    durationMs: Date.now() - started,
  }
}

function assemble(
  results: readonly GateRunResult[],
  skipped: readonly string[],
): RunAllGatesResult {
  const errors = results.flatMap(result => result.errors.map(error => `${result.name}: ${error}`))
  const warnings = results.flatMap(result => (result.warnings ?? []).map(warning => `${result.name}: ${warning}`))
  return { ok: errors.length === 0, results: [...results], errors, warnings, skipped: [...skipped] }
}

export const GATE_LIST: GateEntry[] = [
  ['root', checkRoot],
  ['terms', checkTerms],
  ['vendor', checkVendor],
  ['pack', checkPack],
  ['pack-artifact', checkPackArtifact],
  ['pack-install', checkPackInstall],
  // The cheap half of pack-install: a preset/skill/client edit that was not
  // re-recorded fails at commit time, not at push time.
  ['surface-source', checkSurfaceSource],
  ['workspace', checkWorkspace],
  ['process', checkProcess],
  ['dev-isolation', checkDevIsolation],
  ['dev-parity', checkDevParity],
  ['hygiene', checkHygiene],
  ['host-boundary', checkHostBoundary],
  ['static-shapes', root => checkStaticShapes(root)],
  ['node-next-types', checkNodeNextTypes],
  ['export-jsdoc', checkExportJsdoc],
  ['complexity', root => checkComplexity(root)],
  ['baseline-guard', root => checkBaselineGuard(root)],
  ['language-discipline', checkLanguageDiscipline],
  ['lint', root => checkLint(root)],
  ['verify-no-unknown-casts', root => checkNoUnknownCasts(root)],
  ['verify-plugin-entry-exports', checkPluginEntryExports],
  ['verify-client-domain-graph', checkClientDomainGraph],
  ['docs-links', checkDocsLinks],
  ['readme-limitations', root => checkReadmeLimitations(root)],
  ['doc-maps', root => checkDocMaps(root, { gateNames: GATE_LIST.map(([name]) => name) })],
  ['surface', root => checkSurface(root)],
  ['rejected', checkRejected],
  ['document-only', root => checkDocumentOnly(root)],
  ['release', (root, opts) => checkRelease(root, opts)],
  ['openspec', root => checkOpenSpec(root)],
]

/**
 * The concurrent gate list: identical entries, except `openspec` uses the async
 * twin so its two paid CLI invocations overlap.
 */
export const ASYNC_GATE_LIST: AsyncGateEntry[] = [
  ...GATE_LIST.filter(([name]) => name !== 'openspec' && name !== 'static-shapes') as AsyncGateEntry[],
  ['static-shapes', root => checkStaticShapesAsync(root)],
  ['openspec', root => checkOpenSpecAsync(root)],
]

export function runAllGates(
  root: string = repoRoot(),
  gateList: readonly GateEntry[] | null = null,
  { skip = [] }: { skip?: readonly string[] } = {},
): RunAllGatesResult {
  const all = gateList ?? GATE_LIST
  const skipped = skip.filter(name => all.some(([gate]) => gate === name))
  const gates = all.filter(([name]) => !skip.includes(name))
  const results = gates.map(([name, fn]) => {
    const started = Date.now()
    try {
      const out = name === 'release' ? fn(root, { skip }) : fn(root)
      return { ...out, name, durationMs: Date.now() - started }
    } catch (error) {
      return crashedResult(name, error, started)
    }
  })
  return assemble(results, skipped)
}

/**
 * The concurrent twin of `runAllGates`.
 *
 * Gates keep their own synchronous bodies — the parallelism comes from running
 * independent entries at once rather than from rewriting them — but the
 * aggregator awaits each one, so a gate that spawns children overlaps with the
 * rest instead of serializing behind them. Results stay in `GATE_LIST` order, so
 * a concurrent run reports identically to a sequential one.
 *
 * Entries run against the same tree at the same time, so no gate may depend on
 * another gate's side effects. The one real dependency chain is
 * `pack` → `pack-artifact` → `pack-install`; `SEQUENTIAL_GATES` keeps it ordered
 * while everything else overlaps.
 */
export const SEQUENTIAL_GATES: readonly string[] = ['pack', 'pack-artifact', 'pack-install']

export async function runAllGatesConcurrently(
  root: string = repoRoot(),
  gateList: readonly AsyncGateEntry[] | null = null,
  { skip = [] }: { skip?: readonly string[] } = {},
): Promise<RunAllGatesResult> {
  const all = gateList ?? ASYNC_GATE_LIST
  const skipped = skip.filter(name => all.some(([gate]) => gate === name))
  const gates = all.filter(([name]) => !skip.includes(name))
  const sequential = gates.filter(([name]) => SEQUENTIAL_GATES.includes(name))
  const concurrent = gates.filter(([name]) => !SEQUENTIAL_GATES.includes(name))

  const runOne = async ([name, fn]: AsyncGateEntry): Promise<GateRunResult> => {
    const started = Date.now()
    try {
      const out = await (name === 'release' ? fn(root, { skip }) : fn(root))
      return { ...out, name, durationMs: Date.now() - started }
    } catch (error) {
      return crashedResult(name, error, started)
    }
  }

  const byName = new Map<string, GateRunResult>()
  await Promise.all([
    (async () => {
      for (const entry of sequential) byName.set(entry[0], await runOne(entry))
    })(),
    ...concurrent.map(async (entry) => {
      byName.set(entry[0], await runOne(entry))
    }),
  ])

  const ordered = gates
    .map(([name]) => byName.get(name))
    .filter((result): result is GateRunResult => result !== undefined)
  return assemble(ordered, skipped)
}
