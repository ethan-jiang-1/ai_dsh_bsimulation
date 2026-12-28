import path from 'node:path'
import { statusOf, validateFlags, type CliCommand } from '../args.ts'
import { ensureRunsDir, writeRunSetMarker } from '../../../src/lib/case-create.ts'
import {
  copyCaseTree,
  copyKernelFile,
  isTransientLockName,
  pathExists,
  transferCaseIdentity,
  withCaseMove,
  withStagedCaseDir,
  writeKernelFile,
} from '../../../src/lib/case-ops.ts'
import { describeSchemaRange, isSupportedSchema } from '../../../src/lib/compat.ts'
import { appendCheckLog } from '../../../src/lib/ledger.ts'
import { MANUAL_FILES, referenceFiles } from '../../../src/lib/manual.ts'
import { readQuestion } from '../../../src/lib/navigation.ts'
import { packIdentity } from '../../../src/lib/pack-id.ts'
import { packRoot, templateDir } from '../../../src/lib/paths.ts'
import { writeRunCli, writeRunMd, writeRunRecord } from '../../../src/lib/init.ts'
import { scanFences } from '../../../src/lib/document.ts'
import { sectionBody } from '../../../src/lib/md.ts'
import { declaredRecordVersion } from '../../../src/lib/gates/record.ts'
import { caseFiles, isArtifactReadError } from '../../../src/lib/read.ts'
import { RUN_SCHEMA_VERSION, effectiveStateSchemaVersion, nowIso, readState, writeCurrent, writeStateAtomic } from '../../../src/lib/state.ts'
import { writeAtomic } from '../../../src/lib/write.ts'

const SKIP = new Set(['state.json', 'RUN.md', 'RUN_RECORD.md', 'CURRENT.md', '.bsim.lock'])

function refuse(message: string): never {
  throw new Error(`cannot migrate case: ${message}`)
}

function sourceQuestion(runDir: string): string {
  try {
    const files = caseFiles(runDir)
    if (files.exists('RUN.md')) {
      const body = sectionBody(files.read('RUN.md'), 'Decision question')
      if (body) return body.replace(/\s+/g, ' ').trim()
    }
  } catch (error) {
    // Fall back to the confirmation-aware reader for an unreadable source file.
    if (!isArtifactReadError(error)) throw error
  }
  return readQuestion(runDir)
}

/** Copy a case forward to a new directory and a new identity; never edit the source. */
export const migrateCase = {
  usage: 'bsim migrate-case <oldRunDir> <newRunDir>',
  positionalMax: 2,
  flags: {},
  run({ positional, flags }) {
    validateFlags(flags, migrateCase.flags)
    if (!positional[1] || !positional[2]) throw new Error('usage: bsim migrate-case <oldRunDir> <newRunDir>')
    const rawSource = path.resolve(positional[1])
    const rawTarget = path.resolve(positional[2])
    const runsParent = path.dirname(rawTarget)
    const workspace = path.dirname(runsParent)

    return withCaseMove(
      {
        source: rawSource,
        sourceAnchor: path.dirname(rawSource),
        sourceLabel: 'migrate source',
        sourceMissingMessage: `cannot migrate case: source ${rawSource} is not a directory`,
        target: rawTarget,
        targetAnchor: path.dirname(workspace),
        targetLabel: 'migrate target',
        checkOverlap: true,
        checkCaseTarget: true,
        checkRunSetChild: true,
        allowExistingEmptyDir: true,
        lockSource: true,
      },
      ({ targetExists }) => {
        const targetName = path.basename(rawTarget)
        if (path.basename(runsParent) === 'runs' && (!/^case-/.test(targetName) || targetName.startsWith('.') || targetName.startsWith('_'))) {
          refuse(`migrate target inside runs/ must be named case-<slug> (got "${targetName}")`)
        }
        const state = readState(rawSource)
        const declaredVersion = declaredRecordVersion(rawSource)
        if (!isSupportedSchema(state.run_schema_version) || (declaredVersion !== null && !isSupportedSchema(declaredVersion))) {
          refuse(`source schema v${String(state.run_schema_version ?? declaredVersion)} is outside this pack's supported range ${describeSchemaRange()}`)
        }
        const current = packIdentity()
        const at = nowIso()
        const next = transferCaseIdentity(state, {
          runId: path.basename(rawTarget),
          currentPack: current,
          at,
          bumpMeta: true,
        })
        if (path.basename(runsParent) === 'runs') {
          ensureRunsDir(workspace)
          writeRunSetMarker(runsParent)
        }
        return withStagedCaseDir(
          { target: rawTarget, prefix: `.${path.basename(rawTarget)}.migrate-`, replaceEmptyTarget: targetExists },
          (staging) => {
            copyCaseTree(rawSource, staging, { skipNames: SKIP, skipTmp: true, skipNamesMatch: isTransientLockName })
            writeKernelFile(
              path.join(staging, 'logs/migration.json'),
              `${JSON.stringify({ schema: 1, migrated_from: rawSource, migrated_at: new Date().toISOString() }, null, 2)}\n`,
              0o600,
            )
            for (const name of ['RUN.md', 'RUN_RECORD.md']) {
              copyKernelFile(path.join(templateDir(), name), path.join(staging, name))
            }
            const sourceVersion = effectiveStateSchemaVersion(rawSource, state)
            if (sourceVersion === RUN_SCHEMA_VERSION) {
              for (const name of MANUAL_FILES) {
                const from = path.join(packRoot(), 'scaffold', name)
                if (pathExists(from)) copyKernelFile(from, path.join(staging, name))
              }
              if (pathExists(path.join(staging, 'reference/PHASES.md'))) {
                for (const name of referenceFiles()) {
                  copyKernelFile(path.join(templateDir(), 'reference', name), path.join(staging, 'reference', name))
                }
              }
            }
            writeRunCli(staging)
            for (const name of ['bsim.mjs', 'bsim.cmd']) {
              const from = path.join(templateDir(), 'bin', name)
              if (pathExists(from)) copyKernelFile(from, path.join(staging, 'bin', name))
            }
            writeStateAtomic(staging, next)
            // The migrated copy owns its identity: a panel brief that still names
            // the source run id would fail `--gate panel` on the copy (BUG-746).
            const panelBrief = path.join(staging, 'panel/brief.md')
            if (caseFiles(staging).kind(panelBrief) === 'file') {
              const briefText = caseFiles(staging).read(panelBrief)
              // The panel gate reads labels case-insensitively, so the rewrite must
              // match the same grammar, and a fenced example is prose, not a label.
              const lines = briefText.split('\n')
              const { flags } = scanFences(lines)
              // One grammar with the reader (the panel gate): any bullet, either
              // colon, and spaces inside the label (BUG-764).
              const rewritten = lines.map((line, index) => {
                if (flags[index] === true) return line
                const match = /^(\s*[-*]\s+)([^:：]+)([:：]\s*)(.*)$/.exec(line)
                if (!match || (match[2] ?? '').trim().toLowerCase() !== 'run') return line
                return `${match[1]}${match[2]}${match[3]}${next.run_id}`
              }).join('\n')
              if (rewritten !== briefText) writeAtomic(staging, panelBrief, rewritten)
            }
            writeRunMd(staging, next, sourceQuestion(rawSource))
            writeRunRecord(staging, next)
            writeCurrent(staging, next)
            appendCheckLog(
              staging,
              'migrate',
              true,
              `source=${state.run_id} schema=${state.run_schema_version ?? 'legacy'} pack=${current.version}`,
            )
            process.stdout.write(`${JSON.stringify(statusOf(next), null, 2)}\n`)
            return 0
          },
        )
      },
    )
  },
} satisfies CliCommand
