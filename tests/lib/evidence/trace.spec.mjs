import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runGate } from '../../../packages/bizsim-pack/src/lib/check.mjs';
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.mjs';
import { attachSession, freezeTraceSummary, readTraceSummary, traceEvents, traceFacts, traceRun, writeTrace } from '../../../packages/bizsim-pack/src/lib/trace.mjs';
import { portableCaseText } from '../../../packages/bizsim-pack/src/lib/paths.mjs';
import { withHome } from '../../helpers/run.mjs';
import { BP } from '../../helpers/paths.mjs';

const bp = BP;

function freshRun() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-trace-'));
  const runDir = path.join(root, 'run');
  initRun({ runDir, bpPath: bp, runType: 'quick_review' });
  withHome(undefined, () => attachSession(runDir, 'session-missing-0001'));
  return runDir;
}

test('trace gate names the sessions root it searched', () => {
  const runDir = freshRun();
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-home-'));
  const result = withHome(home, () => runGate(runDir, 'trace'));
  assert.equal(result.ok, false);
  const text = result.errors.join('; ');
  assert.match(text, /session-missing-0001/);
  assert.ok(text.includes(path.join(home, 'sessions')), text);
  assert.match(text, /set DSH_HOME/);
});

test('trace gate reports an unset DSH_HOME instead of throwing', () => {
  const runDir = freshRun();
  const result = withHome(undefined, () => runGate(runDir, 'trace'));
  assert.equal(result.ok, false);
  assert.match(result.errors.join('; '), /DSH_HOME is unset/);
});

test('trace gate reports a session directory without a log', () => {
  const runDir = freshRun();
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-home-'));
  const dir = path.join(home, 'sessions', '--group--', 'session-missing-0001');
  fs.mkdirSync(dir, { recursive: true });
  const result = withHome(home, () => runGate(runDir, 'trace'));
  assert.equal(result.ok, false);
  const text = result.errors.join('; ');
  assert.ok(text.includes(dir), text);
  assert.match(text, /none of session\.v4\.jsonl/);
});

test('a corrupt session log is refused and the error names the log', () => {
  const runDir = freshRun();
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-home-'));
  const sessionId = 'session-corrupt-0001';
  const dir = path.join(home, 'sessions', '--group--', sessionId);
  fs.mkdirSync(dir, { recursive: true });
  // A .zstd log with no frame header: summarizeSessionLog throws ('bad zstd
  // framing'), and attachSession must turn that into a refusal that names the
  // file (not a bare zstd error). The plain .jsonl path tolerates bad lines.
  fs.writeFileSync(path.join(dir, 'session.v4.jsonl.zstd'), Buffer.from('not a zstd frame\n'));
  assert.throws(
    () => withHome(home, () => attachSession(runDir, sessionId)),
    /cannot read .*session\.v4\.jsonl\.zstd/,
  );
});

function writeSessionLog(home, sessionId, workspace, run, overrides = {}, group = '--group--') {
  const dir = path.join(home, 'sessions', group, sessionId);
  fs.mkdirSync(dir, { recursive: true });
  const events = [
    {
      type: 'session',
      id: sessionId,
      agentPreset: overrides.agentPreset ?? 'lead',
      cwd: workspace,
      ...(overrides.parentSession ? { parentSession: overrides.parentSession } : {}),
      ...(overrides.origin ? { origin: overrides.origin } : {}),
      ...(Number.isInteger(overrides.delegationDepth) ? { delegationDepth: overrides.delegationDepth } : {}),
    },
    ...(overrides.label ? [{ type: 'subagent/descriptor', data: { label: overrides.label } }] : []),
    ...(overrides.catalogs ?? []).map((childId) => ({
      type: 'subagent/catalog',
      data: { version: 0, childId, childCreatedAt: 1, mode: 'one-shot' },
    })),
    ...(overrides.goal ? [{ type: 'goal/change', data: { operation: 'create', goal: overrides.goal, roundsStarted: 0 } }] : []),
    ...(overrides.omitWorkingDirectory ? [] : [{ type: 'working-directory/change', data: { cwd: run } }]),
    { type: 'system/message', data: { message: { role: 'system', content: [{ type: 'text', text: overrides.persona ?? '你是 BizSim 的推演主编（Lead）。' }] } } },
    { type: 'request/header', data: { header: { tools: overrides.tools ?? [{ name: 'ask_user_question' }, { name: 'present' }, { name: 'analyst' }, { name: 'critic' }, { name: 'panelist' }, { name: 'validator' }] } } },
    { type: 'assistant/message', data: { message: { role: 'assistant', content: [{ type: 'text', text: 'OK' }] } } },
    ...(overrides.selection ? [{ type: 'agent-preset/selected', seq: 4, data: { agentPreset: overrides.selection } }] : []),
    { type: 'turn/end' },
  ];
  fs.writeFileSync(path.join(dir, 'session.v4.jsonl'), `${events.map((event) => JSON.stringify(event)).join('\n')}\n`, 'utf8');
}


function writeQuickReviewChildren(home, workspace, run) {
  writeSessionLog(home, 'session-analyst-0001', workspace, run, {
    parentSession: 'session-missing-0001', origin: 'subagent', delegationDepth: 1, agentPreset: 'analyst',
  });
  writeSessionLog(home, 'session-critic-0001', workspace, run, {
    parentSession: 'session-missing-0001', origin: 'subagent', delegationDepth: 1, agentPreset: 'critic',
  });
}
test('trace gate rejects a session bound to another run directory', () => {
  const runDir = freshRun();
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-home-'));
  writeSessionLog(home, 'session-missing-0001', path.dirname(runDir), path.join(path.dirname(runDir), 'other-run'));
  const result = withHome(home, () => runGate(runDir, 'trace'));
  assert.equal(result.ok, false);
  const text = result.errors.join('; ');
  assert.match(text, /other-run/);
  assert.ok(text.includes(path.resolve(runDir)), text);
});

test('attachSession refuses a session owned by another workspace', () => {
  const runDir = freshRun();
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-home-'));
  writeSessionLog(home, 'session-other-0002', path.dirname(runDir), path.join(path.dirname(runDir), 'other-run'));
  withHome(home, () => {
    assert.throws(() => attachSession(runDir, 'session-other-0002'), /other-run/);
  });
});

test('trace gate names a legacy session created on the run directory', () => {
  const runDir = freshRun();
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-home-'));
  writeSessionLog(home, 'session-missing-0001', runDir, runDir);
  const result = withHome(home, () => runGate(runDir, 'trace'));
  assert.match(result.errors.join('; '), /legacy-cwd-is-run/);
});

test('trace gate names a session from another workspace', () => {
  const runDir = freshRun();
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-home-'));
  writeSessionLog(home, 'session-missing-0001', path.join(path.dirname(runDir), 'elsewhere'), runDir);
  const result = withHome(home, () => runGate(runDir, 'trace'));
  assert.match(result.errors.join('; '), /belongs to workspace/);
});

test('trace gate names a session without a working directory', () => {
  const runDir = freshRun();
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-home-'));
  writeSessionLog(home, 'session-missing-0001', path.dirname(runDir), runDir, { omitWorkingDirectory: true });
  const result = withHome(home, () => runGate(runDir, 'trace'));
  assert.match(result.errors.join('; '), /no working-directory\/change/);
});

test('trace gate names an empty run goal objective', () => {
  const runDir = freshRun();
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-home-'));
  writeSessionLog(home, 'session-missing-0001', path.dirname(runDir), runDir, {
    goal: { phase: 'complete', objective: '' },
  });
  const stateFile = path.join(runDir, 'state.json');
  const state = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
  state.status = 'blocked';
  fs.writeFileSync(stateFile, JSON.stringify(state, null, 2));
  const result = withHome(home, () => runGate(runDir, 'trace'));
  assert.match(result.errors.join('; '), /run goal has no objective/);
});

test('trace gate accepts a session bound to this run directory', () => {
  const runDir = freshRun();
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-home-'));
  writeSessionLog(home, 'session-missing-0001', path.dirname(runDir), runDir);
  writeQuickReviewChildren(home, path.dirname(runDir), runDir);
  const result = withHome(home, () => runGate(runDir, 'trace'));
  assert.equal(result.ok, true, result.errors.join('; '));
  withHome(home, () => {
    const text = traceRun(runDir);
    assert.match(text, /session cwd: this case/);
    assert.doesNotMatch(text, /another directory/);
  });
});

test('trace gate rejects a session run under a different preset', () => {
  const runDir = freshRun();
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-home-'));
  writeSessionLog(home, 'session-missing-0001', path.dirname(runDir), runDir, { agentPreset: 'analyst' });
  const result = withHome(home, () => runGate(runDir, 'trace'));
  assert.equal(result.ok, false);
  assert.match(result.errors.join('; '), /session preset analyst, expected lead/);
});

test('a later seat selection satisfies the Lead preset gate', () => {
  const runDir = freshRun();
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-home-'));
  writeSessionLog(home, 'session-missing-0001', path.dirname(runDir), runDir, { agentPreset: 'standard', selection: 'lead' });
  writeQuickReviewChildren(home, path.dirname(runDir), runDir);
  const result = withHome(home, () => runGate(runDir, 'trace'));
  assert.equal(result.ok, true, result.errors.join('; '));
});

test('trace gate accepts a session without the prose persona marker', () => {
  const runDir = freshRun();
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-home-'));
  writeSessionLog(home, 'session-missing-0001', path.dirname(runDir), runDir, { persona: 'a generic assistant' });
  writeQuickReviewChildren(home, path.dirname(runDir), runDir);
  const result = withHome(home, () => runGate(runDir, 'trace'));
  assert.equal(result.ok, true, result.errors.join('; '));
});

test('trace gate rejects a session missing a Lead tool', () => {
  const runDir = freshRun();
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-home-'));
  writeSessionLog(home, 'session-missing-0001', path.dirname(runDir), runDir, { tools: [{ name: 'present' }, { name: 'analyst' }, { name: 'critic' }, { name: 'panelist' }, { name: 'validator' }] });
  const result = withHome(home, () => runGate(runDir, 'trace'));
  assert.equal(result.ok, false);
  assert.match(result.errors.join('; '), /lead tool face missing: ask_user_question/);
});

test('trace projection names a child session with its preset and depth', () => {
  const runDir = freshRun();
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-home-'));
  writeSessionLog(home, 'session-missing-0001', path.dirname(runDir), runDir, { catalogs: ['session-child-0002'] });
  writeSessionLog(home, 'session-child-0002', path.dirname(runDir), runDir, {
    parentSession: 'session-missing-0001',
    origin: 'subagent',
    delegationDepth: 1,
    agentPreset: 'panelist',
    label: 'PEV-A iter-1',
  });
  withHome(home, () => {
    const facts = traceFacts(runDir);
    assert.equal(facts.childSessions.length, 1);
    assert.equal(facts.childSessions[0].id, 'session-child-0002');
    assert.equal(facts.childSessions[0].agentPreset, 'panelist');
    assert.equal(facts.childSessions[0].delegationDepth, 1);
    const text = traceRun(runDir);
    assert.match(text, /## Child sessions/);
    assert.match(text, /session-child-0002/);
    assert.match(text, /preset=panelist/);
    assert.match(text, /depth=1/);
  });
});

test('trace child discovery ignores a matching child outside the parent catalogue', () => {
  const runDir = freshRun();
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-home-'));
  const workspace = path.dirname(runDir);
  writeSessionLog(home, 'session-missing-0001', workspace, runDir, { catalogs: ['session-child-0002'] });
  writeSessionLog(home, 'session-child-0002', workspace, runDir, {
    parentSession: 'session-missing-0001',
    origin: 'subagent',
    delegationDepth: 1,
    agentPreset: 'analyst',
  });
  // A header-matching child in another bucket would have been found by the old
  // home-wide scan; the parent's catalog is the only candidate set now.
  writeSessionLog(home, 'session-child-0003', workspace, runDir, {
    parentSession: 'session-missing-0001',
    origin: 'subagent',
    delegationDepth: 1,
    agentPreset: 'critic',
  }, '--other-group--');
  withHome(home, () => {
    assert.deepEqual(traceFacts(runDir).childSessions.map((child) => child.id), ['session-child-0002']);
  });
});

test('a catalogued child that ran in another run of the workspace is not counted', () => {
  const runDir = freshRun();
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-home-'));
  const workspace = path.dirname(runDir);
  writeSessionLog(home, 'session-missing-0001', workspace, runDir, { catalogs: ['session-child-0002'] });
  // The child's header cwd is inherited from the parent; the directory it ran in
  // is its working-directory change, and that is the run it belongs to.
  writeSessionLog(home, 'session-child-0002', workspace, path.join(workspace, 'other-run'), {
    parentSession: 'session-missing-0001',
    origin: 'subagent',
    delegationDepth: 1,
    agentPreset: 'critic',
  });
  withHome(home, () => {
    assert.deepEqual(traceFacts(runDir).childSessions, []);
  });
});

test('trace gate rejects a role-clone child in a full run', () => {
  const runDir = freshRun();
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-home-'));
  writeSessionLog(home, 'session-missing-0001', path.dirname(runDir), runDir);
  writeSessionLog(home, 'session-child-0002', path.dirname(runDir), runDir, {
    parentSession: 'session-missing-0001',
    origin: 'subagent',
    delegationDepth: 1,
    agentPreset: 'lead',
  });
  const result = withHome(home, () => runGate(runDir, 'trace'));
  assert.equal(result.ok, false);
  assert.match(result.errors.join('; '), /role-clone child session-child-0002/);
});

test('trace gate requires a validator child in a stress_test run', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-trace-stress-'));
  const runDir = path.join(root, 'runs', 'case-stress');
  initRun({ runDir, bpPath: bp, runType: 'stress_test' });
  withHome(undefined, () => attachSession(runDir, 'session-missing-0001'));
  const workspace = root;
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-home-'));
  writeSessionLog(home, 'session-missing-0001', workspace, runDir);
  for (const preset of ['analyst', 'critic', 'panelist']) {
    writeSessionLog(home, `session-${preset}-0001`, workspace, runDir, {
      parentSession: 'session-missing-0001',
      origin: 'subagent',
      delegationDepth: 1,
      agentPreset: preset,
    });
  }
  const withoutValidator = withHome(home, () => runGate(runDir, 'trace'));
  assert.equal(withoutValidator.ok, false, 'stress_test without validator child must fail trace gate');
  assert.match(withoutValidator.errors.join('; '), /full run missing validator child/);

  writeSessionLog(home, 'session-validator-0001', workspace, runDir, {
    parentSession: 'session-missing-0001',
    origin: 'subagent',
    delegationDepth: 1,
    agentPreset: 'validator',
  });
  const withValidator = withHome(home, () => runGate(runDir, 'trace'));
  assert.equal(withValidator.ok, true, withValidator.errors.join('; '));
});

test('trace gate requires a completed run goal at close', () => {
  const runDir = freshRun();
  const stateFile = path.join(runDir, 'state.json');
  const state = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
  state.phase = 'closed';
  fs.writeFileSync(stateFile, `${JSON.stringify(state, null, 2)}\n`, 'utf8');
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-home-'));
  writeSessionLog(home, 'session-missing-0001', path.dirname(runDir), runDir);
  writeQuickReviewChildren(home, path.dirname(runDir), runDir);
  const missing = withHome(home, () => runGate(runDir, 'trace'));
  assert.equal(missing.ok, false);
  assert.match(missing.errors.join('; '), /no run goal/);

  writeSessionLog(home, 'session-missing-0001', path.dirname(runDir), runDir, {
    goal: { id: 'goal-1', revision: 1, objective: 'finish the run', phase: 'active', maxGoalRounds: 16 },
  });
  const active = withHome(home, () => runGate(runDir, 'trace'));
  assert.equal(active.ok, false);
  assert.match(active.errors.join('; '), /not complete/);

  writeSessionLog(home, 'session-missing-0001', path.dirname(runDir), runDir, {
    goal: { id: 'goal-1', revision: 2, objective: 'finish the run', phase: 'complete', maxGoalRounds: 16 },
  });
  const complete = withHome(home, () => runGate(runDir, 'trace'));
  assert.equal(complete.ok, true, complete.errors.join('; '));
});

test('a blocked run with an active goal fails the trace gate', () => {
  const runDir = freshRun();
  const stateFile = path.join(runDir, 'state.json');
  const state = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
  state.phase = 'simulated';
  state.status = 'blocked';
  fs.writeFileSync(stateFile, `${JSON.stringify(state, null, 2)}\n`, 'utf8');
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-home-'));
  writeSessionLog(home, 'session-missing-0001', path.dirname(runDir), runDir, {
    goal: { id: 'goal-1', revision: 1, objective: 'finish the run', phase: 'active', maxGoalRounds: 16 },
  });
  writeQuickReviewChildren(home, path.dirname(runDir), runDir);
  const active = withHome(home, () => runGate(runDir, 'trace'));
  assert.equal(active.ok, false, 'a blocked run with an active goal must fail');
  assert.match(active.errors.join('; '), /not complete\|blocked/);

  writeSessionLog(home, 'session-missing-0001', path.dirname(runDir), runDir, {
    goal: { id: 'goal-1', revision: 2, objective: 'finish the run', phase: 'blocked', maxGoalRounds: 16 },
  });
  const blockedGoal = withHome(home, () => runGate(runDir, 'trace'));
  assert.equal(blockedGoal.ok, true, blockedGoal.errors.join('; '));

  state.status = 'superseded';
  fs.writeFileSync(stateFile, `${JSON.stringify(state, null, 2)}\n`, 'utf8');
  writeSessionLog(home, 'session-missing-0001', path.dirname(runDir), runDir, {
    goal: { id: 'goal-1', revision: 3, objective: 'finish the run', phase: 'active', maxGoalRounds: 16 },
  });
  const superseded = withHome(home, () => runGate(runDir, 'trace'));
  assert.equal(superseded.ok, false, 'a superseded run with an active goal must fail');
});

test('trace gate reports an unreadable state.json instead of throwing', () => {
  const runDir = freshRun();
  fs.writeFileSync(path.join(runDir, 'state.json'), '{not json', 'utf8');
  const result = runGate(runDir, 'trace');
  assert.equal(result.ok, false);
  assert.match(result.errors.join('; '), /^state: /);
});

test('attachSession rejects a malformed session id', () => {
  const runDir = freshRun();
  assert.throws(() => attachSession(runDir, 'not a session id'), /invalid session id/);
});

test('writeTrace derives TRACE.md in place and names it non-authoritative', () => {
  const runDir = freshRun();
  const file = writeTrace(runDir);
  assert.equal(file, path.join(runDir, 'TRACE.md'));
  const text = fs.readFileSync(file, 'utf8');
  assert.match(text, /Derived projection\. Do not edit/);
  assert.match(text, /session_id: session-missing-0001/);
});

test('traceEvents degrades to an empty timeline when the log is unreadable', () => {
  const runDir = freshRun();
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-home-'));
  const dir = path.join(home, 'sessions', '--group--', 'session-missing-0001');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'session.v4.jsonl.zstd'), Buffer.from('not zstd'));
  withHome(home, () => {
    assert.deepEqual(traceEvents(runDir), []);
  });
});

test('the derived trace keeps the machine out of the case', () => {
  const runDir = freshRun();
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-trace-home-'));
  const file = withHome(home, () => writeTrace(runDir));
  const text = fs.readFileSync(file, 'utf8');
  assert.match(text, /\$DSH_HOME\/sessions/);
  assert.equal(text.includes(home), false, 'TRACE.md carries the absolute DSH home');
  assert.equal(text.includes(os.homedir()), false, 'TRACE.md carries the OS home');
});

test('portableCaseText rewrites the case root, the DSH home, and the OS home', () => {
  const runDir = '/tmp/bsim-portable-case';
  const previous = process.env.DSH_HOME;
  try {
    process.env.DSH_HOME = '/tmp/bsim-portable-home';
    assert.equal(portableCaseText(runDir, `${runDir}/state.json`), './state.json');
    assert.equal(portableCaseText(runDir, '/tmp/bsim-portable-home/sessions/a'), '$DSH_HOME/sessions/a');
    assert.equal(portableCaseText(runDir, path.join(os.homedir(), 'notes.md')), '~/notes.md');
  } finally {
    if (previous === undefined) delete process.env.DSH_HOME;
    else process.env.DSH_HOME = previous;
  }
});

test('attachSession refuses legacy, unbound, foreign, and cwd-less sessions', () => {
  const runDir = freshRun();
  const workspace = path.dirname(runDir);
  const other = path.join(workspace, 'other-run');
  fs.mkdirSync(other, { recursive: true });
  const writeLog = (id, events) => {
    const dir = path.join(workspace, 'home', 'sessions', '--group--', id);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'session.v4.jsonl'), `${events.map((event) => JSON.stringify(event)).join('\n')}\n`);
  };
  writeLog('session-legacy-0001', [{ type: 'session', id: 'session-legacy-0001', cwd: runDir }]);
  writeLog('session-unbound-0001', [{ type: 'session', id: 'session-unbound-0001', cwd: workspace }]);
  writeLog('session-foreign-0001', [
    { type: 'session', id: 'session-foreign-0001', cwd: workspace },
    { type: 'working-directory/change', data: { cwd: other } },
  ]);
  writeLog('session-nocwd-0001', [{ type: 'session', id: 'session-nocwd-0001' }]);
  withHome(path.join(workspace, 'home'), () => {
    assert.throws(() => attachSession(runDir, 'session-legacy-0001'), /legacy-cwd-is-run/);
    assert.throws(() => attachSession(runDir, 'session-unbound-0001'), /not yet bound/);
    assert.throws(() => attachSession(runDir, 'session-foreign-0001'), /working in/);
    assert.throws(() => attachSession(runDir, 'session-nocwd-0001'), /no session\.cwd/);
  });
});

test('traceRun names a legacy cwd-is-run session as the gate failure it is', () => {
  const runDir = freshRun();
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-home-'));
  const dir = path.join(home, 'sessions', '--group--', 'session-missing-0001');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'session.v4.jsonl'), `${JSON.stringify({ type: 'session', id: 'session-missing-0001', cwd: runDir })}\n`);
  withHome(home, () => {
    const text = traceRun(runDir);
    assert.match(text, /legacy cwd-is-run/);
    assert.match(text, /trace gate rejects it/);
  });
});

test('a closed run keeps its projection when the home is gone', () => {
  // The session log lives in the DSH home, not in the run bundle. Freezing the
  // projection at close is what lets a delivered run still say what happened
  // after the home is cleared, without copying the raw log into a user project.
  const runDir = freshRun();
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-home-'));
  writeSessionLog(home, 'session-missing-0001', path.dirname(runDir), runDir);

  const written = withHome(home, () => freezeTraceSummary(runDir));
  assert.ok(written && written.endsWith('logs/session-summary.json'), 'closing a run must freeze the projection');

  const frozen = readTraceSummary(runDir);
  assert.equal(frozen.schema, 1);
  assert.ok(frozen.frozen_at, 'the frozen record must say when it was taken');
  assert.ok(frozen.source.log, 'the frozen record must name the log it came from');
  assert.ok(frozen.summary.counts.turns >= 1);

  // With the log still readable the live log wins and the frozen one stays quiet.
  const live = withHome(home, () => traceRun(runDir));
  assert.doesNotMatch(live, /frozen into the run/);

  // Clear the home, keep the run: the run must still answer.
  fs.rmSync(home, { recursive: true, force: true });
  const after = withHome(home, () => traceRun(runDir));
  assert.match(after, /The session log is gone\. These are the facts frozen into the run at/);
  assert.doesNotMatch(after, /symptoms unavailable/);
});

test('the trace page reports an escaping FINAL as absent instead of throwing', () => {
  const runDir = freshRun();
  fs.mkdirSync(path.join(runDir, 'deliverables'), { recursive: true });
  const outside = path.join(path.dirname(runDir), 'outside-final.md');
  fs.writeFileSync(outside, '# FINAL\n', 'utf8');
  fs.symlinkSync(outside, path.join(runDir, 'deliverables/FINAL.md'), 'file');

  const text = traceRun(runDir);
  assert.match(text, /FINAL: absent \(leaves the case\)/);
});

test('trace gate rejects a session whose assistant/message contains only reasoning blocks', () => {
  const runDir = freshRun();
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-trace-reasoning-'));
  const dir = path.join(home, 'sessions', '--group--', 'session-missing-0001');
  fs.mkdirSync(dir, { recursive: true });
  const events = [
    { type: 'session', id: 'session-missing-0001', agentPreset: 'lead', cwd: path.dirname(runDir) },
    { type: 'working-directory/change', data: { cwd: runDir } },
    { type: 'request/header', data: { header: { tools: [{ name: 'ask_user_question' }, { name: 'present' }] } } },
    { type: 'assistant/message', data: { message: { content: [{ type: 'reasoning', text: 'internal reasoning only' }] } } },
    { type: 'turn/end' },
  ];
  fs.writeFileSync(path.join(dir, 'session.v4.jsonl'), `${events.map((event) => JSON.stringify(event)).join('\n')}\n`, 'utf8');
  const result = withHome(home, () => runGate(runDir, 'trace'));
  assert.equal(result.ok, false);
  assert.match(result.errors.join('; '), /assistant/i);
});
