import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.mjs';
import { mutateState, readState } from '../../../packages/bizsim-pack/src/lib/state.mjs';
import { attachSession } from '../../../packages/bizsim-pack/src/lib/trace.mjs';
import { installSessionLink } from '../../../packages/bizsim-pack/src/host/session-link.mjs';
import { BP } from '../../helpers/paths.mjs';

const EVENTS = [
  { type: 'session', id: 'session-link-0001', agentPreset: 'lead', cwd: null },
  { type: 'system/message', data: { message: { role: 'system', content: [{ type: 'text', text: 'Lead.' }] } } },
  { type: 'request/header', data: { header: { tools: [{ name: 'ask_user_question' }, { name: 'present' }] } } },
  { type: 'assistant/message', data: { message: { role: 'assistant', content: [{ type: 'text', text: 'ok' }] } } },
  { type: 'turn/end' },
];

function writeSessionLog(home, sessionId, workspace, run) {
  const dir = path.join(home, 'sessions', '--group--', sessionId);
  fs.mkdirSync(dir, { recursive: true });
  const events = [];
  for (const event of EVENTS) {
    if (event.type === 'session') {
      events.push({ ...event, cwd: workspace });
      events.push({ type: 'working-directory/change', data: { cwd: run } });
    } else {
      events.push(event);
    }
  }
  fs.writeFileSync(path.join(dir, 'session.v4.jsonl'), `${events.map((event) => JSON.stringify(event)).join('\n')}\n`, 'utf8');
}

function harness() {
  const handlers = new Map();
  const warnings = [];
  const ctx = {
    on: (event, handler) => handlers.set(event, handler),
    logger: { warn: (text) => warnings.push(text) },
  };
  return { ctx, handlers, warnings };
}

/** A harness whose effective working directory can change between events. */
function harnessWithRun(current) {
  const handlers = new Map();
  const warnings = [];
  const ctx = {
    on: (event, handler) => handlers.set(event, handler),
    logger: { warn: (text) => warnings.push(text) },
    get: (name) => (name === 'workingDirectory' ? { get: () => current() } : undefined),
  };
  return { ctx, handlers, warnings };
}

function withHome(home, fn) {
  const previous = process.env.DSH_HOME;
  process.env.DSH_HOME = home;
  try {
    return fn();
  } finally {
    if (previous === undefined) delete process.env.DSH_HOME;
    else process.env.DSH_HOME = previous;
  }
}

function project() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-link-'));
  const workspace = path.join(root, 'project');
  const run = path.join(workspace, 'runs', 'case-lead');
  fs.mkdirSync(workspace, { recursive: true });
  initRun({ runDir: run, bpPath: BP, runType: 'decision_review', question: 'Q?' });
  return { root, workspace, run, home: path.join(root, 'home') };
}

test('a session created on the project workspace links through the bsim writer', () => {
  const { workspace, run, home } = project();
  writeSessionLog(home, 'session-link-0001', workspace, run);
  const { ctx, handlers } = harness();
  installSessionLink(ctx);

  assert.equal(typeof handlers.get('session/created'), 'function', 'the module registers one session/created handler');
  withHome(home, () => handlers.get('session/created')({ header: { id: 'session-link-0001', cwd: workspace } }));
  assert.equal(readState(run).session_id, 'session-link-0001');
});

test('a wrong workspace or working directory stays unlinked with a warning and never throws', () => {
  const { workspace, run, home, root } = project();
  const elsewhere = path.join(root, 'elsewhere');
  fs.mkdirSync(elsewhere, { recursive: true });
  writeSessionLog(home, 'session-link-0002', elsewhere, path.join(elsewhere, 'runs', 'case-other'));

  const { ctx, handlers, warnings } = harness();
  installSessionLink(ctx);
  withHome(home, () => {
    handlers.get('session/created')({ header: { id: 'session-link-0002', cwd: workspace } });
    handlers.get('session/created')({ header: { id: 'session-link-0003', cwd: workspace } });
    handlers.get('session/created')({ header: {} });
  });
  assert.equal(readState(run).session_id ?? null, null, 'no link without a provable workspace + run match');
  assert.ok(warnings.length >= 2, `expected recovery warnings, got ${JSON.stringify(warnings)}`);
});

test('repeated created events attach the same session idempotently', () => {
  const { workspace, run, home } = project();
  writeSessionLog(home, 'session-link-0004', workspace, run);
  const { ctx, handlers } = harness();
  installSessionLink(ctx);
  withHome(home, () => {
    handlers.get('session/created')({ header: { id: 'session-link-0004', cwd: workspace } });
    const linked = readState(run);
    handlers.get('session/created')({ header: { id: 'session-link-0004', cwd: workspace } });
    assert.equal(readState(run).revision, linked.revision, 'repeating the same id is a no-op');
  });
  assert.equal(readState(run).session_id, 'session-link-0004');
});

test('a different session cannot steal a run that already has an owner', () => {
  const { workspace, run, home } = project();
  mutateState(run, (state) => { state.session_id = 'session-owner-0001'; });
  writeSessionLog(home, 'session-second-0002', workspace, run);
  const { ctx, handlers, warnings } = harness();
  installSessionLink(ctx);

  withHome(home, () => {
    handlers.get('session/event')({ header: { id: 'session-second-0002', cwd: workspace } }, { type: 'turn/start' });
    assert.throws(
      () => attachSession(run, 'session-second-0002'),
      /already linked to session-owner-0001/,
    );
    const refused = warnings.length;
    handlers.get('session/event')({ header: { id: 'session-second-0002', cwd: workspace } }, { type: 'turn/end' });
    assert.equal(warnings.length, refused, 'a refused owner is settled, not retried on every event');
  });

  assert.equal(readState(run).session_id, 'session-owner-0001');
  assert.ok(warnings.some((text) => /session link refused/.test(text)), 'the auto-link reports the refusal');
});

test('a refused run does not stop a session from linking its own later case', () => {
  const { workspace, run: owned, home } = project();
  mutateState(owned, (state) => { state.session_id = 'session-owner-0001'; });
  const ownRun = path.join(workspace, 'runs', 'case-second');
  let current = owned;
  const { ctx, handlers, warnings } = harnessWithRun(() => current);
  installSessionLink(ctx);
  writeSessionLog(home, 'session-second-0002', workspace, owned);
  withHome(home, () => handlers.get('session/event')({ header: { id: 'session-second-0002', cwd: workspace } }, { type: 'turn/start' }));
  assert.equal(readState(owned).session_id, 'session-owner-0001');
  assert.ok(warnings.some((text) => /session link refused/.test(text)), 'the foreign run is reported once');

  initRun({ runDir: ownRun, bpPath: BP, runType: 'quick_review', question: 'Q?' });
  writeSessionLog(home, 'session-second-0002', workspace, ownRun);
  current = ownRun;
  withHome(home, () => handlers.get('session/event')({ header: { id: 'session-second-0002', cwd: workspace } }, { type: 'turn/start' }));
  assert.equal(readState(ownRun).session_id, 'session-second-0002', 'a refused run must not settle the session');
});

test('a session with no case at the first event links after the case is created', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-link-later-'));
  const workspace = path.join(root, 'project');
  const run = path.join(workspace, 'runs', 'case-later');
  const home = path.join(root, 'home');
  fs.mkdirSync(workspace, { recursive: true });
  writeSessionLog(home, 'session-later-0001', workspace, run);
  const { ctx, handlers } = harness();
  installSessionLink(ctx);

  withHome(home, () => {
    handlers.get('session/event')({ header: { id: 'session-later-0001', cwd: workspace } }, { type: 'turn/start' });
    assert.equal(fs.existsSync(path.join(run, 'state.json')), false, 'no case yet: nothing to link');
    initRun({ runDir: run, bpPath: BP, runType: 'quick_review', question: 'Q?' });
    handlers.get('session/event')({ header: { id: 'session-later-0001', cwd: workspace } }, { type: 'turn/start' });
  });

  assert.equal(readState(run).session_id, 'session-later-0001');
});

test('a session created before its log exists links on the first session event', () => {
  const { workspace, run, home } = project();
  const { ctx, handlers, warnings } = harness();
  installSessionLink(ctx);
  const session = { header: { id: 'session-order-0001', cwd: workspace } };

  // 1. session/created fires before the log is readable: stays unlinked, warns.
  withHome(home, () => handlers.get('session/created')(session));
  assert.equal(readState(run).session_id ?? null, null);
  assert.ok(warnings.some((text) => /session link pending/.test(text)), 'the pending state is reported, not swallowed');

  // 2. The log lands; the first session event retries and links.
  writeSessionLog(home, 'session-order-0001', workspace, run);
  withHome(home, () => handlers.get('session/event')(session, { type: 'turn/start' }));
  assert.equal(readState(run).session_id, 'session-order-0001');

  // 3. Later events are no-ops (settled).
  withHome(home, () => handlers.get('session/event')(session, { type: 'turn/end' }));
  assert.equal(readState(run).session_id, 'session-order-0001');
});
