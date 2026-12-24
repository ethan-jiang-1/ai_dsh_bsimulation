import path from 'node:path'
import {
  chmodKernelFile,
  copyKernelFile,
  copyKernelTree,
  createStagingDir,
  ensurePrivateDir,
  listDirNames,
  lstatOrNull,
  pathExists,
  readKernelBytes,
  readKernelText,
  removeDirIfEmpty,
  removePathForce,
  renameKernelPath,
  statOrNull,
  writeKernelFile,
} from './case-ops.ts'
import { appendCheckLog } from './ledger.ts'
import { packIdentity } from './pack-id.ts'
import { assertCaseRoot, packRoot, templateDir } from './paths.ts'
import {
  DEFAULT_LANGUAGE,
  RUN_TYPES,
  assertLanguage,
  newState,
  sha256,
  writeCurrent,
  writeStateAtomic,
  type RunState,
} from './state.ts'
import { getSharedSimulationMethod } from '../shared/methods/registry.ts'
import { DEFAULT_SIMULATION_METHOD } from '../shared/methods/types.ts'
import { assertStructuralClean, parseDocument, startsAsBlockStructure } from './document.ts'
import { sectionBody } from './md.ts'
import { parseJsonObject } from './read.ts'
import { assertContainedInbox, assertSafeTextBpBuffer } from './ingest.ts'
import { errorMessageOf } from './value.ts'

export interface InitRunOptions {
  readonly runDir: string
  readonly bpPath?: string | null | undefined
  readonly inboxDir?: string | null | undefined
  readonly runType: string
  readonly language?: string | undefined
  readonly languageSource?: string | null | undefined
  readonly simulationMethod?: string | undefined
  readonly question?: string | undefined
}

function isDirEmpty(dir: string): boolean {
  if (!pathExists(dir)) return true
  return listDirNames(dir).length === 0
}

/** Create a run-local `bin/bsim` resolver: the case records its pack, the resolver finds it. */
export const RUN_CLI_SCRIPT = `#!/usr/bin/env sh
set -eu
# The cross-platform resolver (bin/bsim.mjs, used by bsim.cmd) owns the branch
# order and the case's recorded pack. This wrapper keeps the BSIM_PACK fast path
# and the node-free PATH branch, and delegates the installed-profile discovery to
# bin/bsim.mjs, so the selection has one implementation.
if [ -n "\${BSIM_PACK:-}" ]; then
  cli="\$BSIM_PACK/scripts/bsim/cli.mjs"
  if [ -f "\$cli" ]; then
    if [ "\${1:-}" = "--which" ]; then
      echo "bsim: branch=BSIM_PACK cli=\$cli"
      exit 0
    fi
    exec node "\$cli" "\$@"
  fi
  echo "bsim: BSIM_PACK points at \$BSIM_PACK, but scripts/bsim/cli.mjs is missing" >&2
  exit 127
fi
here=\$(CDPATH= cd "\$(dirname "\$0")" && pwd)
# With node available the JS resolver owns the order: BSIM_PACK (above), the pack
# the case records under DSH_HOME, then PATH. Without node, keep a node-free PATH
# branch so a host whose bsim is not a node script can still hand off.
if command -v node >/dev/null 2>&1; then
  exec node "\$here/bsim.mjs" "\$@"
fi
self="\$here/bsim"
old_ifs=\$IFS
IFS=:
for dir in \$PATH; do
  [ -n "\$dir" ] || dir=.
  candidate="\$dir/bsim"
  [ -x "\$candidate" ] || continue
  candidate_abs=\$(CDPATH= cd "\$dir" 2>/dev/null && pwd)/bsim
  [ "\$candidate_abs" = "\$self" ] && continue
  # Another case's bin is a resolver too; chaining two of them can cycle.
  case_root=\$(CDPATH= cd "\$dir/.." 2>/dev/null && pwd)
  if [ -f "\$case_root/state.json" ] && [ -f "\$dir/bsim.mjs" ]; then continue; fi
  IFS=\$old_ifs
  if [ "\${1:-}" = "--which" ]; then
    echo "bsim: branch=PATH cli=\$candidate_abs"
    exit 0
  fi
  exec "\$candidate" "\$@"
done
IFS=\$old_ifs
echo "bsim: node is not on PATH and no bsim resolved; set BSIM_PACK or install the pack" >&2
exit 127
`

let cachedRunCliMjs: string | null = null

/** Expected content of `bin/bsim.mjs` generated from `scaffold/templates/run/bin/bsim.mjs`. */
export function expectedRunCliMjs(): string {
  if (cachedRunCliMjs === null) cachedRunCliMjs = readKernelText(path.join(templateDir(), 'bin/bsim.mjs'))
  return cachedRunCliMjs
}

/** Write the executable `bin/bsim` shell resolver inside `runDir`. */
export function writeRunCli(runDir: string): void {
  const binDir = path.join(runDir, 'bin')
  ensurePrivateDir(binDir, 0o755)
  const wrapper = path.join(binDir, 'bsim')
  writeKernelFile(wrapper, RUN_CLI_SCRIPT, 0o755)
  chmodKernelFile(wrapper, 0o755)
}

/** The pack version stamped into a new run's write-once record. */
function packVersion(): string {
  return packIdentity().version
}

/**
 * A provenance label beside the frozen copy. The digest is the identity; the
 * basename is a human label. A directory component would leak the operator's
 * machine and would be wrong after a move, so it is never written.
 */
function writeBpSource(runDir: string, state: RunState, source: string): void {
  const note = {
    schema: 1,
    name: path.basename(source),
    sha256: state.bp_sha256,
    captured_at: state.created_at,
  }
  writeKernelFile(path.join(runDir, 'input/BP.source.json'), `${JSON.stringify(note, null, 2)}\n`, 0o644)
}

function copyInboxMaterials(inboxDir: string, staging: string): void {
  const materialsDir = path.join(staging, 'input/materials')
  ensurePrivateDir(materialsDir, 0o755)
  copyKernelFile(path.join(inboxDir, 'manifest.json'), path.join(materialsDir, 'manifest.json'))
  const extractedSrc = path.join(inboxDir, 'extracted')
  if (statOrNull(extractedSrc)?.isDirectory()) copyKernelTree(extractedSrc, path.join(materialsDir, 'extracted'))
}

function readInboxSourceName(inboxDir: string): string {
  try {
    const raw = readKernelText(path.join(inboxDir, 'manifest.json'))
    const parsed = parseJsonObject(raw, 'manifest.json')
    if (parsed.ok && typeof parsed.value.sourceName === 'string') {
      const cleaned = path.basename(parsed.value.sourceName.trim().replaceAll('\\', '/'))
      if (cleaned !== '' && cleaned !== '.' && cleaned !== '..' && !/[\\/]/.test(cleaned)) return cleaned
    }
  } catch {
    // Fall back to BP.md basename below.
  }
  return 'BP.md'
}

function renderValidatedRunMd(
  template: string,
  state: Pick<RunState, 'run_id' | 'run_type' | 'created_at' | 'bp_sha256'>,
  question = 'TBD in H0.',
): string {
  const text = template
    .replaceAll('{{RUN_ID}}', state.run_id)
    .replaceAll('{{RUN_TYPE}}', state.run_type)
    .replaceAll('{{CREATED_AT}}', state.created_at)
    .replaceAll('{{BP_SHA256}}', state.bp_sha256)
    .replaceAll('{{DECISION_QUESTION}}', question)
  // A question the grammar cannot hold would make RUN.md unreadable the moment H0
  // confirms it; refuse it here, before the case directory is published.
  try {
    assertStructuralClean(parseDocument(text))
  } catch (error) {
    throw new Error(`question cannot be written into RUN.md: ${errorMessageOf(error)}`)
  }
  // A question that begins as structure is parsed as something else even when the
  // document stays legal; refuse the shape before the round-trip check.
  if (startsAsBlockStructure(question) || startsAsBlockStructure(question.trim())) {
    throw new Error(`question would be read as structure: ${JSON.stringify(question.slice(0, 40))}`)
  }
  // A legal document can still have swallowed the question: a heading-looking or
  // comment-looking line parses cleanly but empties `## Decision question`.
  const readBack = sectionBody(text, 'Decision question')
  if (readBack === null || readBack.trim() !== question.trim()) {
    throw new Error(`question cannot be written into RUN.md: "${question.slice(0, 40)}" would not read back from ## Decision question`)
  }
  return text
}

/** Pre-validate a question against the shared RUN.md template before any run-set write. */
export function validateRunMdQuestion(question: string, runType: string): void {
  const template = readKernelText(path.join(templateDir(), 'RUN.md'))
  renderValidatedRunMd(
    template,
    { run_id: 'case-preview', run_type: runType as RunState['run_type'], created_at: '1970-01-01T00:00:00Z', bp_sha256: '0'.repeat(64) },
    question,
  )
}

/** Validate `question` against `RUN.md` and render it into `runDir/RUN.md`. */
export function writeRunMd(runDir: string, state: RunState, question = 'TBD in H0.'): void {
  const file = path.join(runDir, 'RUN.md')
  const template = readKernelText(file)
  writeKernelFile(file, renderValidatedRunMd(template, state, question), 0o644)
}

/** Fill the write-once identity template once; no command rewrites it later. */
export function writeRunRecord(runDir: string, state: RunState): void {
  const file = path.join(runDir, 'RUN_RECORD.md')
  const template = readKernelText(file)
  const pack = state.agent_pack
  const text = template
    .replaceAll('{{RUN_ID}}', state.run_id)
    .replaceAll('{{RUN_SCHEMA_VERSION}}', Number.isInteger(state.run_schema_version) ? String(state.run_schema_version) : 'legacy')
    .replaceAll('{{CREATED_WITH}}', state.created_with ?? '')
    .replaceAll('{{AGENT_PACK_NAME}}', pack?.name ?? '')
    .replaceAll('{{AGENT_PACK_VERSION}}', pack?.version ?? '')
    .replaceAll('{{AGENT_PACK_DIGEST}}', pack?.digest ?? '')
    .replaceAll('{{AGENT_PACK_BEHAVIOR_DIGEST}}', pack?.behaviorDigest ?? '')
    .replaceAll('{{AGENT_PACK_ASSETS_DIGEST}}', pack?.assetsDigest ?? '')
    .replaceAll('{{CREATED_AT}}', state.created_at)
    .replaceAll('{{RUN_TYPE}}', state.run_type)
    .replaceAll('{{BP_SHA256}}', state.bp_sha256)
  writeKernelFile(file, text, 0o644)
}

/** Validate inputs, scaffold a fresh run bundle atomically, and return initial `RunState`. */
export function initRun({
  runDir,
  bpPath = null,
  inboxDir = null,
  runType,
  language,
  languageSource = null,
  simulationMethod = DEFAULT_SIMULATION_METHOD,
  question = 'TBD in H0.',
}: InitRunOptions): RunState {
  const dir = path.resolve(runDir)
  const usingBp = typeof bpPath === 'string' && bpPath.trim() !== ''
  const usingInbox = typeof inboxDir === 'string' && inboxDir.trim() !== ''
  if (usingBp && usingInbox) throw new Error('initRun accepts either bpPath or inboxDir, not both')
  if (!usingBp && !usingInbox) throw new Error('initRun requires either bpPath or inboxDir')
  const resolvedInbox = usingInbox ? assertContainedInbox(path.dirname(path.dirname(dir)), inboxDir) : null
  const bp = resolvedInbox ? path.join(resolvedInbox, 'BP.md') : path.resolve(bpPath ?? '')
  // Validate every input before the first write: a usage typo must not leave a
  // half-initialized directory that refuses a retry.
  if (!(RUN_TYPES as readonly string[]).includes(runType)) {
    throw new Error(`invalid run type: ${runType}; expected ${RUN_TYPES.join('|')}`)
  }
  // The caller normally resolves the language (flag > recorded interface locale
  // > default); a direct caller that passes none gets the documented default.
  const delivery = language === undefined
    ? { language: DEFAULT_LANGUAGE, source: 'default' }
    : { language: assertLanguage(language), source: languageSource ?? 'explicit' }
  const methodSpec = getSharedSimulationMethod(simulationMethod)
  if (typeof question !== 'string' || question.trim() === '' || /[\r\n]/.test(question)) {
    throw new Error('question must be a non-empty single line')
  }
  if (!statOrNull(bp)?.isFile()) throw new Error(`BP not found: ${bp}`)
  assertCaseRoot(dir)
  if (!isDirEmpty(dir)) throw new Error(`run directory is not empty: ${dir}`)
  const bpText = assertSafeTextBpBuffer(readKernelBytes(bp), path.basename(bp))
  const bpSha = sha256(bpText)
  // Pre-validate question syntax against the RUN.md template before creating runs/.
  validateRunMdQuestion(question, runType)
  const parent = path.dirname(dir)
  ensurePrivateDir(parent, 0o755)
  // Stage the whole bundle next to the target, then rename once. A failure in
  // the middle leaves no run-shaped residue.
  const staging = createStagingDir(parent, `.${path.basename(dir)}.init-`)
  try {
    copyKernelTree(templateDir(), staging)
    for (const name of ['AGENTS.md', 'NODES.md', 'method-library.md', 'question-patterns.md']) {
      copyKernelFile(path.join(packRoot(), 'scaffold', name), path.join(staging, name))
    }
    // Empty phase dirs are not artifacts, but they keep the skill's write path
    // simple. The real files are created by the agent at the phase.
    for (const rel of [
      'basis', 'scenarios', 'assessment', 'research', 'work', 'panel/verdicts',
      'pev/a', 'candidates', 'deliverables', 'decisions', 'human', 'logs',
      'reference', 'frame', 'input',
    ]) {
      ensurePrivateDir(path.join(staging, rel), 0o755)
    }
    writeRunCli(staging)
    writeKernelFile(path.join(staging, 'input/BP.md'), bpText, 0o644)
    if (resolvedInbox) copyInboxMaterials(resolvedInbox, staging)

    const state = newState({
      runId: path.basename(dir),
      runType,
      language: delivery.language,
      simulationMethod: methodSpec.id,
      bpSha256: bpSha,
      createdWith: `dsh-bizsim-pack@${packVersion()}`,
    })
    writeStateAtomic(staging, state)
    writeBpSource(staging, state, resolvedInbox ? readInboxSourceName(resolvedInbox) : bp)
    writeRunMd(staging, state, question)
    writeRunRecord(staging, state)
    writeCurrent(staging, state)
    appendCheckLog(
      staging,
      'init',
      true,
      `run_type=${runType} bp_sha256=${bpSha} language=${delivery.language} language_source=${delivery.source}`,
    )

    const dirStat = lstatOrNull(dir)
    if (dirStat) {
      if (listDirNames(dir).length > 0) throw new Error(`run directory is not empty: ${dir}`)
      removeDirIfEmpty(dir)
    }
    renameKernelPath(staging, dir)
    if (resolvedInbox) removePathForce(resolvedInbox, { recursive: true })
    return state
  } catch (error) {
    removePathForce(staging, { recursive: true })
    throw error
  }
}
