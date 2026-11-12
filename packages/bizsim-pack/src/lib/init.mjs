import fs from 'node:fs';
import path from 'node:path';
import { appendCheckLog } from './ledger.mjs';
import { assertCaseRoot, packRoot, templateDir } from './paths.mjs';
import { DEFAULT_LANGUAGE, RUN_TYPES, assertLanguage, newState, sha256, writeCurrent, writeStateAtomic } from './state.mjs';

function isDirEmpty(dir) {
  if (!fs.existsSync(dir)) return true;
  return fs.readdirSync(dir).length === 0;
}

/** Create a run-local `bin/bsim` resolver so a moved case is self-sufficient. */
function writeRunCli(runDir) {
  const binDir = path.join(runDir, 'bin');
  fs.mkdirSync(binDir, { recursive: true });
  const wrapper = path.join(binDir, 'bsim');
  const script = `#!/usr/bin/env sh
set -eu
# The cross-platform resolver (bin/bsim.mjs, used by bsim.cmd) keeps this order:
# BSIM_PACK, then PATH, then the repository fallback. --which names the branch.
which_branch() {
  echo "bsim: branch=$1 cli=$2"
  exit 0
}
is_which=no
[ "\${1:-}" = "--which" ] && is_which=yes
# BSIM_PACK may name a checkout; otherwise discover the pack installed in a
# profile under this DSH home. The branch name stays BSIM_PACK.
if [ -z "\${BSIM_PACK:-}" ] && [ -n "\${DSH_HOME:-}" ]; then
  for candidate in "\$DSH_HOME/profiles/bizsim/node_modules/dsh-bizsim-pack" "\$DSH_HOME"/profiles/*/node_modules/dsh-bizsim-pack; do
    if [ -f "\$candidate/scripts/bsim/cli.mjs" ]; then BSIM_PACK="\$candidate"; break; fi
  done
fi
if [ -n "\${BSIM_PACK:-}" ]; then
  cli="\$BSIM_PACK/scripts/bsim/cli.mjs"
  if [ -f "\$cli" ]; then
    [ "\$is_which" = yes ] && which_branch BSIM_PACK "\$cli"
    exec node "\$cli" "\$@"
  fi
  echo "bsim: BSIM_PACK points at \$BSIM_PACK, but scripts/bsim/cli.mjs is missing" >&2
  exit 127
fi
here=\$(CDPATH= cd "\$(dirname "\$0")" && pwd)
self="\$here/\$(basename "\$0")"
old_ifs=\$IFS
IFS=:
for dir in \$PATH; do
  [ -n "\$dir" ] || dir=.
  candidate="\$dir/bsim"
  [ -x "\$candidate" ] || continue
  candidate_abs=\$(CDPATH= cd "\$dir" 2>/dev/null && pwd)/bsim
  if [ "\$candidate_abs" = "\$self" ]; then
    continue
  fi
  # Another case's bin is a resolver too; chaining two of them can cycle.
  case_root=\$(CDPATH= cd "\$dir/.." 2>/dev/null && pwd)
  if [ -f "\$case_root/state.json" ] && [ -f "\$dir/bsim.mjs" ]; then
    continue
  fi
  IFS=\$old_ifs
  [ "\$is_which" = yes ] && which_branch PATH "\$candidate_abs"
  exec "\$candidate" "\$@"
done
IFS=\$old_ifs
pack=\$(CDPATH= cd "\$here/../../.." 2>/dev/null && pwd)/packages/bizsim-pack
if [ -f "\$pack/scripts/bsim/cli.mjs" ]; then
  [ "\$is_which" = yes ] && which_branch REPO_FALLBACK "\$pack/scripts/bsim/cli.mjs"
  exec node "\$pack/scripts/bsim/cli.mjs" "\$@"
fi
echo "bsim: no pack found; set BSIM_PACK, install the pack into a profile under DSH_HOME, or put bsim on PATH" >&2
exit 127
`;
  fs.writeFileSync(wrapper, script, 'utf8');
  fs.chmodSync(wrapper, 0o755);
}

/** The pack version stamped into a new run's write-once record. */
function packVersion() {
  return JSON.parse(fs.readFileSync(path.join(packRoot(), 'package.json'), 'utf8')).version;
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
  fs.writeFileSync(path.join(runDir, 'input/BP.source.json'), `${JSON.stringify(note, null, 2)}\n`, 'utf8');
}

export function initRun({ runDir, bpPath, runType, language, languageSource = null, question = 'TBD in H0.' }) {
  const dir = path.resolve(runDir);
  const bp = path.resolve(bpPath);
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
  if (!fs.existsSync(bp) || !fs.statSync(bp).isFile()) {
    throw new Error(`BP not found: ${bp}`);
  }
  assertCaseRoot(dir);
  if (!isDirEmpty(dir)) {
    throw new Error(`run directory is not empty: ${dir}`);
  }
  const bpText = fs.readFileSync(bp, 'utf8');
  const bpSha = sha256(bpText);
  const parent = path.dirname(dir);
  fs.mkdirSync(parent, { recursive: true });
  // Stage the whole bundle next to the target, then rename once. A failure in
  // the middle leaves no run-shaped residue.
  const staging = fs.mkdtempSync(path.join(parent, `.${path.basename(dir)}.init-`));
  try {
    fs.cpSync(templateDir(), staging, { recursive: true, force: false });
    for (const name of ['AGENTS.md', 'NODES.md', 'method-library.md', 'question-patterns.md']) {
      fs.copyFileSync(path.join(packRoot(), 'scaffold', name), path.join(staging, name));
    }
    // Empty phase dirs are not artifacts, but they keep the skill's write path
    // simple. The real files are created by the agent at the phase.
    for (const rel of [
      'basis', 'scenarios', 'assessment', 'research', 'work', 'panel/verdicts',
      'pev/a', 'candidates', 'deliverables', 'decisions', 'human', 'logs',
      'reference', 'frame', 'input',
    ]) {
      fs.mkdirSync(path.join(staging, rel), { recursive: true });
    }
    writeRunCli(staging);
    fs.writeFileSync(path.join(staging, 'input/BP.md'), bpText, 'utf8');

    const state = newState({
      runId: path.basename(dir),
      runType,
      language: delivery.language,
      bpSha256: bpSha,
      createdWith: `dsh-bizsim-pack@${packVersion()}`,
    });
    writeStateAtomic(staging, state);
    writeBpSource(staging, state, bp);
    writeRunMd(staging, state, question);
    writeRunRecord(staging, state);
    writeCurrent(staging, state);
    appendCheckLog(
      staging,
      'init',
      true,
      `run_type=${runType} bp_sha256=${bpSha} language=${delivery.language} language_source=${delivery.source}`,
    );

    if (fs.existsSync(dir)) {
      if (fs.readdirSync(dir).length > 0) throw new Error(`run directory is not empty: ${dir}`);
      fs.rmdirSync(dir);
    }
    fs.renameSync(staging, dir);
    return state;
  } catch (error) {
    fs.rmSync(staging, { recursive: true, force: true });
    throw error;
  }
}

export function writeRunMd(runDir, state, question = 'TBD in H0.') {
  const file = path.join(runDir, 'RUN.md');
  const template = fs.readFileSync(file, 'utf8');
  const text = template
    .replaceAll('{{RUN_ID}}', state.run_id)
    .replaceAll('{{RUN_TYPE}}', state.run_type)
    .replaceAll('{{CREATED_AT}}', state.created_at)
    .replaceAll('{{BP_SHA256}}', state.bp_sha256)
    .replaceAll('{{DECISION_QUESTION}}', question);
  fs.writeFileSync(file, text, 'utf8');
}

/** Fill the write-once identity template once; no command rewrites it later. */
export function writeRunRecord(runDir, state) {
  const file = path.join(runDir, 'RUN_RECORD.md');
  const template = fs.readFileSync(file, 'utf8');
  const text = template
    .replaceAll('{{RUN_ID}}', state.run_id)
    .replaceAll('{{RUN_SCHEMA_VERSION}}', String(state.run_schema_version))
    .replaceAll('{{CREATED_WITH}}', state.created_with)
    .replaceAll('{{AGENT_PACK_NAME}}', state.agent_pack.name)
    .replaceAll('{{AGENT_PACK_VERSION}}', state.agent_pack.version)
    .replaceAll('{{AGENT_PACK_DIGEST}}', state.agent_pack.digest)
    .replaceAll('{{AGENT_PACK_BEHAVIOR_DIGEST}}', state.agent_pack.behaviorDigest ?? '')
    .replaceAll('{{AGENT_PACK_ASSETS_DIGEST}}', state.agent_pack.assetsDigest ?? '')
    .replaceAll('{{CREATED_AT}}', state.created_at)
    .replaceAll('{{RUN_TYPE}}', state.run_type)
    .replaceAll('{{BP_SHA256}}', state.bp_sha256);
  fs.writeFileSync(file, text, 'utf8');
}
