import path from 'node:path'
import { isSupportedSchema } from './compat.ts'
import { copyKernelFile, lstatOrNull, pathExists, readKernelText } from './case-ops.ts'
import { writeRunCli } from './init.ts'
import { checkAppend } from './ledger.ts'
import { compareAgentPack, packIdentity } from './pack-id.ts'
import { templateDir } from './paths.ts'
import { isRenderableRun } from './read.ts'
import {
  effectiveStateSchemaVersion,
  mutateStateWithAudit,
  nowIso,
  readState,
  unsupportedSchemaError,
  withLock,
  type RunState,
} from './state.ts'
import { codedError, errorCodeOf } from './value.ts'
import { readRunSetEntries, runSetDir } from './workspace.ts'

const COMPAT_FALLBACK_MARKER = 'COMPAT_FALLBACK_VERBS'

function isSymlinkEntry(targetPath: string): boolean {
  return lstatOrNull(targetPath)?.isSymbolicLink() === true
}

/**
 * Refresh stale pre-upgrade `bin/bsim*` wrappers on a run bundle without modifying
 * `state.json`, so older cases lacking `COMPAT_FALLBACK_VERBS` can still invoke
 * `status`, `accept-pack`, and `migrate-case` after a pack upgrade while writes
 * continue failing until explicitly accepted.
 */
export function refreshCaseCliShims(runDir: string): boolean {
  const root = path.resolve(runDir)
  if (isSymlinkEntry(root) || !isRenderableRun(root)) return false
  const binDir = path.join(root, 'bin')
  if (isSymlinkEntry(binDir)) return false
  const shPath = path.join(binDir, 'bsim')
  const mjsPath = path.join(binDir, 'bsim.mjs')
  const cmdPath = path.join(binDir, 'bsim.cmd')
  if (isSymlinkEntry(shPath) || isSymlinkEntry(mjsPath) || isSymlinkEntry(cmdPath)) return false

  let currentMjs = ''
  if (pathExists(mjsPath)) {
    try {
      currentMjs = readKernelText(mjsPath)
    } catch (error) {
      const code = errorCodeOf(error)
      if (code === 'ENOENT' || code === 'ENOTDIR') {
        currentMjs = ''
      } else {
        throw error
      }
    }
  }
  const needsRefresh = !pathExists(shPath)
    || !pathExists(mjsPath)
    || !currentMjs.includes(COMPAT_FALLBACK_MARKER)
  if (!needsRefresh) return false

  writeRunCli(root)
  const templates = path.join(templateDir(), 'bin')
  for (const name of ['bsim.mjs', 'bsim.cmd'] as const) {
    const src = path.join(templates, name)
    if (pathExists(src)) {
      copyKernelFile(src, path.join(binDir, name))
    }
  }
  return true
}

/** Best-effort refresh of pre-upgrade `bin/bsim*` shims across every case under `<workspace>/runs/`. */
export function refreshWorkspaceCliShims(workspace: string): number {
  let refreshed = 0
  let root: string
  try {
    root = runSetDir(workspace)
  } catch {
    return 0
  }
  let entries: ReturnType<typeof readRunSetEntries> = []
  try {
    entries = readRunSetEntries(root)
  } catch {
    return 0
  }
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith('.') || entry.name.startsWith('_')) continue
    try {
      if (refreshCaseCliShims(path.join(root, entry.name))) refreshed += 1
    } catch {
      // Best-effort per-case shim refresh never aborts setup or unrelated cases.
    }
  }
  return refreshed
}

/**
 * Single atomic writer for explicit same-schema pack acceptance (`bsim accept-pack`
 * and host route `POST /bizsim/case/accept-pack`).
 */
export function acceptPackForRun(runDir: string): RunState {
  const current = packIdentity()
  const updated = withLock(runDir, () => {
    const state = readState(runDir)
    const version = effectiveStateSchemaVersion(runDir, state)
    if (!isSupportedSchema(version)) {
      throw codedError('unsupported-schema', unsupportedSchemaError(version))
    }
    if (state.phase === 'closed' || state.status === 'superseded') {
      throw codedError(
        'terminal-case',
        `terminal case (${state.phase}/${state.status}) cannot accept a pack update`,
      )
    }
    const comparison = compareAgentPack(state.agent_pack, current, state.pack_accept)
    if (comparison.status === 'match') {
      throw codedError(
        'pack-already-matched',
        `case already matches ${current.name}@${current.version} (${current.digest.slice(0, 12)}); nothing to accept`,
      )
    }
    if (comparison.status === 'accepted') {
      throw codedError(
        'pack-already-accepted',
        `case already accepted ${current.name}@${current.version} (${current.digest.slice(0, 12)}); nothing to accept`,
      )
    }
    const at = nowIso()
    return mutateStateWithAudit(runDir, (draft) => {
      draft.pack_accept = {
        name: current.name,
        digest: current.digest,
        behavior_digest: current.behaviorDigest,
        assets_digest: current.assetsDigest,
        version: current.version,
        schema: state.run_schema_version ?? null,
        at,
        previous_digest: state.pack_accept?.digest ?? state.agent_pack?.digest ?? null,
        previous_version: state.pack_accept?.version ?? state.agent_pack?.version ?? null,
      }
    }, {
      // Explicit recovery writer: accepts a same-schema pack mismatch atomically.
      allowPackMismatch: true,
      // The acceptance and the row that records it are one fact: a retry is
      // refused as already accepted, so a lost row can never be added (BUG-789).
      appends: [checkAppend(
        runDir,
        'accept-pack',
        true,
        `accepted ${current.name}@${current.version} (${current.digest.slice(0, 12)}); previous ${state.agent_pack?.version ?? 'unpinned'}`,
      )],
    })
  })
  try {
    refreshCaseCliShims(runDir)
  } catch {
    // Non-fatal: `pack_accept` already committed atomically under lock.
  }
  return updated
}
