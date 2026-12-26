import fs from 'node:fs'
import path from 'node:path'

/** The Decision surface a page-replay report describes. */
export interface DecisionSurfaceFinding {
  kind: 'document' | 'state' | 'none'
  text?: string
}

/** The binaries and repository layout a page probe needs before it spawns anything. */
export interface ProbePrerequisiteOptions {
  dshBin?: string | null
  chromeBin?: string | null
  root?: string | null
}

/**
 * Fail before the probe types when a named workspace cannot be the page's
 * workspace. The page remembers its last workspace and the probe does not drive
 * the DSH workspace picker, so a stale chip would send the turn into another
 * case and leave an orphan session in that case's log.
 */
export function workspaceArgError(workspaceArg: string | null | undefined): string | null {
  if (!workspaceArg) return null
  const target = path.resolve(workspaceArg)
  if (!fs.existsSync(target)) return `--workspace does not exist: ${target}`
  if (!fs.statSync(target).isDirectory()) return `--workspace is not a directory: ${target}`
  return null
}

/**
 * @returns null when no workspace is asserted or the chip cannot be read (`null`/
 * `undefined`). Empty/whitespace-only chip text fails closed because the page
 * rendered a blank chip rather than the requested workspace. Full paths on the
 * chip are compared by basename, matching the page.
 */
export function workspaceChipError(
  workspaceArg: string | null | undefined,
  chipText: string | null | undefined,
): string | null {
  if (!workspaceArg || chipText === null || chipText === undefined) return null
  const expected = path.basename(path.resolve(workspaceArg))
  const actual = chipText.trim()
  if (actual === '') {
    return `workspace chip is empty; expected ${expected}; select it in the page or omit --workspace`
  }
  if (path.basename(actual) === expected) return null
  return `workspace not selected: page shows ${JSON.stringify(actual)}, expected ${expected}; select it in the page or omit --workspace`
}

/**
 * A Decision tab can render a terminal state (legacy, error, not-ready, no
 * workspace) instead of the authored brief. The legacy notice and a not-ready
 * state both contain `FINAL`, so a body-text expectation can go green without a
 * projection. Only a rendered document surface is evidence; this classifies the
 * surface the probe found and names the refusal.
 */
export function decisionSurfaceError(surface: DecisionSurfaceFinding | null | undefined): string | null {
  if (!surface || surface.kind === 'none') return null
  if (surface.kind === 'state') {
    const text = (surface.text ?? '').replace(/\s+/g, ' ').trim()
    return `Decision view rendered a state, not the decision brief: ${text.slice(0, 300)}`
  }
  return null
}

/**
 * Fail before spawning a server or Chrome when a required binary is absent.
 * The probe cannot build the vendored Web client; a missing dist is a
 * prerequisite, not a page failure, and the caller can use --dsh-bin instead.
 */
export function probePrerequisiteError({
  dshBin = null,
  chromeBin = null,
  root = null,
}: ProbePrerequisiteOptions = {}): string | null {
  if (dshBin && !fs.existsSync(dshBin)) return `--dsh-bin does not exist: ${dshBin}`
  if (!dshBin && root) {
    const dist = path.join(root, 'vendor/dsh/apps/web/dist/index.html')
    if (!fs.existsSync(dist)) {
      return `vendored Web dist is missing: ${dist}; build it (see tools/dev/README.md) or pass --dsh-bin <installed dsh> --no-overlays`
    }
  }
  // A bare command name is resolved by spawn; only an explicit path can be checked.
  if (chromeBin && /[/\\]/.test(chromeBin) && !fs.existsSync(chromeBin)) {
    return `Chrome not found: ${chromeBin}; pass --chrome <path> or set CHROME_PATH`
  }
  return null
}
