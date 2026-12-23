import path from 'node:path'
import { optionalText, validateFlags, type CliCommand } from '../args.ts'
import { assertNoLegacyCasesEnv, assertWorkspace, runSetDir } from '../workspace.ts'
import { assertCaseSlug, ensureRunsDir } from '../../../src/lib/case-create.ts'
import { copyCaseInto } from '../../../src/lib/case-adopt.ts'
import { listDirNames, pathExists, removePathForce, withCaseMove } from '../../../src/lib/case-ops.ts'
import { packRoot } from '../../../src/lib/paths.ts'
import { caseFiles } from '../../../src/lib/read.ts'

function isRun(dir: string): boolean {
  return caseFiles(dir).exists('state.json')
}

/** CLI command for `bsim adopt <caseDir> --workspace <dir> [--move] [--slug <s>]`. */
export const adopt = {
  usage: 'bsim adopt <caseDir> --workspace <dir> [--move] [--slug <s>]',
  positionalMax: 1,
  flags: {
    workspace: { type: 'string', role: 'workspace' },
    move: { type: 'boolean' },
    slug: { type: 'string' },
  },
  run({ positional, flags }) {
    validateFlags(flags, adopt.flags)
    assertNoLegacyCasesEnv()
    if (!positional[1]) throw new Error('missing <caseDir>')
    const resolvedSource = path.resolve(positional[1])
    const workspaceFlag = optionalText(flags, 'workspace', null)
    if (!workspaceFlag) throw new Error('missing --workspace <dir>')
    const rawWorkspace = path.resolve(workspaceFlag)
    const rawHome = (process.env.BSIM_HOME ?? '').trim() || (process.env.DSH_HOME ?? '').trim()
    const workspace = assertWorkspace(rawWorkspace, {
      home: rawHome === '' ? undefined : path.resolve(rawHome),
      packRoot: packRoot(),
    })

    const slug = optionalText(flags, 'slug', null)
    const finalSlug = slug === null ? null : assertCaseSlug(slug)
    const name = finalSlug === null ? path.basename(resolvedSource) : `case-${finalSlug}`
    if (name.startsWith('.') || name.startsWith('_')) {
      throw new Error(`cannot adopt hidden source directory name: ${name}`)
    }
    const runs = runSetDir(workspace)
    const rawTarget = path.join(rawWorkspace, 'runs', name)

    return withCaseMove(
      {
        source: resolvedSource,
        sourceAnchor: path.dirname(resolvedSource),
        sourceLabel: 'adopt source',
        target: rawTarget,
        targetAnchor: path.dirname(rawWorkspace),
        targetLabel: 'adopt target',
        checkOverlap: true,
        checkCaseTarget: true,
        checkRunSetChild: true,
        allowExistingEmptyDir: false,
        // A move removes the source: it must join the writer lock like archive,
        // restore, and purge so a live writer cannot lose its bundle (BUG-905).
        lockSource: flags.move === true,
      },
      () => {
        if (!/^case-/.test(name)) {
          throw new Error(`adopted directory inside runs/ must start with "case-" (got "${name}"); pass --slug <slug>`)
        }
        const target = path.join(runs, name)
        if (!isRun(resolvedSource)) throw new Error(`${resolvedSource} is not a run bundle (no state.json)`)
        const runsExisted = pathExists(runs)
        ensureRunsDir(workspace)
        try {
          copyCaseInto(resolvedSource, target)
        } catch (error) {
          if (!runsExisted) {
            let entries: string[] | null = null
            try {
              entries = listDirNames(runs)
            } catch {
              entries = null
            }
            if (entries && entries.every(entry => entry === '.gitignore' || entry.startsWith('.adopt-'))) {
              removePathForce(runs, { recursive: true })
            }
          }
          throw error
        }
        if (flags.move === true) removePathForce(resolvedSource, { recursive: true })
        process.stdout.write(`${JSON.stringify({ source: resolvedSource, target, moved: flags.move === true }, null, 2)}\n`)
        return 0
      },
    )
  },
} satisfies CliCommand
