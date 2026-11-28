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
import {
  enterSession,
  resolveRunForSession,
  resolveStartupWorkspace,
  retirePriorViewers,
  sessionOwnerOf,
} from '../../packages/bizsim-pack/src/host/workspace.mjs';
import { runWithNewCaseReservation, writeRunSetMarker } from '../../packages/bizsim-pack/src/lib/case-create.mjs';
import { basisDigest } from '../../packages/bizsim-pack/src/lib/digest.mjs';
import { scanFences } from '../../packages/bizsim-pack/src/lib/document.mjs';
import { checkBrief } from '../../packages/bizsim-pack/src/lib/gates/brief.mjs';
import { checkFinal } from '../../packages/bizsim-pack/src/lib/gates/final.mjs';
import { initRun } from '../../packages/bizsim-pack/src/lib/init.mjs';
import { appendDecision, appendFeedback, pendingBlockRequest } from '../../packages/bizsim-pack/src/lib/ledger.mjs';
import { caseRelativePath, findCaseRootForFile, findPresentReceipt } from '../../packages/bizsim-pack/src/lib/present-receipt.mjs';
import { publishRun } from '../../packages/bizsim-pack/src/lib/publish.mjs';
import { caseFiles } from '../../packages/bizsim-pack/src/lib/read.mjs';
import { readRunSettingsResult, validateRunSettingsInput } from '../../packages/bizsim-pack/src/lib/run-settings.mjs';
import { listChildSubagents, readSessionHeader } from '../../packages/bizsim-pack/src/lib/session-log.mjs';
import { appendContained, rotateRunIterationDirs } from '../../packages/bizsim-pack/src/lib/write.mjs';

import { setReact } from '../../packages/bizsim-pack/src/client/react.mjs';
import { resetStore, subscribe } from '../../packages/bizsim-pack/src/client/store.mjs';
import { chooseProject, createNewCase } from '../../packages/bizsim-pack/src/client/surfaces/actions.mjs';
import { CaseProgressDock, DeliverableTurnCard } from '../../packages/bizsim-pack/src/client/surfaces/ambient.mjs';

const nonRoot = typeof process.getuid === 'function' ? process.getuid() !== 0 : true;

function makeCase(root, slug = 'demo') {
  const ws = path.join(root, `ws-${slug}`);
  const runDir = path.join(ws, 'runs', `case-${slug}`);
  fs.mkdirSync(path.join(ws, 'runs'), { recursive: true });
  writeRunSetMarker(path.join(ws, 'runs'));
  initRun({ runDir, bpPath: BP, runType: 'quick_review' });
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

  // cockpit/cases.mjs readinessOf catch
  const { ws: badCasesWs, runDir: badCaseDir } = makeCase(root, 'badready');
  write(badCaseDir, 'assessment/DECISION.json', '{}');
  fs.rmSync(path.join(badCaseDir, 'assessment/DECISIONS.md'), { force: true });
  fs.symlinkSync(BP, path.join(badCaseDir, 'assessment/DECISIONS.md'));
  const casesRows = readCases([badCasesWs]);
  assert.equal(casesRows[0].runs[0].ready, null);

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
      assert.throws(() => listChildSubagents('parent-1', { sessionsDir: lockedSessions }), /EACCES|EPERM/);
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
      json: async () => String(url).includes('/bizsim/cases/new')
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

    let attempts = 0;
    const sidebarRight = {
      mounted: { getSnapshot: () => 's-retry', subscribe: () => () => {} },
      openTab() {
        attempts += 1;
        if (attempts === 1) throw new Error('not adopted yet');
      },
    };
    await settle(runtime, CaseProgressDock, { sessionId: 's-retry', sidebarRight });
    await new Promise((resolve) => setTimeout(resolve, 45));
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
