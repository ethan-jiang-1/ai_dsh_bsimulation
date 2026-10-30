import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.mjs';
import { readState } from '../../../packages/bizsim-pack/src/lib/state.mjs';
import { installSessionLink } from '../../../packages/bizsim-pack/src/host/session-link.mjs';
import { BP } from '../../helpers/paths.mjs';

const EVENTS = [
  { type: 'session', id: 'session-link-0001', agentPreset: 'lead', cwd: null },
  { type: 'system/message', data: { message: { role: 'system', content: [{ type: 'text', text: 'Lead.' }] } } },
  { type: 'request/header', data: { header: { tools: [{ name: 'ask_user_question' }, { name: 'present' }] } } },
  { type: 'assistant/message', data: { message: { role: 'assistant', content: [{ type: 'text', text: 'ok' }] } } },
  { type: 'turn/end' },
];

function writeSessionLog(home, sessionId, cwd) {
  const dir = path.join(home, 'sessions', '--group--', sessionId);
  fs.mkdirSync(dir, { recursive: true });
  const events = EVENTS.map((event) => (event.type === 'session' ? { ...event, cwd } : event));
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

test('a session created on a case workspace links through the bsim writer', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-link-'));
  const home = path.join(root, 'home');
  const caseDir = path.join(root, 'case-lead');
  initRun({ runDir: caseDir, bpPath: BP, runType: 'decision_review', question: 'Q?' });
  writeSessionLog(home, 'session-link-0001', caseDir);
  const { ctx, handlers } = harness();
  installSessionLink(ctx);

  assert.equal(typeof handlers.get('session/created'), 'function', 'the module registers one session/created handler');
  withHome(home, () => handlers.get('session/created')({ header: { id: 'session-link-0001', cwd: caseDir } }));
  assert.equal(readState(caseDir).session_id, 'session-link-0001');
});

test('a wrong or unreadable cwd stays unlinked with a warning and never throws', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-link-'));
  const home = path.join(root, 'home');
  const caseDir = path.join(root, 'case-lead');
  initRun({ runDir: caseDir, bpPath: BP, runType: 'decision_review', question: 'Q?' });

  const elsewhere = path.join(root, 'elsewhere');
  fs.mkdirSync(elsewhere, { recursive: true });
  writeSessionLog(home, 'session-link-0002', elsewhere);

  const { ctx, handlers, warnings } = harness();
  installSessionLink(ctx);
  withHome(home, () => {
    handlers.get('session/created')({ header: { id: 'session-link-0002', cwd: caseDir } });
    handlers.get('session/created')({ header: { id: 'session-link-0003', cwd: caseDir } });
    handlers.get('session/created')({ header: {} });
  });
  assert.equal(readState(caseDir).session_id ?? null, null, 'no link without a provable cwd match');
  assert.ok(warnings.length >= 2, `expected recovery warnings, got ${JSON.stringify(warnings)}`);
});

test('repeated created events attach the same session idempotently', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-link-'));
  const home = path.join(root, 'home');
  const caseDir = path.join(root, 'case-lead');
  initRun({ runDir: caseDir, bpPath: BP, runType: 'decision_review', question: 'Q?' });
  writeSessionLog(home, 'session-link-0004', caseDir);
  const { ctx, handlers } = harness();
  installSessionLink(ctx);
  withHome(home, () => {
    handlers.get('session/created')({ header: { id: 'session-link-0004', cwd: caseDir } });
    handlers.get('session/created')({ header: { id: 'session-link-0004', cwd: caseDir } });
  });
  assert.equal(readState(caseDir).session_id, 'session-link-0004');
});

test('a session created before its log exists links on the first session event', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-link-'));
  const home = path.join(root, 'home');
  const caseDir = path.join(root, 'case-lead');
  initRun({ runDir: caseDir, bpPath: BP, runType: 'decision_review', question: 'Q?' });
  const { ctx, handlers, warnings } = harness();
  installSessionLink(ctx);
  const session = { header: { id: 'session-order-0001', cwd: caseDir } };

  // 1. session/created fires before the log is readable: stays unlinked, warns.
  withHome(home, () => handlers.get('session/created')(session));
  assert.equal(readState(caseDir).session_id ?? null, null);
  assert.ok(warnings.some((text) => /session link pending/.test(text)), 'the pending state is reported, not swallowed');

  // 2. The log lands; the first session event retries and links.
  writeSessionLog(home, 'session-order-0001', caseDir);
  withHome(home, () => handlers.get('session/event')(session, { type: 'turn/start' }));
  assert.equal(readState(caseDir).session_id, 'session-order-0001');

  // 3. Later events are no-ops (settled).
  withHome(home, () => handlers.get('session/event')(session, { type: 'turn/end' }));
  assert.equal(readState(caseDir).session_id, 'session-order-0001');
});
