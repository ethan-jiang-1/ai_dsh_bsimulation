import os from 'node:os'
import { beginVerifyCache, endVerifyCache, repoRoot } from './lib.ts'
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
import { checkPack, checkPackAsync } from './pack.ts'
import { checkPackArtifact, checkPackArtifactAsync } from '../release/artifact.ts'
import { checkPackInstall, checkPackInstallAsync } from '../release/install.ts'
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
import { checkDup, checkDupAsync } from './dup.ts'
import { checkLint, checkLintAsync } from './lint.ts'
import { checkNoUnknownCasts } from './verify-no-unknown-casts.ts'
import { checkPluginEntryExports } from './verify-plugin-entry-exports.ts'
import { checkClientDomainGraph } from './verify-client-domain-graph.ts'
import { checkNodeNextTypes, checkNodeNextTypesAsync } from './verify-node-next-types.ts'
import { checkExportJsdoc } from './verify-export-jsdoc.ts'

export {
  repoRoot,
  checkRoot,
  parseRootLayout,
  checkTerms,
  checkVendor,
  checkPack,
  checkPackAsync,
  checkPackArtifact,
  checkPackArtifactAsync,
  checkPackInstall,
  checkPackInstallAsync,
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
  checkDup,
  checkDupAsync,
  checkLint,
  checkLintAsync,
  checkNoUnknownCasts,
  checkPluginEntryExports,
  checkClientDomainGraph,
  checkNodeNextTypes,
  checkNodeNextTypesAsync,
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

export interface GateRunOptions {
  skip?: readonly string[]
  fast?: boolean
  strictRelease?: boolean
  noWrite?: boolean
}

export type GateEntry = readonly [string, (root: string, opts?: GateRunOptions) => GateOutput]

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
export type MaybeAsyncGate = (
  root: string,
  opts?: GateRunOptions,
) => GateOutput | Promise<GateOutput>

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
  ['dup', root => checkDup(root)],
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

const ASYNC_TWINS: Readonly<Record<string, MaybeAsyncGate>> = {
  pack: root => checkPackAsync(root),
  'pack-artifact': root => checkPackArtifactAsync(root),
  'pack-install': root => checkPackInstallAsync(root),
  'static-shapes': (root, opts) => checkStaticShapesAsync(root, { noWrite: opts?.noWrite === true }),
  'node-next-types': root => checkNodeNextTypesAsync(root),
  dup: root => checkDupAsync(root),
  lint: (root, opts) => checkLintAsync(root, { nativeOnly: opts?.fast === true && opts.noWrite !== true }),
  openspec: root => checkOpenSpecAsync(root),
}

const ASYNC_FIRST_GATES = new Set(Object.keys(ASYNC_TWINS))

/**
 * The concurrent gate list: identical names and declaration order to
 * `GATE_LIST`, substituting async subprocess twins for subprocess-bound gates.
 */
export const ASYNC_GATE_LIST: AsyncGateEntry[] = GATE_LIST.map(([name, fn]) => [
  name,
  ASYNC_TWINS[name] ?? fn,
])

export function runAllGates(
  root: string = repoRoot(),
  gateList: readonly GateEntry[] | null = null,
  { skip = [], strictRelease = false }: { skip?: readonly string[]; strictRelease?: boolean } = {},
): RunAllGatesResult {
  const all = gateList ?? GATE_LIST
  const skipped = skip.filter(name => all.some(([gate]) => gate === name))
  const gates = all.filter(([name]) => !skip.includes(name))
  beginVerifyCache(root)
  try {
    const results = gates.map(([name, fn]) => {
      const started = Date.now()
      try {
        const out = name === 'release' ? fn(root, { skip, strictRelease }) : fn(root)
        return { ...out, name, durationMs: Date.now() - started }
      } catch (error) {
        return crashedResult(name, error, started)
      }
    })
    return assemble(results, skipped)
  } finally {
    endVerifyCache()
  }
}

/**
 * The concurrent twin of `runAllGates`.
 *
 * Subprocess-backed gates start first so their child trees run in parallel
 * while the main thread works through the synchronous in-process gates;
 * synchronous gates record their duration immediately instead of queuing on a
 * microtask behind siblings. Results stay in declaration order.
 *
 * Entries run against the same tree at the same time, so no gate may depend on
 * another gate's side effects. The one real dependency chain is
 * `pack` → `pack-artifact` → `pack-install`; `SEQUENTIAL_GATES` keeps it ordered
 * while everything else overlaps.
 */
export const SEQUENTIAL_GATES: readonly string[] = ['pack', 'pack-artifact', 'pack-install']

export function defaultAsyncGateConcurrency(): number {
  return Math.max(2, Math.min(4, os.availableParallelism()))
}

function isPromiseLike<T>(value: T | Promise<T>): value is Promise<T> {
  return typeof value === 'object' && value !== null && 'then' in value && typeof value.then === 'function'
}

function startGateEntry(
  [name, fn]: AsyncGateEntry,
  root: string,
  opts: { skip: readonly string[]; fast: boolean; strictRelease: boolean; noWrite: boolean },
): GateRunResult | Promise<GateRunResult> {
  const started = Date.now()
  try {
    const raw = fn(root, opts)
    if (isPromiseLike(raw)) {
      return raw.then(
        out => ({ ...out, name, durationMs: Date.now() - started }),
        (error: unknown) => crashedResult(name, error, started),
      )
    }
    return { ...raw, name, durationMs: Date.now() - started }
  } catch (error) {
    return crashedResult(name, error, started)
  }
}

export async function runAllGatesConcurrently(
  root: string = repoRoot(),
  gateList: readonly AsyncGateEntry[] | null = null,
  { skip = [], fast = false, strictRelease = false, noWrite = false, maxConcurrency }: {
    skip?: readonly string[]
    fast?: boolean
    strictRelease?: boolean
    noWrite?: boolean
    maxConcurrency?: number
  } = {},
): Promise<RunAllGatesResult> {
  const all = gateList ?? ASYNC_GATE_LIST
  const skipped = skip.filter(name => all.some(([gate]) => gate === name))
  const gates = all.filter(([name]) => !skip.includes(name))
  const sequential = gates.filter(([name]) => SEQUENTIAL_GATES.includes(name))
  const concurrent = gates.filter(([name]) => !SEQUENTIAL_GATES.includes(name))
  const asyncFirst = concurrent.filter(([name]) => ASYNC_FIRST_GATES.has(name))
  const syncFirst = concurrent.filter(([name]) => !ASYNC_FIRST_GATES.has(name))

  const byName = new Map<string, GateRunResult>()
  const runOpts = { skip, fast, strictRelease, noWrite }
  const limit = maxConcurrency !== undefined && Number.isFinite(maxConcurrency) && maxConcurrency >= 1
    ? Math.floor(maxConcurrency)
    : defaultAsyncGateConcurrency()

  const queue: Array<() => Promise<void>> = []
  let active = 0
  let resolveAll!: () => void
  const allDone = new Promise<void>((resolve) => { resolveAll = resolve })

  const pump = (): void => {
    while (active < limit && queue.length > 0) {
      const task = queue.shift()
      if (!task) break
      active += 1
      void task().finally(() => {
        active -= 1
        pump()
        if (active === 0 && queue.length === 0) resolveAll()
      })
    }
    if (active === 0 && queue.length === 0) resolveAll()
  }

  const extraPending: Promise<void>[] = []

  beginVerifyCache(root)
  try {
    if (sequential.length > 0) {
      queue.push(async () => {
        for (const entry of sequential) {
          const outcome = startGateEntry(entry, root, runOpts)
          const settled = isPromiseLike(outcome) ? await outcome : outcome
          byName.set(entry[0], settled)
        }
      })
    }
    for (const entry of asyncFirst) {
      queue.push(async () => {
        const outcome = startGateEntry(entry, root, runOpts)
        const settled = isPromiseLike(outcome) ? await outcome : outcome
        byName.set(entry[0], settled)
      })
    }
    // Kick off up to `limit` subprocess-backed tasks before running sync gates
    // so heavy children overlap while sync gates record their own durationMs.
    pump()

    let lastYield = Date.now()
    for (const entry of syncFirst) {
      const outcome = startGateEntry(entry, root, runOpts)
      if (isPromiseLike(outcome)) {
        extraPending.push(outcome.then((settled) => {
          byName.set(entry[0], settled)
        }))
        continue
      }
      byName.set(entry[0], outcome)
      if ((active > 0 || extraPending.length > 0) && Date.now() - lastYield >= 50) {
        await new Promise<void>(resolve => setImmediate(resolve))
        lastYield = Date.now()
      }
    }

    await Promise.all([allDone, ...extraPending])
  } finally {
    endVerifyCache()
  }

  const ordered = gates
    .map(([name]) => byName.get(name))
    .filter((result): result is GateRunResult => result !== undefined)
  return assemble(ordered, skipped)
}
