/**
 * Read-only bundled specimen resolver and projection redactor.
 * Zero raw `fs` imports: delegates containment and reads to `src/lib/*`.
 */
import path from 'node:path'
import { assertNoSymlinks, lstatOrNull } from '../lib/case-ops.ts'
import { runGates } from '../lib/check.ts'
import { packIdentity } from '../lib/pack-id.ts'
import { assertRealPath, packRoot } from '../lib/paths.ts'
import { caseFiles, isArtifactReadError } from '../lib/read.ts'
import { readState, simulationMethodOf, type RunState } from '../lib/state.ts'
import type { BundledSpecimenSummary } from '../shared/contracts.ts'
import { hasStudioModelData } from '../shared/methods/registry.ts'
import { buildProcessDetail, type ProcessDetail } from './process.ts'
import { buildProjection, isRunDir, type RunProjection } from './projection.ts'
import { buildStudioDetail, type StudioDetail } from './studio.ts'

/** 14 content and protocol gates required before serving a bundled specimen. */
export const SPECIMEN_GATES = [
  'structure', 'record', 'frame', 'basis', 'sources', 'authorize',
  'scenario', 'assessment', 'brief', 'panel', 'pev', 'plan', 'review', 'final',
] as const

const SPECIMEN_ID_RE = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/

export interface SpecimenFailure {
  readonly ok: false
  readonly status: 400 | 404
  readonly code: 'invalid-specimen' | 'specimen-not-found' | 'symlink-specimen'
  readonly error: string
}

export interface ResolvedSpecimen {
  readonly ok: true
  readonly id: string
  readonly dir: string
  readonly state: RunState
}

export interface ResolveSpecimenOptions {
  readonly specimensRoot?: string | undefined
}

export type BundledSpecimenProjection = RunProjection & {
  readonly specimen: {
    readonly id: string
    readonly readonly: true
  }
}

export function resolveBundledSpecimen(
  rawId: string | null | undefined,
  options: ResolveSpecimenOptions = {},
): ResolvedSpecimen | SpecimenFailure {
  if (typeof rawId !== 'string' || !SPECIMEN_ID_RE.test(rawId)) {
    return { ok: false, status: 400, code: 'invalid-specimen', error: 'invalid specimen id' }
  }
  const root = options.specimensRoot ? path.resolve(options.specimensRoot) : path.join(packRoot(), 'specimens')
  let rootStat = null
  try {
    rootStat = lstatOrNull(root)
  } catch {
    return { ok: false, status: 400, code: 'invalid-specimen', error: 'specimens root unavailable' }
  }
  if (!rootStat) {
    return { ok: false, status: 404, code: 'specimen-not-found', error: 'specimen not found' }
  }
  if (rootStat.isSymbolicLink()) {
    return { ok: false, status: 400, code: 'symlink-specimen', error: 'symlinked specimens directory is refused' }
  }
  if (!rootStat.isDirectory()) {
    return { ok: false, status: 400, code: 'invalid-specimen', error: 'specimens root is not a directory' }
  }
  const target = path.join(root, rawId)
  let targetStat = null
  try {
    targetStat = lstatOrNull(target)
  } catch {
    return { ok: false, status: 400, code: 'invalid-specimen', error: 'specimen unavailable' }
  }
  if (!targetStat) {
    return { ok: false, status: 404, code: 'specimen-not-found', error: 'specimen not found' }
  }
  if (targetStat.isSymbolicLink()) {
    return { ok: false, status: 400, code: 'symlink-specimen', error: 'symlinked specimen directory is refused' }
  }
  if (!targetStat.isDirectory()) {
    return { ok: false, status: 400, code: 'invalid-specimen', error: 'specimen path is not a directory' }
  }
  try {
    assertRealPath(root, target, { label: 'specimen' })
    assertNoSymlinks(target, { label: 'specimen' })
  } catch {
    return { ok: false, status: 400, code: 'invalid-specimen', error: 'specimen contains a symlink or escapes its root' }
  }
  if (!isRunDir(target)) {
    return { ok: false, status: 400, code: 'invalid-specimen', error: 'specimen is not a valid BizSim run bundle' }
  }
  let state: RunState
  try {
    state = readState(target)
  } catch {
    return { ok: false, status: 400, code: 'invalid-specimen', error: 'specimen state.json is unreadable' }
  }
  if (state.session_id !== null) {
    return { ok: false, status: 400, code: 'invalid-specimen', error: 'bundled specimen must have session_id: null' }
  }
  const gateResult = runGates(target, SPECIMEN_GATES)
  if (!gateResult.ok) {
    return { ok: false, status: 400, code: 'invalid-specimen', error: 'bundled specimen failed gate validation' }
  }
  return { ok: true, id: rawId, dir: target, state }
}

export function projectBundledSpecimen(
  resolved: ResolvedSpecimen,
): { readonly ok: true; readonly data: BundledSpecimenProjection } | SpecimenFailure {
  const studioRes = projectBundledSpecimenStudio(resolved)
  if (!studioRes.ok) return studioRes
  const base = buildProjection(resolved.dir)
  if (base.errors.length > 0 || base.readErrors.length > 0) {
    return { ok: false, status: 400, code: 'invalid-specimen', error: 'bundled specimen projection failed validation' }
  }
  const installedVersion = packIdentity().version
  return {
    ok: true,
    data: {
      ...base,
      run: {
        ...base.run,
        path: `specimen:${resolved.id}`,
      },
      specimen: {
        id: resolved.id,
        readonly: true,
      },
      pack_compat: {
        status: 'matched',
        recordedVersion: base.pack_compat.recordedVersion ?? installedVersion,
        installedVersion,
        recoverable: false,
        commands: [],
      },
      blockers: base.blockers.filter(blocker => blocker.kind !== 'pack_compat'),
    },
  }
}

export function projectBundledSpecimenStudio(
  resolved: ResolvedSpecimen,
): { readonly ok: true; readonly data: StudioDetail } | SpecimenFailure {
  const studio = buildStudioDetail(resolved.dir, resolved.state)
  if (studio.errors.length > 0 || !hasStudioModelData(studio)) {
    return { ok: false, status: 400, code: 'invalid-specimen', error: 'bundled specimen studio model failed validation' }
  }
  return { ok: true, data: studio }
}

export function projectBundledSpecimenProcess(
  resolved: ResolvedSpecimen,
): { readonly ok: true; readonly data: ProcessDetail } | SpecimenFailure {
  const detail = buildProcessDetail(resolved.dir, resolved.state)
  if (detail.errors.length > 0) {
    return { ok: false, status: 400, code: 'invalid-specimen', error: 'bundled specimen process detail failed validation' }
  }
  return { ok: true, data: detail }
}

/**
 * Enumerate every validated bundled specimen under `specimensRoot` read-only.
 * Symlinked roots, non-regular entries, or invalid specimens are refused fail-closed
 * and omitted without exposing host filesystem paths.
 */
export function listBundledSpecimens(options: ResolveSpecimenOptions = {}): BundledSpecimenSummary[] {
  const root = options.specimensRoot ? path.resolve(options.specimensRoot) : path.join(packRoot(), 'specimens')
  let rootStat = null
  try {
    rootStat = lstatOrNull(root)
  } catch (error: unknown) {
    if (isArtifactReadError(error) || (error instanceof Error && 'code' in error && Boolean((error as NodeJS.ErrnoException).code))) {
      return []
    }
    throw error
  }
  if (!rootStat || rootStat.isSymbolicLink() || !rootStat.isDirectory()) return []
  let entries: string[]
  try {
    entries = caseFiles(path.dirname(root))
      .dirents(path.basename(root))
      .filter(entry => !entry.name.startsWith('.') && entry.isDirectory() && !entry.isSymbolicLink())
      .map(entry => entry.name)
      .sort((a, b) => a.localeCompare(b))
  } catch (error: unknown) {
    if (isArtifactReadError(error) || (error instanceof Error && 'code' in error && Boolean((error as NodeJS.ErrnoException).code))) {
      return []
    }
    throw error
  }
  const out: BundledSpecimenSummary[] = []
  for (const id of entries) {
    const resolved = resolveBundledSpecimen(id, { specimensRoot: root })
    if (!resolved.ok) continue
    const projected = projectBundledSpecimen(resolved)
    if (!projected.ok) continue
    const sim = simulationMethodOf(resolved.state)
    out.push({
      id: resolved.id,
      method: sim.method,
      method_version: sim.method_version,
      question: projected.data.run.question ?? null,
      phase: projected.data.run.phase || null,
      recommendation: projected.data.brief?.call?.recommendation ?? null,
      readonly: true,
    })
  }
  return out
}
