import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

import { BP, tempDir, write } from '../helpers/paths.mjs';
import { hooksRuntime, settle } from '../helpers/client-hooks.mjs';

import { calc } from '../../packages/bizsim-pack/scripts/bsim/commands/calc.mjs';
import { doctor } from '../../packages/bizsim-pack/scripts/bsim/commands/doctor.mjs';
import { removeSetup, writeSetup } from '../../packages/bizsim-pack/scripts/bsim/env.mjs';
import { readCases } from '../../packages/bizsim-pack/src/cockpit/cases.mjs';
import { installPresentReceipts } from '../../packages/bizsim-pack/src/host/receipts.mjs';
import { installSessionLink } from '../../packages/bizsim-pack/src/host/session-link.mjs';
import {
  enterSession,
  resolveRunForSession,
  resolveStartupWorkspace,
  retirePriorViewers,
  sessionOwnerOf,
} from '../../packages/bizsim-pack/src/host/workspace.mjs';
import { REGION_END, REGION_START } from '../../packages/bizsim-pack/src/lib/brief-core.mjs';
import { writeBrief } from '../../packages/bizsim-pack/src/lib/brief-render.mjs';
import { runWithNewCaseReservation, writeRunSetMarker } from '../../packages/bizsim-pack/src/lib/case-create.mjs';
import { basisDigest } from '../../packages/bizsim-pack/src/lib/digest.mjs';
import { scanFences } from '../../packages/bizsim-pack/src/lib/document.mjs';
import { checkBrief } from '../../packages/bizsim-pack/src/lib/gates/brief.mjs';
import { checkFinal } from '../../packages/bizsim-pack/src/lib/gates/final.mjs';
import { checkScenario } from '../../packages/bizsim-pack/src/lib/gates/scenario.mjs';
import { initRun } from '../../packages/bizsim-pack/src/lib/init.mjs';
import { appendDecision, appendFeedback, pendingBlockRequest } from '../../packages/bizsim-pack/src/lib/ledger.mjs';
import { caseRelativePath, findCaseRootForFile, findPresentReceipt } from '../../packages/bizsim-pack/src/lib/present-receipt.mjs';
import { publishRun } from '../../packages/bizsim-pack/src/lib/publish.mjs';
import { caseFiles } from '../../packages/bizsim-pack/src/lib/read.mjs';
import { readRunSettingsResult, validateRunSettingsInput } from '../../packages/bizsim-pack/src/lib/run-settings.mjs';
import { listChildSubagents, readSessionHeader } from '../../packages/bizsim-pack/src/lib/session-log.mjs';
import { appendContained, rotateRunIterationDirs } from '../../packages/bizsim-pack/src/lib/write.mjs';

import { setReact } from '../../packages/bizsim-pack/src/client/react.mjs';
import {
  DshDisclosureRow,
  DshHoverCard,
  DshHoverCardGroup,
  DshInput,
  DshMenuSurface,
  DshPathLabel,
  DshSegmentedControl,
  DshSegmentedTabs,
  DshTextShimmer,
  DshTooltip,
  dshWriteClipboard,
  openCaseDocument,
  setDshPrimitives,
  usePopoverDismiss,
} from '../../packages/bizsim-pack/src/client/dsh-primitives.mjs';
import { cachedStudioVerdicts, useStudio } from '../../packages/bizsim-pack/src/client/studio-store.mjs';
import { apply as applyRegistration } from '../../packages/bizsim-pack/src/client/registration.mjs';
import { resetStore, subscribe } from '../../packages/bizsim-pack/src/client/store.mjs';
import { chooseProject, createNewCase } from '../../packages/bizsim-pack/src/client/surfaces/actions.mjs';
import { CaseProgressDock, DeliverableTurnCard } from '../../packages/bizsim-pack/src/client/surfaces/ambient.mjs';

const nonRoot = typeof process.getuid === 'function' ? process.getuid() !== 0 : true;

function makeCase(root, slug = 'demo', runType = 'quick_review') {
  const ws = path.join(root, `ws-${slug}`);
  const runDir = path.join(ws, 'runs', `case-${slug}`);
  fs.mkdirSync(path.join(ws, 'runs'), { recursive: true });
  writeRunSetMarker(path.join(ws, 'runs'));
  initRun({ runDir, bpPath: BP, runType });
  return { ws, runDir };
}

test('calc, digest, document, brief, final, ledger, and read defensive branches reject malformed case artifacts', () => {
  const root = tempDir('bsim-def-host-');
  const { runDir } = makeCase(root, 'calc');

  write(runDir, 'scenarios/model.json', JSON.stringify({ derived: [] }));
  fs.rmSync(path.join(runDir, 'basis/basis.json'), { force: true });
  assert.throws(
    () => calc.run({ positional: ['calc', runDir], flags: {} }),
    /basis\/basis\.json is missing/,
  );
  write(runDir, 'basis/BASIS.md', '# Basis\n\n## Sources\n\n| id | title |\n|---|---|\n');
  assert.throws(() => basisDigest(runDir), /basis\/basis\.json is missing/);

  write(runDir, 'basis/basis.json', JSON.stringify({ items: [] }));
  write(runDir, 'basis/sources.json', JSON.stringify({ sources: 'not-array' }));
  assert.throws(() => basisDigest(runDir), /sources must be an array/);
  write(runDir, 'basis/sources.json', JSON.stringify({ sources: ['not-object'] }));
  assert.throws(() => basisDigest(runDir), /source entry must be a JSON object/);

  const fenceRes = scanFences(['```', 'inside unclosed fence']);
  assert.equal(fenceRes.issues.length, 1);

  const files = caseFiles(runDir);
  assert.equal(files.path('state.json'), path.join(runDir, 'state.json'));
  assert.ok(Array.isArray(files.dirents('basis')));

  const { runDir: legacyDir } = makeCase(root, 'legacy');
  const legacyState = JSON.parse(fs.readFileSync(path.join(legacyDir, 'state.json'), 'utf8'));
  legacyState.run_schema_version = 4;
  fs.writeFileSync(path.join(legacyDir, 'state.json'), JSON.stringify(legacyState));
  const briefLegacy = checkBrief(legacyDir);
  assert.equal(briefLegacy.ok, true);
  assert.equal(briefLegacy.legacy, true);

  write(legacyDir, 'deliverables/FINAL.md', '# Final\n\n## Core conclusion\n\nDone (DEC-001).\n\n## Open gaps\n\n- Gap 1\n');
  const finalLegacy = checkFinal(legacyDir);
  assert.equal(finalLegacy.ok, false);
  assert.ok(finalLegacy.errors.some((err) => err.includes('Evidence map')));

  write(legacyDir, 'deliverables/FINAL.md', '# Final\n\n## Evidence map\n\nno citation tokens here\n\n## Open gaps\n\n- Gap 1\n');
  const finalEmptyMap = checkFinal(legacyDir);
  assert.equal(finalEmptyMap.ok, false);
  assert.ok(finalEmptyMap.errors.some((err) => err.includes('FINAL Evidence map is empty')));

  const { runDir: v9MissingBrief } = makeCase(root, 'v9-missing-brief');
  fs.rmSync(path.join(v9MissingBrief, 'assessment/DECISION.json'), { force: true });
  write(v9MissingBrief, 'deliverables/FINAL.md', [
    '# Final',
    '',
    REGION_START,
    '## Decision brief',
    '',
    'Summary.',
    REGION_END,
    '',
    '## Open gaps',
    '',
    '- Gap 1',
    '',
  ].join('\n'));
  const finalNoBrief = checkFinal(v9MissingBrief);
  assert.equal(finalNoBrief.ok, false);
  assert.ok(finalNoBrief.errors.some((err) => err.includes('FINAL brief digest cannot be checked')));

  fs.writeFileSync(path.join(legacyDir, 'state.json'), '{corrupt-state');
  const finalCorruptState = checkFinal(legacyDir);
  assert.equal(finalCorruptState.ok, false);
  assert.ok(finalCorruptState.errors.some((err) => err.startsWith('state:')));

  const { runDir: symlinkBriefDir } = makeCase(root, 'symbrief');
  fs.rmSync(path.join(symlinkBriefDir, 'assessment'), { recursive: true, force: true });
  fs.symlinkSync(root, path.join(symlinkBriefDir, 'assessment'));
  const symBriefRes = checkBrief(symlinkBriefDir);
  assert.equal(symBriefRes.ok, false);

  const { runDir: feedbackDir } = makeCase(root, 'feedback');
  fs.rmSync(path.join(feedbackDir, 'human/FEEDBACK.md'), { force: true });
  appendFeedback(feedbackDir, { text: 'recreate missing feedback ledger' });
  appendDecision(feedbackDir, { type: 'block_disposition', option: 'block', note: 'first block' });
  assert.throws(
    () => appendDecision(feedbackDir, { type: 'block_disposition', option: 'block', note: 'second block' }),
    /already blocked/,
  );
  fs.rmSync(path.join(feedbackDir, 'human/FEEDBACK.md'), { force: true });
  fs.mkdirSync(path.join(feedbackDir, 'human/FEEDBACK.md'), { recursive: true });
  const problems = [];
  assert.equal(pendingBlockRequest(feedbackDir, problems), null);
  assert.ok(problems.some((msg) => msg.includes('human/FEEDBACK.md is a directory')));

  const { runDir: setDir } = makeCase(root, 'cmp-set', 'decision_review');
  const setStateFile = path.join(setDir, 'state.json');
  const setState = JSON.parse(fs.readFileSync(setStateFile, 'utf8'));
  setState.phase = 'reviewed';
  setState.active_candidate = null;
  fs.writeFileSync(setStateFile, `${JSON.stringify(setState, null, 2)}\n`);
  for (const id of ['C1', 'C2']) write(setDir, `candidates/${id}/PLAN.md`, `# ${id}\n`);
  appendDecision(setDir, { type: 'candidate_selection', option: 'select', candidates: 'C1,C2', owner: 'human' });
  const setState2 = JSON.parse(fs.readFileSync(setStateFile, 'utf8'));
  setState2.phase = 'validated';
  setState2.active_candidate = null;
  fs.writeFileSync(setStateFile, `${JSON.stringify(setState2, null, 2)}\n`);
  assert.throws(
    () => appendDecision(setDir, { type: 'candidate_disposition', option: 'adopt', candidate: 'none', owner: 'human' }),
    /confirmed set requires --candidate/,
  );
  assert.throws(
    () => appendDecision(setDir, { type: 'candidate_disposition', option: 'adopt', candidate: 'C9', owner: 'human' }),
    /not in the confirmed set/,
  );
});

test('env, doctor, case-create, present-receipt, publish, run-settings, session-log, and write guard filesystem boundaries', async () => {
  const root = tempDir('bsim-def-fs-');

  // env.mjs
  const home = path.join(root, 'home');
  fs.mkdirSync(home, { recursive: true });
  assert.throws(() => writeSetup(home, null), /writeSetup needs a record with a profile/);

  const symHome = path.join(root, 'sym-home');
  fs.mkdirSync(symHome, { recursive: true });
  fs.symlinkSync(home, path.join(symHome, 'bizsim'));
  assert.throws(() => writeSetup(symHome, { profile: 'bizsim' }), /symbolic link/);

  write(home, 'bizsim/setup.json', JSON.stringify({
    schema: 1,
    home,
    profile: 'bizsim',
    installSpec: 'dsh-bizsim-pack@0.5.6',
    port: 13080,
    pack: { name: 'dsh-bizsim-pack', version: '0.5.6', digest: '0'.repeat(64) },
  }));
  assert.deepEqual(removeSetup(home, 'other').removed, []);
  assert.deepEqual(removeSetup(home, 'bizsim').removed, ['bizsim']);

  // doctor.mjs writableParent ancestor climb
  const docWs = path.join(root, 'ro-parent', 'project');
  fs.mkdirSync(docWs, { recursive: true });
  if (nonRoot) fs.chmodSync(docWs, 0o500);
  let out = '';
  const origWrite = process.stdout.write;
  process.stdout.write = (chunk) => { out += String(chunk); return true; };
  try {
    await doctor.run({
      positional: ['doctor'],
      flags: { home, profile: 'bizsim', workspace: docWs, 'no-port': true, json: true },
    });
  } finally {
    process.stdout.write = origWrite;
    if (nonRoot) fs.chmodSync(docWs, 0o700);
  }
  assert.ok(out.includes('"run-set"'));

  // case-create.mjs
  const runsRoot = path.join(root, 'create-runs');
  fs.mkdirSync(runsRoot, { recursive: true });
  fs.symlinkSync(path.join(root, 'nowhere'), path.join(runsRoot, '.new-dangling.claim'));
  const created = runWithNewCaseReservation(runsRoot, 'dangling', '# BP\n', ({ runDir }) => {
    fs.writeFileSync(path.join(runDir, 'ok.txt'), 'ok');
  });
  assert.equal(fs.existsSync(path.join(created, 'ok.txt')), true);

  fs.mkdirSync(path.join(runsRoot, '.new-dirclaim.claim'));
  assert.throws(
    () => runWithNewCaseReservation(runsRoot, 'dirclaim', '# BP\n', () => {}),
    /EISDIR/,
  );
  if (nonRoot) {
    const roRuns = path.join(root, 'ro-runs');
    fs.mkdirSync(roRuns, { recursive: true, mode: 0o500 });
    try {
      assert.throws(() => writeRunSetMarker(roRuns), /EACCES|EPERM/);
    } finally {
      fs.chmodSync(roRuns, 0o700);
    }
  }

  // cockpit/cases.mjs degrades escaping assessment/DECISIONS.md cleanly via brief-readiness (BUG-382)
  const { ws: badCasesWs, runDir: badCaseDir } = makeCase(root, 'badready');
  write(badCaseDir, 'assessment/DECISION.json', '{}');
  fs.rmSync(path.join(badCaseDir, 'assessment/DECISIONS.md'), { force: true });
  fs.symlinkSync(BP, path.join(badCaseDir, 'assessment/DECISIONS.md'));
  const casesRows = readCases([badCasesWs]);
  assert.equal(casesRows[0].runs[0].ready, 'not_ready');

  // present-receipt.mjs
  assert.throws(() => caseRelativePath(null, '/x'), /TypeError|path/i);
  const symRecordCase = path.join(root, 'sym-record-case');
  fs.mkdirSync(path.join(symRecordCase, 'sub'), { recursive: true });
  fs.symlinkSync(BP, path.join(symRecordCase, 'RUN_RECORD.md'));
  assert.equal(findCaseRootForFile(path.join(symRecordCase, 'sub', 'x.md')), null);

  const { runDir: escReceiptDir } = makeCase(root, 'escreceipt');
  write(escReceiptDir, 'deliverables/FINAL.md', '# Final\n');
  fs.symlinkSync(BP, path.join(escReceiptDir, 'deliverables/escape.md'));
  write(
    escReceiptDir,
    'logs/present.jsonl',
    `${JSON.stringify({ schema: 1, session_id: 'session-esc-1', seq: 1, path: 'deliverables/escape.md' })}\n`,
  );
  assert.equal(findPresentReceipt(escReceiptDir, 'session-esc-1', 'deliverables/FINAL.md'), null);

  // publish.mjs
  const { runDir: pubSymDir } = makeCase(root, 'pubsym');
  const pubState = JSON.parse(fs.readFileSync(path.join(pubSymDir, 'state.json'), 'utf8'));
  pubState.phase = 'closed';
  pubState.status = 'closed_unpublished';
  pubState.session_id = 'session-pub-1';
  fs.writeFileSync(path.join(pubSymDir, 'state.json'), JSON.stringify(pubState));
  fs.rmSync(path.join(pubSymDir, 'deliverables/FINAL.md'), { force: true });
  fs.symlinkSync(BP, path.join(pubSymDir, 'deliverables/FINAL.md'));
  assert.throws(() => publishRun(pubSymDir), /cannot publish/);

  const { runDir: pubBadReceiptDir } = makeCase(root, 'pubrec');
  fs.writeFileSync(path.join(pubBadReceiptDir, 'state.json'), JSON.stringify(pubState));
  write(pubBadReceiptDir, 'deliverables/FINAL.md', '# Final\n');
  fs.mkdirSync(path.join(pubBadReceiptDir, 'logs/present.jsonl'), { recursive: true });
  assert.throws(() => publishRun(pubBadReceiptDir), /unreadable|directory/i);

  const { runDir: pubV2Dir } = makeCase(root, 'pubv2');
  const v2Home = path.join(root, 'v2-home');
  write(v2Home, 'sessions/ws-group/session-v5-old/session.v5.jsonl', '{"type":"session"}\n');
  const v2State = { ...pubState, session_id: 'session-v5-old' };
  fs.writeFileSync(path.join(pubV2Dir, 'state.json'), JSON.stringify(v2State));
  write(pubV2Dir, 'deliverables/FINAL.md', '# Final\n');
  const prevDshHome = process.env.DSH_HOME;
  process.env.DSH_HOME = v2Home;
  try {
    assert.throws(() => publishRun(pubV2Dir), /unsupported log generation/);
  } finally {
    if (prevDshHome === undefined) delete process.env.DSH_HOME;
    else process.env.DSH_HOME = prevDshHome;
  }

  // run-settings.mjs
  assert.throws(() => validateRunSettingsInput({ v: 2 }), /unsupported settings version/);
  if (nonRoot) {
    const wsNoSearch = path.join(root, 'ws-nosearch');
    fs.mkdirSync(path.join(wsNoSearch, 'runs'), { recursive: true });
    fs.chmodSync(path.join(wsNoSearch, 'runs'), 0o000);
    try {
      const res = readRunSettingsResult(wsNoSearch);
      assert.equal(res.ok, false);
      assert.equal(res.code, 'settings-unreadable');
    } finally {
      fs.chmodSync(path.join(wsNoSearch, 'runs'), 0o700);
    }

    const wsNoRead = path.join(root, 'ws-noread');
    const settingsFile = write(wsNoRead, 'runs/_run-settings.json', '{"v":1}');
    fs.chmodSync(settingsFile, 0o000);
    try {
      const res = readRunSettingsResult(wsNoRead);
      assert.equal(res.ok, false);
      assert.equal(res.code, 'settings-unreadable');
    } finally {
      fs.chmodSync(settingsFile, 0o600);
    }
  }

  // session-log.mjs
  const zstdNoSession = path.join(root, 'no-session.jsonl.zstd');
  fs.writeFileSync(zstdNoSession, zlib.zstdCompressSync(Buffer.from('{"type":"turn/start"}\n')));
  assert.equal(readSessionHeader(zstdNoSession), null);

  const sessionsDir = path.join(root, 'sessions');
  write(sessionsDir, 'ws-group/session-child-bad/session.v4.jsonl', '{corrupt-json\n');
  assert.deepEqual(listChildSubagents('session-parent-1', { sessionsDir }), []);
  if (nonRoot) {
    const lockedSessions = path.join(root, 'locked-sessions');
    fs.mkdirSync(lockedSessions, { recursive: true, mode: 0o000 });
    try {
      // BUG-392: an unreadable sessions root degrades cleanly to an empty child list
      // instead of crashing callers with a raw EACCES/EPERM.
      assert.deepEqual(listChildSubagents('session-parent-1', { sessionsDir: lockedSessions }), []);
    } finally {
      fs.chmodSync(lockedSessions, 0o700);
    }
  }

  // write.mjs
  const { runDir: writeDir } = makeCase(root, 'write');
  assert.throws(
    () => appendContained(writeDir, 'logs/sym-err.log', /** @type {any} */ ({ toString() { throw new Error('boom'); } })),
    /append failed/,
  );
  write(writeDir, 'history/iter-1', 'not-a-dir');
  assert.throws(
    () => rotateRunIterationDirs(writeDir, 1, ['basis', 'missing-optional'], path.join(root, 'empty-tpl')),
    /not a directory/,
  );
  fs.rmSync(path.join(writeDir, 'history/iter-1'), { force: true });
  const badTpl = path.join(root, 'bad-tpl');
  fs.mkdirSync(path.join(badTpl, 'basis'), { recursive: true });
  if (nonRoot) {
    const unreadableTplFile = write(badTpl, 'basis/secret.md', 'x');
    fs.chmodSync(unreadableTplFile, 0o000);
    try {
      assert.throws(
        () => rotateRunIterationDirs(writeDir, 2, ['basis', 'missing-optional'], badTpl),
        /rerun rotation failed/,
      );
    } finally {
      fs.chmodSync(unreadableTplFile, 0o600);
    }
  }
  const emptyTpl = path.join(root, 'clean-empty-tpl');
  fs.mkdirSync(emptyTpl, { recursive: true });
  const rotated = rotateRunIterationDirs(writeDir, 3, ['basis'], emptyTpl);
  write(rotated.history, 'extra.txt', 'keep');
  rotated.undo();
  assert.equal(fs.existsSync(path.join(rotated.history, 'extra.txt')), true);
});

test('host receipts and workspace binding degrade cleanly on broken services and corrupt state', async () => {
  const root = tempDir('bsim-def-ws-');
  const { ws, runDir } = makeCase(root, 'ws');

  // host/receipts.mjs listener catch
  let listener = null;
  const warnings = [];
  installPresentReceipts({
    on(_event, fn) { listener = fn; return () => {}; },
    logger: { warn(msg) { warnings.push(msg); } },
  });
  listener({}, { get type() { throw new Error('event getter exploded'); } });
  assert.equal(warnings.length, 1);

  // host/workspace.mjs
  const startup = resolveStartupWorkspace({ record: { workspace: { path: ws } } });
  assert.equal(startup.source, 'setup');

  const symWs = path.join(root, 'sym-ws');
  fs.mkdirSync(symWs, { recursive: true });
  fs.symlinkSync(path.join(ws, 'runs'), path.join(symWs, 'runs'));
  const symRes = resolveRunForSession({ header: { cwd: symWs } });
  assert.match(symRes.error, /no run bundle/);

  const { runDir: badOwnerRun } = makeCase(root, 'badowner');
  fs.writeFileSync(path.join(badOwnerRun, 'state.json'), '[]');
  assert.throws(() => sessionOwnerOf(badOwnerRun), /expected a state object/);

  assert.deepEqual(
    await retirePriorViewers({ get() { throw new Error('service missing'); } }, { workspace: ws, candidates: ['s1'] }),
    [],
  );
  assert.deepEqual(
    await retirePriorViewers({
      get(name) {
        if (name === 'workspaceRegistry') return { list() { throw new Error('list failed'); }, archiveSession() {} };
        return null;
      },
    }, { workspace: ws, candidates: ['s1'] }),
    [],
  );

  const retired = await retirePriorViewers({
    get(name) {
      if (name === 'workspaceRegistry') {
        return {
          list: () => [
            { path: path.join(root, 'does-not-exist-xyz'), sessionIds: [] },
            { path: ws, sessionIds: ['s-throw', 's-bad-owner'] },
          ],
          archiveSession: async () => {},
        };
      }
      if (name === 'sessionQuery') {
        return {
          async observeSession(id) {
            if (id === 's-throw') throw new Error('observe timeout');
            return {
              header: { cwd: ws },
              events: [{ type: 'working-directory/change', data: { cwd: badOwnerRun } }],
              [Symbol.dispose]() { throw new Error('already closed'); },
            };
          },
        };
      }
      return null;
    },
  }, { workspace: ws, candidates: ['s-throw', 's-bad-owner'] });
  assert.deepEqual(retired, []);

  // Also test badOwnerRun inside `ws/runs/` so lines 223-224 execute!
  const inWsBadRun = path.join(ws, 'runs', 'case-corrupt-array');
  initRun({ runDir: inWsBadRun, bpPath: BP, runType: 'quick_review' });
  fs.writeFileSync(path.join(inWsBadRun, 'state.json'), '[]');
  const retired2 = await retirePriorViewers({
    get(name) {
      if (name === 'workspaceRegistry') {
        return { list: () => [{ path: ws, sessionIds: ['s-corrupt'] }], archiveSession: async () => {} };
      }
      if (name === 'sessionQuery') {
        return {
          async observeSession() {
            return {
              header: { cwd: ws },
              events: [{ type: 'working-directory/change', data: { cwd: inWsBadRun } }],
              [Symbol.dispose]() { throw new Error('already closed'); },
            };
          },
        };
      }
      return null;
    },
  }, { workspace: ws, candidates: ['s-corrupt'] });
  assert.deepEqual(retired2, []);

  const noAgent = await enterSession({ get() { throw new Error('agents unavailable'); } }, { sessionId: 's1', run: runDir });
  assert.match(noAgent.error, /no live agent/);

  const outsideSym = await enterSession({
    get(name) {
      if (name === 'agents') return new Map([['s1', { session: { header: { cwd: symWs } } }]]);
      return null;
    },
  }, { sessionId: 's1', run: runDir });
  assert.match(outsideSym.error, /outside/);
});

test('client chooseProject, createNewCase, CaseProgressDock retry, and DeliverableTurnCard preview handle host edge cases', async () => {
  await assert.rejects(() => chooseProject({}), /directory picker is unavailable/);
  await assert.rejects(
    () => chooseProject({ uiWorkspace: { pickDirectory: async () => '/ws' } }),
    /workspaces\.create is unavailable/,
  );
  assert.equal(
    await chooseProject({
      uiWorkspace: { pickDirectory: async () => null },
      workspaces: { create: async () => ({ id: 'w1' }) },
    }),
    null,
  );
  await assert.rejects(
    () => chooseProject({
      uiWorkspace: { pickDirectory: async () => '/ws' },
      workspaces: { create: async () => ({}) },
    }),
    /workspace id is unavailable/,
  );
  assert.equal(
    await chooseProject({
      uiWorkspace: { pickDirectory: async () => '/ws' },
      workspaces: { create: async () => ({ workspaceId: 'w1' }) },
    }),
    '/ws',
  );

  await assert.rejects(() => createNewCase({}, { workspace: '   ' }), /project workspace is required/);

  const prevFetch = globalThis.fetch;
  const runtime = hooksRuntime();
  setReact(runtime.React);
  try {
    globalThis.fetch = async (url) => ({
      ok: true,
      status: 200,
      json: async () => String(url).includes('bizsim/cases/new')
        ? { run: '/ws/runs/case-a', slug: 'a' }
        : {
          run: { id: 'case-a', path: '/ws/runs/case-a', phase: 'closed' },
          readiness: { state: 'ready' },
          ask: { hitl: { type: 'H0' } },
          final: { exists: true },
        },
    });

    await assert.rejects(() => createNewCase({}, { workspace: '/ws' }), /workspaces\.create is unavailable/);
    await assert.rejects(
      () => createNewCase({ workspaces: { create: async () => ({ id: 'w1' }) } }, { workspace: '/ws' }),
      /sessions\.create is unavailable/,
    );
    await assert.rejects(
      () => createNewCase({
        workspaces: { create: async () => ({ id: 'w1' }) },
        sessions: { create: async () => ({ sessionId: 's1' }) },
      }, { workspace: '/ws' }),
      /uiWorkspace\.openSession is unavailable/,
    );

    const unsub = subscribe('session:s-retry', () => {});
    for (let i = 0; i < 6; i += 1) await new Promise((resolve) => setImmediate(resolve));

    let resolveRetry;
    const retryPromise = new Promise((resolve) => { resolveRetry = resolve; });
    let attempts = 0;
    const sidebarRight = {
      mounted: { getSnapshot: () => 's-retry', subscribe: () => () => {} },
      openTab() {
        attempts += 1;
        if (attempts === 1) throw new Error('not adopted yet');
        resolveRetry();
      },
    };
    await settle(runtime, CaseProgressDock, { sessionId: 's-retry', sidebarRight });
    await retryPromise;
    assert.ok(attempts >= 2, 'CaseProgressDock schedules retry after initial openTab failure');

    const openedFiles = [];
    const cardTree = await settle(runtime, DeliverableTurnCard, {
      sessionId: 's-retry',
      seq: 1,
      openDocument: () => false,
      openFile: (f) => openedFiles.push(f),
    });
    const actionsRow = cardTree.kids[1];
    const previewBtn = actionsRow.kids[1];
    previewBtn.props.onClick();
    assert.deepEqual(openedFiles, ['/ws/runs/case-a/deliverables/FINAL.md']);
    unsub();
  } finally {
    globalThis.fetch = prevFetch;
    runtime.dispose();
    resetStore();
  }
});

test('host defensive branches: brief-render, brief/scenario gates, and session-link', () => {
  const root = tempDir('bsim-def-gates-');
  const { runDir } = makeCase(root, 'gates');

  // writeBrief read error (corrupt JSON) and decision-sync error (DECISIONS.md is a directory)
  write(runDir, 'assessment/DECISION.json', '{not-json');
  assert.equal(writeBrief(runDir).ok, false);
  write(runDir, 'assessment/DECISION.json', JSON.stringify({
    schema: 1, call: { recommendation: 'go', confidence: 'high', confidence_reason: 'x', owner: 'CEO', clock: 'Q1' },
  }));
  write(runDir, 'decisions/DECISIONS.md', '# Decisions\n\n## Decisions\n\n| A | B |\n|---|---|\n| 1 | 2 | 3 |\n');
  assert.equal(writeBrief(runDir).ok, false);
  const briefGrammarRes = checkBrief(runDir);
  assert.equal(briefGrammarRes.ok, false);
  assert.match(briefGrammarRes.errors.join('; '), /G\d+|DECISIONS\.md|table|column/i);

  // checkBrief missing assessment file
  fs.rmSync(path.join(runDir, 'assessment/ASSESSMENT.md'), { force: true });
  const briefMissingRes = checkBrief(runDir);
  assert.equal(briefMissingRes.ok, false);

  // checkScenario: missing Derived Metrics table, empty Derived Metrics table, and model.json without derived array
  const { runDir: scenRun } = makeCase(root, 'scen');
  write(scenRun, 'scenarios/SCENARIOS.md', '# Scenarios\n\n## Driver Tree\n\n| Driver | Basis |\n|---|---|\n| Price | B-1 |\n\n## Scenario Matrix\n\n| Scenario | Revenue |\n|---|---|\n| Base | 100 |\n');
  write(scenRun, 'scenarios/model.json', JSON.stringify({ derived: [{ id: 'M1', name: 'Margin', formula: 'calc.margin.v1', inputs: {} }] }));
  const scenNoTable = checkScenario(scenRun);
  assert.equal(scenNoTable.ok, false);
  assert.match(scenNoTable.errors.join('; '), /missing ## Derived Metrics table/);

  write(scenRun, 'scenarios/SCENARIOS.md', '# Scenarios\n\n## Driver Tree\n\n| Driver | Basis |\n|---|---|\n| Price | B-1 |\n\n## Derived Metrics\n\n| Metric | Value |\n|---|---|\n\n## Scenario Matrix\n\n| Scenario | Revenue |\n|---|---|\n| Base | 100 |\n');
  const scenEmptyTable = checkScenario(scenRun);
  assert.equal(scenEmptyTable.ok, false);
  assert.match(scenEmptyTable.errors.join('; '), /Derived Metrics has no row/);

  write(scenRun, 'scenarios/model.json', JSON.stringify({ base: {} }));
  write(scenRun, 'scenarios/SCENARIOS.md', '# Scenarios\n\n## Driver Tree\n\n| Driver | Basis |\n|---|---|\n| Price | B-1 |\n\n## Derived Metrics\n\n| Metric | Value |\n|---|---|\n| M1 | 10 |\n\n## Scenario Matrix\n\n| Scenario | Revenue |\n|---|---|\n| Base | 100 |\n');
  const scenNoDerived = checkScenario(scenRun);
  assert.equal(scenNoDerived.ok, false);
  assert.match(scenNoDerived.errors.join('; '), /derived array|basis/i);

  // installSessionLink: ctx.get throws (returns null) + ctx.logger function handles pending trace on workingDirectory failure
  const handlers = {};
  const warnings = [];
  let getCalls = 0;
  const ctx = {
    get() {
      getCalls += 1;
      if (getCalls === 1) throw new Error('unregistered');
      return { get() { throw new Error('wd unreadable'); } };
    },
    logger: () => ({ warn: (p) => warnings.push(p) }),
    on(evt, fn) { handlers[evt] = fn; return () => {}; },
  };
  installSessionLink(ctx);
  handlers['session/created']?.({ header: { id: 'sess-unreadable-1', cwd: scenRun } });
  handlers['session/created']?.({ get header() { throw new Error('bad session header'); } });
  assert.ok(warnings.length >= 1, 'session-link emits pending warning when attempt throws');
});

test('client defensive branches: dsh-primitives delegation/fallbacks, popover dismiss, clipboard, and useStudio', async () => {
  const runtime = hooksRuntime();
  setReact(runtime.React);
  const prevFetch = globalThis.fetch;
  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  try {
    // 1. Fallback paths (PRIMITIVES = null)
    setDshPrimitives(null);
    let tabVal = '';
    const segTabs = DshSegmentedTabs({
      items: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }],
      value: 'a',
      onChange: (v) => { tabVal = v; },
    });
    segTabs.kids[0][1].props.onClick();
    assert.equal(tabVal, 'b');

    let ctrlVal = '';
    const segCtrl = DshSegmentedControl({
      id: 'ctrl',
      options: [{ value: 'x', label: 'X' }, { value: 'y', label: 'Y' }],
      value: 'x',
      onChange: (v) => { ctrlVal = v; },
    });
    segCtrl.kids[0][1].props.onClick();
    assert.equal(ctrlVal, 'y');

    assert.equal(DshPathLabel({ path: 'basis/BASIS.md' }).type, 'code');
    assert.equal(DshInput({ value: 'v', icon: 'x' }).type, 'input');
    assert.equal(DshTooltip({ children: 'tip' }), 'tip');
    assert.equal(DshMenuSurface({ children: 'm' }).type, 'div');
    assert.equal(DshHoverCardGroup({ children: 'g' }).type, 'div');
    assert.equal(DshHoverCard({ anchor: 'a', fallbackTitle: 'ft' }).type, 'span');
    assert.equal(DshTextShimmer({ active: true, children: 'loading' }).type, 'span');
    const discTree = runtime.render(DshDisclosureRow, { title: 'More', defaultOpen: false, children: 'body' });
    assert.equal(discTree.type, 'details');

    // 2. Host-primitive delegation paths
    const Stub = (p) => ({ host: true, props: p });
    let hostCopied = '';
    setDshPrimitives({
      PathLabel: Stub,
      SegmentedTabs: Stub,
      Input: Stub,
      Tooltip: Stub,
      MenuSurface: Stub,
      SegmentedControl: Stub,
      DisclosureRow: Stub,
      HoverCardGroup: Stub,
      HoverCard: Stub,
      TextShimmer: Stub,
      writeClipboard: async (val) => { hostCopied = val; return true; },
    });
    assert.equal(DshPathLabel({ path: 'a/b' }).type, Stub);
    assert.equal(DshSegmentedTabs({ items: [], value: '', onChange: () => {} }).type, Stub);
    assert.equal(DshInput({ value: '' }).type, Stub);
    assert.equal(DshTooltip({ children: 't' }).type, Stub);
    assert.equal(DshMenuSurface({ children: 'm' }).type, Stub);
    assert.equal(DshSegmentedControl({ options: [], value: '', onChange: () => {} }).type, Stub);
    assert.equal(runtime.render(DshDisclosureRow, { title: 'More', open: true }).type, Stub);
    assert.equal(DshHoverCardGroup({ children: 'g' }).type, Stub);
    assert.equal(DshHoverCard({ anchor: 'a', content: 'c', openDelayMs: 50 }).type, Stub);
    assert.equal(DshTextShimmer({ active: false, children: 's' }).type, Stub);
    assert.equal(await dshWriteClipboard('hello-host'), true);
    assert.equal(hostCopied, 'hello-host');

    // Clipboard fallback when host write rejects
    setDshPrimitives({ writeClipboard: async () => { throw new Error('denied'); } });
    globalThis.document = undefined;
    assert.equal(await dshWriteClipboard('fallback'), false);

    // openCaseDocument error path + success path
    assert.equal(openCaseDocument(null, 's', '/r', 'a'), false);
    assert.equal(openCaseDocument({ openResource() { throw new Error('boom'); } }, 's', '/r', 'a'), false);
    let openedAddr = '';
    assert.equal(openCaseDocument({ openResource(addr) { openedAddr = addr; } }, 's1', '/r/', '/basis/BASIS.md'), true);
    assert.match(openedAddr, /^dsh-resource:\/\/file\/session\/s1\//);

    // usePopoverDismiss Escape + outside pointerdown
    const docListeners = {};
    globalThis.document = {
      addEventListener: (ev, fn) => { docListeners[ev] = fn; },
      removeEventListener: (ev) => { delete docListeners[ev]; },
    };
    let closed = 0;
    let focused = 0;
    const containerRef = { current: { contains: (node) => node === 'inside' } };
    const triggerRef = { current: { focus: () => { focused += 1; } } };
    function PopTest(p) {
      usePopoverDismiss(p.open, () => { closed += 1; }, containerRef, triggerRef);
      return null;
    }
    runtime.render(PopTest, { open: true });
    docListeners.keydown?.({ key: 'Escape' });
    docListeners.pointerdown?.({ target: 'inside' });
    docListeners.pointerdown?.({ target: 'outside' });
    assert.equal(closed, 2);
    assert.equal(focused, 1);

    // useStudio: no-workspace, fetch error, success + cachedStudioVerdicts + focus refetch
    resetStore();
    const winListeners = {};
    globalThis.window = {
      addEventListener: (ev, fn) => { winListeners[ev] = fn; },
      removeEventListener: (ev) => { delete winListeners[ev]; },
    };
    let studioState = null;
    function StudioHost(p) {
      studioState = useStudio(p.k);
      return null;
    }
    await settle(runtime, StudioHost, { k: '' });
    assert.equal(studioState.error, 'no-workspace');
    assert.equal(cachedStudioVerdicts(''), null);

    let studioCalls = 0;
    globalThis.fetch = async () => {
      studioCalls += 1;
      if (studioCalls === 1) return { ok: false, status: 500, json: async () => ({}) };
      return { ok: true, status: 200, json: async () => ({ verdicts: [{ id: 'V1' }] }) };
    };
    await settle(runtime, StudioHost, { k: 'run:/ws/runs/case-a' });
    assert.match(String(studioState.error), /500/);
    winListeners.focus?.();
    await settle(runtime, StudioHost, { k: 'run:/ws/runs/case-a' });
    assert.deepEqual(cachedStudioVerdicts('run:/ws/runs/case-a'), [{ id: 'V1' }]);

    // registration.mjs: openResource delegation + fallback, and throwing locale.getLocale / locale.subscribe
    const regSlots = [];
    const openedResources = [];
    const regCtx = {
      effect: (fn) => fn(),
      get: () => undefined,
      locale: {
        bind: () => (k) => k,
        register: () => () => {},
        getLocale: () => { throw new Error('locale unavailable'); },
        subscribe: () => { throw new Error('subscribe unavailable'); },
      },
      sessions: { list: { getSnapshot: () => ({ ids: [], byId: {} }), subscribe: () => () => {} } },
      workspaces: { list: { getSnapshot: () => ({ items: [] }), subscribe: () => () => {} } },
      sidebarRight: {
        mounted: { getSnapshot: () => null, subscribe: () => () => {} },
        openTab: () => {},
        openResource: (addr, opts) => openedResources.push({ addr, opts }),
      },
      sidebarRightTabs: { register: () => () => {} },
      slots: { inject: (_n, cb) => cb(), register: (opts, comp) => { regSlots.push({ opts, comp }); return () => {}; } },
    };
    applyRegistration(regCtx);
    const cockpitSlot = regSlots.find((s) => s.opts.name === 'sidebar.right.pane.tab');
    const tabEl = cockpitSlot.comp({ sessionId: 's1' });
    assert.equal(tabEl.props.locale(), 'zh');
    assert.equal(typeof tabEl.props.localeSubscribe(() => {}), 'function');
    assert.equal(tabEl.props.openResource('dsh-resource://file/a'), true);
    assert.equal(openedResources.length, 1);
    regCtx.sidebarRight.openResource = null;
    assert.equal(tabEl.props.openResource('dsh-resource://file/b'), false);
  } finally {
    runtime.dispose();
    setDshPrimitives(null);
    globalThis.fetch = prevFetch;
    globalThis.document = prevDoc;
    globalThis.window = prevWin;
    resetStore();
  }
});

test('viewer-tabs storage and blankWorkspaceMembers degrade safely under restricted localStorage or throwing snapshots', async () => {
  const { setTabActiveViewer, otherTabActiveSessions, blankWorkspaceMembers } = await import('../../packages/bizsim-pack/src/client/viewer-tabs.mjs');
  const prevStorage = globalThis.localStorage;
  try {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() { throw new Error('storage blocked'); },
    });
    assert.equal(setTabActiveViewer('s1'), false);
    assert.deepEqual(otherTabActiveSessions(), {});
  } finally {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      writable: true,
      value: prevStorage,
    });
  }
  assert.deepEqual(
    blankWorkspaceMembers({ list: { getSnapshot() { throw new Error('store corrupt'); } } }, {}, { sessionIds: ['s1'] }, '/ws'),
    { candidates: [], activeSessions: [] },
  );
});

test('viewer-tabs readonly hero detection and per-session decision view refcounting cover summary and decrement paths', async () => {
  const {
    isActiveReadonlyHeroViewer,
    isDecisionViewActive,
    retainDecisionView,
    subscribeDecisionView,
    resetDecisionViews,
  } = await import('../../packages/bizsim-pack/src/client/viewer-tabs.mjs');
  resetDecisionViews();

  assert.equal(isActiveReadonlyHeroViewer({ sessionId: 's-view' }, (id) => id === 's-view'), true);
  assert.equal(
    isActiveReadonlyHeroViewer({
      sessionId: 's-ro',
      sessions: {
        list: {
          getSnapshot: () => ({
            ids: ['s-ro'],
            byId: {
              's-ro': { blank: true, cwd: '/ws', projections: { values: { workingDirectory: '/ws/runs/case-1' } } },
            },
          }),
        },
      },
    }, () => false),
    true,
  );
  assert.equal(
    isActiveReadonlyHeroViewer({
      sessions: {
        list: {
          getSnapshot: () => ({
            ids: ['s-main'],
            byId: {
              's-main': {
                id: 's-main',
                blank: true,
                retainedBy: { mainView: 1 },
                cwd: '/ws',
                projectionValues: { workingDirectory: '/ws/runs/case-2' },
              },
            },
          }),
        },
      },
    }, () => false),
    true,
  );

  const transitions = [];
  const unsub = subscribeDecisionView('s-a', (active) => transitions.push(active));
  const release1 = retainDecisionView('s-a');
  const release2 = retainDecisionView('s-a');
  assert.equal(isDecisionViewActive('s-a'), true);
  release1();
  assert.equal(isDecisionViewActive('s-a'), true);
  release2();
  assert.equal(isDecisionViewActive('s-a'), false);
  assert.deepEqual(transitions, [true, false]);
  unsub();
  resetDecisionViews();
});
