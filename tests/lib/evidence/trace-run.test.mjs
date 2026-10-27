import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { attachSession, findWorkspaceSessions, traceFacts, traceRun } from '../../../packages/bizsim-pack/src/lib/trace.mjs';
import { freshRun, withHome } from '../../helpers/run.mjs';

test('traceRun projects symptoms from a real session log', () => {
  const runDir = freshRun({ type: 'quick_review' });
  withHome(undefined, () => attachSession(runDir, 'session-trace-0001'));
  const home = path.join(path.dirname(runDir), 'home');
  const dir = path.join(home, 'sessions', '--group--', 'session-trace-0001');
  fs.mkdirSync(dir, { recursive: true });
  const events = [
    { type: 'session', id: 'session-trace-0001', agentPreset: 'lead', cwd: runDir },
    { type: 'system/message', data: { message: { content: [{ type: 'text', text: '你是 BizSim 的推演主编（Lead）。' }] } } },
    { type: 'request/header', data: { header: { tools: [{ name: 'ask_user_question' }, { name: 'present' }, { name: 'spawn_teammate' }] } } },
    { type: 'tool/result', data: { message: { isError: true, content: [{ type: 'text', text: 'missing file: basis.json' }] } } },
    { type: 'assistant/message', data: { message: { content: [{ type: 'text', text: 'Could not read the basis.' }] } } },
    { type: 'turn/end' },
  ];
  fs.writeFileSync(path.join(dir, 'session.v4.jsonl'), `${events.map((event) => JSON.stringify(event)).join('\n')}\n`, 'utf8');

  const text = withHome(home, () => traceRun(runDir));
  assert.match(text, /## Execution symptoms/);
  assert.match(text, /session cwd: this case/);
  assert.ok(!text.includes(runDir), 'TRACE must not write an absolute case path');
  assert.match(text, /tool errors: 1/);
  assert.match(text, /missing file: basis\.json/);
  assert.match(text, /Could not read the basis/);
  assert.ok(text.indexOf('## Execution symptoms') < text.indexOf('## Human decisions'));

  const facts = withHome(home, () => traceFacts(runDir));
  assert.equal(facts.summary.counts.toolErrors, 1);
  assert.match(facts.summary.lastError, /basis\.json/);
});

function writeSession(home, sessionId, cwd) {
  const dir = path.join(home, 'sessions', '--group--', sessionId);
  fs.mkdirSync(dir, { recursive: true });
  const events = [
    { type: 'session', id: sessionId, agentPreset: 'lead', cwd },
    { type: 'assistant/message', data: { message: { content: [{ type: 'text', text: 'ok' }] } } },
    { type: 'turn/end' },
  ];
  fs.writeFileSync(path.join(dir, 'session.v4.jsonl'), `${events.map((event) => JSON.stringify(event)).join('\n')}\n`, 'utf8');
}

test('findWorkspaceSessions separates linked from sibling sessions by log cwd', () => {
  const runDir = freshRun({ type: 'quick_review' });
  withHome(undefined, () => attachSession(runDir, 'session-linked-0001'));
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-orphans-'));
  writeSession(home, 'session-linked-0001', runDir);
  writeSession(home, 'session-sibling-0002', runDir);
  writeSession(home, 'session-elsewhere-0003', path.join(path.dirname(runDir), 'other-run'));

  const sessions = withHome(home, () => findWorkspaceSessions(runDir));
  assert.deepEqual(sessions.map((session) => session.id).sort(), ['session-linked-0001', 'session-sibling-0002']);
  const orphanIds = sessions.filter((session) => session.id !== 'session-linked-0001').map((session) => session.id);
  assert.deepEqual(orphanIds, ['session-sibling-0002']);
});
