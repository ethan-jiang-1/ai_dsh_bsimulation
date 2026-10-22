import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { attachSession, traceFacts, traceRun } from '../../packages/bizsim-pack/src/lib/trace.mjs';
import { freshRun } from '../helpers/run.mjs';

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

test('traceRun projects symptoms from a real session log', () => {
  const runDir = freshRun({ type: 'quick_review' });
  attachSession(runDir, 'session-trace-0001');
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
  assert.match(text, /tool errors: 1/);
  assert.match(text, /missing file: basis\.json/);
  assert.match(text, /Could not read the basis/);
  assert.ok(text.indexOf('## Execution symptoms') < text.indexOf('## Human decisions'));

  const facts = withHome(home, () => traceFacts(runDir));
  assert.equal(facts.summary.counts.toolErrors, 1);
  assert.match(facts.summary.lastError, /basis\.json/);
});
