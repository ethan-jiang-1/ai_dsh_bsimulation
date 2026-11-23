import fs from 'node:fs';
import path from 'node:path';
import { statusOf, validateFlags } from '../args.mjs';
import { describeSchemaRange, isSupportedSchema } from '../../../src/lib/compat.mjs';
import { appendCheckLog } from '../../../src/lib/ledger.mjs';
import { readQuestion } from '../../../src/lib/navigation.mjs';
import { packIdentity } from '../../../src/lib/pack-id.mjs';
import { assertCaseTarget, assertRealPath, assertRunSetChild, insidePath, templateDir } from '../../../src/lib/paths.mjs';
import { writeRunMd, writeRunRecord } from '../../../src/lib/init.mjs';
import { nowIso, readState, writeCurrent, writeStateAtomic } from '../../../src/lib/state.mjs';

const SKIP = new Set(['state.json', 'RUN.md', 'RUN_RECORD.md', 'CURRENT.md', '.bsim.lock']);

function copyTree(source, target) {
  // bizsim-lint-allow no-raw-case-fs: staging tree copy before Change 2/3 withCaseMove
  fs.mkdirSync(target, { recursive: true });
  // bizsim-lint-allow no-raw-case-fs: staging tree copy before Change 2/3 withCaseMove
  for (const entry of fs.readdirSync(source, { withFileTypes: true })) {
    if (SKIP.has(entry.name) || entry.name.endsWith('.tmp')) continue;
    const from = path.join(source, entry.name);
    const to = path.join(target, entry.name);
    if (entry.isSymbolicLink()) {
      refuse(`the source contains a symlink (${path.relative(source, from)}); replace it with a regular file and retry`);
    } else if (entry.isDirectory()) {
      copyTree(from, to);
    } else if (entry.isFile()) {
      // bizsim-lint-allow no-raw-case-fs: staging tree copy before Change 2/3 withCaseMove
      fs.copyFileSync(from, to);
    }
  }
}

function refuse(message) {
  throw new Error(`cannot migrate case: ${message}`);
}

/** Copy a case forward to a new directory and a new identity; never edit the source. */
export const migrateCase = {
  usage: 'bsim migrate-case <oldRunDir> <newRunDir>',
  positionalMax: 2,
  flags: {},
  run({ positional, flags }) {
    validateFlags(flags, migrateCase.flags);
    if (!positional[1] || !positional[2]) throw new Error('usage: bsim migrate-case <oldRunDir> <newRunDir>');
    const source = path.resolve(positional[1]);
    const target = path.resolve(positional[2]);
    // bizsim-lint-allow no-raw-case-fs: source dir check before Change 2/3 withCaseMove
    if (!fs.existsSync(source) || !fs.statSync(source).isDirectory()) refuse(`source ${source} is not a directory`);
    if (insidePath(source, target)) refuse('the target is inside the source');
    if (insidePath(target, source)) refuse('the source is inside the target');
    assertCaseTarget(target);
    assertRunSetChild(target);
    // The target names <workspace>/runs/<case>: judge all three components, so a
    // symlinked workspace or runs directory cannot relocate the copy.
    const workspace = path.dirname(path.dirname(target));
    assertRealPath(path.dirname(workspace), target, { label: 'migrate target' });
    let targetStat = null;
    try {
      // bizsim-lint-allow no-raw-case-fs: empty target precheck before Change 2/3 withCaseMove
      targetStat = fs.lstatSync(target);
    } catch {
      targetStat = null;
    }
    if (targetStat) {
      if (!targetStat.isDirectory()) refuse(`target ${target} is not a directory`);
      // bizsim-lint-allow no-raw-case-fs: empty target precheck before Change 2/3 withCaseMove
      if (fs.readdirSync(target).length > 0) refuse(`target ${target} is not empty`);
    }
    const state = readState(source);
    if (!isSupportedSchema(state.run_schema_version)) {
      refuse(`source schema v${state.run_schema_version} is outside this pack's supported range ${describeSchemaRange()}`);
    }
    const current = packIdentity();
    const parent = path.dirname(target);
    // bizsim-lint-allow no-raw-case-fs: staging dir creation before Change 2/3 withCaseMove
    fs.mkdirSync(parent, { recursive: true });
    // bizsim-lint-allow no-raw-case-fs: staging dir creation before Change 2/3 withCaseMove
    const staging = fs.mkdtempSync(path.join(parent, `.${path.basename(target)}.migrate-`));
    try {
      copyTree(source, staging);
      // A migrated case keeps the old absolute path as its migration source;
      // publish uses that record instead of a basename suffix.
      // bizsim-lint-allow no-raw-case-fs: migration metadata dir inside isolated staging
      fs.mkdirSync(path.join(staging, 'logs'), { recursive: true });
      // bizsim-lint-allow no-raw-case-fs: migration metadata file inside isolated staging
      fs.writeFileSync(
        path.join(staging, 'logs/migration.json'),
        `${JSON.stringify({ schema: 1, migrated_from: source, migrated_at: new Date().toISOString() }, null, 2)}\n`,
        { encoding: 'utf8', mode: 0o600 },
      );
      for (const name of ['RUN.md', 'RUN_RECORD.md']) {
        // bizsim-lint-allow no-raw-case-fs: copies run-record template into isolated staging
        fs.copyFileSync(path.join(templateDir(), name), path.join(staging, name));
      }
      const at = nowIso();
      const next = {
        ...state,
        run_id: path.basename(target),
        run_schema_version: state.run_schema_version,
        created_with: `${current.name}@${current.version}`,
        agent_pack: current,
        pack_accept: null,
        migrated_from: {
          run_id: state.run_id,
          schema: state.run_schema_version ?? null,
          digest: state.agent_pack?.digest ?? null,
          session_id: state.session_id ?? null,
          at,
        },
        session_id: null,
        created_at: at,
        updated_at: at,
        revision: state.revision + 1,
      };
      writeStateAtomic(staging, next);
      writeRunMd(staging, next, readQuestion(source));
      writeRunRecord(staging, next);
      writeCurrent(staging, next);
      appendCheckLog(staging, 'migrate', true, `source=${state.run_id} schema=${state.run_schema_version ?? 'legacy'} pack=${current.version}`);
      if (targetStat) {
        // bizsim-lint-allow no-raw-case-fs: atomic commit of verified staging dir before Change 2/3 withCaseMove
        fs.rmdirSync(target);
      }
      // bizsim-lint-allow no-raw-case-fs: atomic commit of verified staging dir before Change 2/3 withCaseMove
      fs.renameSync(staging, target);
      process.stdout.write(`${JSON.stringify(statusOf(next), null, 2)}\n`);
      return 0;
    } catch (error) {
      // bizsim-lint-allow no-raw-case-fs: removes staging directory on migrate failure
      fs.rmSync(staging, { recursive: true, force: true });
      throw error;
    }
  },
};
