import fs from 'node:fs';
import path from 'node:path';
import { appendCheckLog } from './ledger.mjs';
import { packIdentity } from './pack-id.mjs';
import { assertCaseRoot, packRoot, templateDir } from './paths.mjs';
import { DEFAULT_LANGUAGE, RUN_TYPES, assertLanguage, newState, sha256, writeCurrent, writeStateAtomic } from './state.mjs';
import { assertStructuralClean, parseDocument, startsAsBlockStructure } from './document.mjs';
import { sectionBody } from './md.mjs';
import { parseJsonObject } from './read.mjs';
import { assertContainedInbox, assertSafeTextBpBuffer } from './ingest.mjs';

function isDirEmpty(dir) {
  // bizsim-lint-allow no-raw-case-fs: pre-checks whether new run target directory is empty
  if (!fs.existsSync(dir)) return true;
  // bizsim-lint-allow no-raw-case-fs: pre-checks whether new run target directory is empty
  return fs.readdirSync(dir).length === 0;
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
`;

let cachedRunCliMjs = null;
/** Expected content of `bin/bsim.mjs` generated from `scaffold/templates/run/bin/bsim.mjs`. */
export function expectedRunCliMjs() {
  if (cachedRunCliMjs === null) {
    // bizsim-lint-allow no-raw-case-fs: reads read-only pack scaffold template
    cachedRunCliMjs = fs.readFileSync(path.join(templateDir(), 'bin/bsim.mjs'), 'utf8');
  }
  return cachedRunCliMjs;
}

export function writeRunCli(runDir) {
  const binDir = path.join(runDir, 'bin');
  // bizsim-lint-allow no-raw-case-fs: creates bin/ in isolated init staging dir
  fs.mkdirSync(binDir, { recursive: true });
  const wrapper = path.join(binDir, 'bsim');

  // bizsim-lint-allow no-raw-case-fs: writes bin/bsim launcher inside isolated init staging dir
  fs.writeFileSync(wrapper, RUN_CLI_SCRIPT, 'utf8');
  // bizsim-lint-allow no-raw-case-fs: sets executable mode on bin/bsim inside isolated init staging dir
  fs.chmodSync(wrapper, 0o755);
}

/** The pack version stamped into a new run's write-once record. */
function packVersion() {
  return packIdentity().version;
}

/**
 * A provenance label beside the frozen copy. The digest is the identity; the
 * basename is a human label. A directory component would leak the operator's
 * machine and would be wrong after a move, so it is never written.
 */
function writeBpSource(runDir, state, source) {
  const note = {
    schema: 1,
    name: path.basename(source),
    sha256: state.bp_sha256,
    captured_at: state.created_at,
  };
  // bizsim-lint-allow no-raw-case-fs: writes input/BP.source.json inside isolated init staging dir
  fs.writeFileSync(path.join(runDir, 'input/BP.source.json'), `${JSON.stringify(note, null, 2)}\n`, 'utf8');
}

function copyInboxMaterials(inboxDir, staging) {
  const materialsDir = path.join(staging, 'input/materials');
  // bizsim-lint-allow no-raw-case-fs: creates input/materials inside isolated init staging dir
  fs.mkdirSync(materialsDir, { recursive: true });
  // bizsim-lint-allow no-raw-case-fs: freezes manifest.json into isolated init staging dir
  fs.copyFileSync(path.join(inboxDir, 'manifest.json'), path.join(materialsDir, 'manifest.json'));
  const extractedSrc = path.join(inboxDir, 'extracted');
  // bizsim-lint-allow no-raw-case-fs: checks extracted/ directory inside validated staged inbox
  if (fs.existsSync(extractedSrc) && fs.statSync(extractedSrc).isDirectory()) {
    // bizsim-lint-allow no-raw-case-fs: freezes converted Markdown copies inside isolated init staging dir
    fs.cpSync(extractedSrc, path.join(materialsDir, 'extracted'), { recursive: true, force: false });
  }
}

function readInboxSourceName(inboxDir) {
  try {
    // bizsim-lint-allow no-raw-case-fs: reads validated inbox manifest.json for sourceName provenance
    const raw = fs.readFileSync(path.join(inboxDir, 'manifest.json'), 'utf8');
    const parsed = parseJsonObject(raw, 'manifest.json');
    if (parsed.ok && typeof parsed.value.sourceName === 'string') {
      const cleaned = path.basename(parsed.value.sourceName.trim().replaceAll('\\', '/'));
      if (cleaned !== '' && cleaned !== '.' && cleaned !== '..' && !/[\\/]/.test(cleaned)) {
        return cleaned;
      }
    }
  } catch {
    // Fall back to BP.md basename below.
  }
  return 'BP.md';
}

/**
 * @param {{ runDir: string, bpPath?: string | null, inboxDir?: string | null, runType: string, language?: string, languageSource?: string | null, question?: string }} options
 */
export function initRun({ runDir, bpPath = null, inboxDir = null, runType, language, languageSource = null, question = 'TBD in H0.' }) {
  const dir = path.resolve(runDir);
  const usingBp = typeof bpPath === 'string' && bpPath.trim() !== '';
  const usingInbox = typeof inboxDir === 'string' && inboxDir.trim() !== '';
  if (usingBp && usingInbox) {
    throw new Error('initRun accepts either bpPath or inboxDir, not both');
  }
  if (!usingBp && !usingInbox) {
    throw new Error('initRun requires either bpPath or inboxDir');
  }
  const resolvedInbox = usingInbox
    ? assertContainedInbox(path.dirname(path.dirname(dir)), /** @type {string} */ (inboxDir))
    : null;
  const bp = resolvedInbox ? path.join(resolvedInbox, 'BP.md') : path.resolve(/** @type {string} */ (bpPath));
  // Validate every input before the first write: a usage typo must not leave a
  // half-initialized directory that refuses a retry.
  if (!RUN_TYPES.includes(runType)) {
    throw new Error(`invalid run type: ${runType}; expected ${RUN_TYPES.join('|')}`);
  }
  // The caller normally resolves the language (flag > recorded interface locale
  // > default); a direct caller that passes none gets the documented default.
  const delivery = language === undefined
    ? { language: DEFAULT_LANGUAGE, source: 'default' }
    : { language: assertLanguage(language), source: languageSource ?? 'explicit' };
  if (typeof question !== 'string' || question.trim() === '' || /[\r\n]/.test(question)) {
    throw new Error('question must be a non-empty single line');
  }
  // bizsim-lint-allow no-raw-case-fs: verifies external --bp input file before staging
  if (!fs.existsSync(bp) || !fs.statSync(bp).isFile()) {
    throw new Error(`BP not found: ${bp}`);
  }
  assertCaseRoot(dir);
  if (!isDirEmpty(dir)) {
    throw new Error(`run directory is not empty: ${dir}`);
  }
  // bizsim-lint-allow no-raw-case-fs: reads external --bp or staged inbox BP.md bytes
  const bpText = assertSafeTextBpBuffer(fs.readFileSync(bp), path.basename(bp));
  const bpSha = sha256(bpText);
  // Pre-validate question syntax against the RUN.md template before creating runs/.
  // bizsim-lint-allow no-raw-case-fs: reads shipped scaffold template before creating runs/
  const runMdTemplate = fs.readFileSync(path.join(templateDir(), 'RUN.md'), 'utf8');
  renderValidatedRunMd(
    runMdTemplate,
    {
      run_id: path.basename(dir),
      run_type: runType,
      created_at: '1970-01-01T00:00:00Z',
      bp_sha256: bpSha,
    },
    question,
  );
  const parent = path.dirname(dir);
  // bizsim-lint-allow no-raw-case-fs: creates parent runs/ dir before staging new case
  fs.mkdirSync(parent, { recursive: true });
  // Stage the whole bundle next to the target, then rename once. A failure in
  // the middle leaves no run-shaped residue.
  // bizsim-lint-allow no-raw-case-fs: creates isolated init staging dir before atomic rename
  const staging = fs.mkdtempSync(path.join(parent, `.${path.basename(dir)}.init-`));
  try {
    // bizsim-lint-allow no-raw-case-fs: copies run scaffold template into isolated init staging dir
    fs.cpSync(templateDir(), staging, { recursive: true, force: false });
    for (const name of ['AGENTS.md', 'NODES.md', 'method-library.md', 'question-patterns.md']) {
      // bizsim-lint-allow no-raw-case-fs: copies shipped manual into isolated init staging dir
      fs.copyFileSync(path.join(packRoot(), 'scaffold', name), path.join(staging, name));
    }
    // Empty phase dirs are not artifacts, but they keep the skill's write path
    // simple. The real files are created by the agent at the phase.
    for (const rel of [
      'basis', 'scenarios', 'assessment', 'research', 'work', 'panel/verdicts',
      'pev/a', 'candidates', 'deliverables', 'decisions', 'human', 'logs',
      'reference', 'frame', 'input',
    ]) {
      // bizsim-lint-allow no-raw-case-fs: creates phase dirs inside isolated init staging dir
      fs.mkdirSync(path.join(staging, rel), { recursive: true });
    }
    writeRunCli(staging);
    // bizsim-lint-allow no-raw-case-fs: freezes input/BP.md inside isolated init staging dir
    fs.writeFileSync(path.join(staging, 'input/BP.md'), bpText, 'utf8');
    if (resolvedInbox) copyInboxMaterials(resolvedInbox, staging);

    const state = newState({
      runId: path.basename(dir),
      runType,
      language: delivery.language,
      bpSha256: bpSha,
      createdWith: `dsh-bizsim-pack@${packVersion()}`,
    });
    writeStateAtomic(staging, state);
    writeBpSource(staging, state, resolvedInbox ? readInboxSourceName(resolvedInbox) : bp);
    writeRunMd(staging, state, question);
    writeRunRecord(staging, state);
    writeCurrent(staging, state);
    appendCheckLog(
      staging,
      'init',
      true,
      `run_type=${runType} bp_sha256=${bpSha} language=${delivery.language} language_source=${delivery.source}`,
    );

    let dirStat = null;
    try {
      // bizsim-lint-allow no-raw-case-fs: checks pre-claimed dir before atomic rename
      dirStat = fs.lstatSync(dir);
    } catch {
      dirStat = null;
    }
    if (dirStat) {
      // bizsim-lint-allow no-raw-case-fs: verifies pre-claimed dir is empty before rmdir
      if (fs.readdirSync(dir).length > 0) throw new Error(`run directory is not empty: ${dir}`);
      // bizsim-lint-allow no-raw-case-fs: removes empty pre-claimed dir before atomic rename
      fs.rmdirSync(dir);
    }
    // bizsim-lint-allow no-raw-case-fs: atomic commit of initialized bundle
    fs.renameSync(staging, dir);
    if (resolvedInbox) {
      // bizsim-lint-allow no-raw-case-fs: removes consumed staged inbox after atomic case commit
      fs.rmSync(resolvedInbox, { recursive: true, force: true });
    }
    return state;
  } catch (error) {
    // bizsim-lint-allow no-raw-case-fs: cleans up init staging directory on failure
    fs.rmSync(staging, { recursive: true, force: true });
    throw error;
  }
}

function renderValidatedRunMd(template, state, question = 'TBD in H0.') {
  const text = template
    .replaceAll('{{RUN_ID}}', state.run_id)
    .replaceAll('{{RUN_TYPE}}', state.run_type)
    .replaceAll('{{CREATED_AT}}', state.created_at)
    .replaceAll('{{BP_SHA256}}', state.bp_sha256)
    .replaceAll('{{DECISION_QUESTION}}', question);
  // A question the grammar cannot hold would make RUN.md unreadable the moment H0
  // confirms it; refuse it here, before the case directory is published.
  try {
    assertStructuralClean(parseDocument(text));
  } catch (error) {
    throw new Error(`question cannot be written into RUN.md: ${error.message}`);
  }
  // A question that begins as structure is parsed as something else even when the
  // document stays legal; refuse the shape before the round-trip check.
  if (startsAsBlockStructure(question)) {
    throw new Error(`question would be read as structure: ${JSON.stringify(String(question).slice(0, 40))}`);
  }
  // A legal document can still have swallowed the question: a heading-looking or
  // comment-looking line parses cleanly but empties `## Decision question`.
  const readBack = sectionBody(text, 'Decision question');
  if (readBack === null || readBack.trim() !== String(question).trim()) {
    throw new Error(`question cannot be written into RUN.md: "${String(question).slice(0, 40)}" would not read back from ## Decision question`);
  }
  return text;
}

export function writeRunMd(runDir, state, question = 'TBD in H0.') {
  const file = path.join(runDir, 'RUN.md');
  // bizsim-lint-allow no-raw-case-fs: reads RUN.md template inside staging bundle
  const template = fs.readFileSync(file, 'utf8');
  const text = renderValidatedRunMd(template, state, question);
  // bizsim-lint-allow no-raw-case-fs: writes rendered RUN.md inside staging bundle
  fs.writeFileSync(file, text, 'utf8');
}

/** Fill the write-once identity template once; no command rewrites it later. */
export function writeRunRecord(runDir, state) {
  const file = path.join(runDir, 'RUN_RECORD.md');
  // bizsim-lint-allow no-raw-case-fs: reads RUN_RECORD.md template inside staging bundle
  const template = fs.readFileSync(file, 'utf8');
  const text = template
    .replaceAll('{{RUN_ID}}', state.run_id)
    .replaceAll('{{RUN_SCHEMA_VERSION}}', Number.isInteger(state.run_schema_version) ? String(state.run_schema_version) : 'legacy')
    .replaceAll('{{CREATED_WITH}}', state.created_with)
    .replaceAll('{{AGENT_PACK_NAME}}', state.agent_pack.name)
    .replaceAll('{{AGENT_PACK_VERSION}}', state.agent_pack.version)
    .replaceAll('{{AGENT_PACK_DIGEST}}', state.agent_pack.digest)
    .replaceAll('{{AGENT_PACK_BEHAVIOR_DIGEST}}', state.agent_pack.behaviorDigest ?? '')
    .replaceAll('{{AGENT_PACK_ASSETS_DIGEST}}', state.agent_pack.assetsDigest ?? '')
    .replaceAll('{{CREATED_AT}}', state.created_at)
    .replaceAll('{{RUN_TYPE}}', state.run_type)
    .replaceAll('{{BP_SHA256}}', state.bp_sha256);
  // bizsim-lint-allow no-raw-case-fs: writes rendered RUN_RECORD.md inside staging bundle
  fs.writeFileSync(file, text, 'utf8');
}
