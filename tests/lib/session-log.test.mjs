import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { readEvents, readSessionText, summarizeSessionLog } from '../../packages/bizsim-pack/src/lib/session-log.mjs';

const events = [
  { type: 'session', agentPreset: 'lead' },
  { type: 'system/message', data: { message: { content: [{ type: 'text', text: '你是 BizSim 的推演主编（Lead）。' }] } } },
  { type: 'request/header', data: { header: { tools: [{ name: 'ask_user_question' }, { name: 'present' }, { name: 'spawn_teammate' }] } } },
  { type: 'assistant/message', data: { message: { content: [{ type: 'text', text: 'OK' }] } } },
  { type: 'turn/end' },
];
const body = `${events.map((event) => JSON.stringify(event)).join('\n')}\n`;

function tempFile(name) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-session-'));
  return path.join(dir, name);
}

test('reads a multi-frame zstd session log', () => {
  const file = tempFile('session.v4.jsonl.zstd');
  const first = zlib.zstdCompressSync(Buffer.from(body.slice(0, 40)));
  const second = zlib.zstdCompressSync(Buffer.from(body.slice(40)));
  fs.writeFileSync(file, Buffer.concat([first, second]));

  assert.equal(readSessionText(file), body);
  assert.equal(readEvents(file).length, events.length);

  const summary = summarizeSessionLog(file);
  assert.equal(summary.agentPreset, 'lead');
  assert.equal(summary.turnEnded, true);
  assert.match(summary.systemText, /BizSim|推演主编/);
  assert.equal(summary.assistantText.trim(), 'OK');
});

test('rejects a zstd file with bad framing', () => {
  const file = tempFile('bad.zstd');
  fs.writeFileSync(file, Buffer.from('not a zstd frame at all'));
  assert.throws(() => readSessionText(file), /bad zstd framing/);
});

test('summarizes execution symptoms and reports skipped lines', () => {
  const file = tempFile('session.v4.jsonl');
  const noisy = [
    { type: 'session', agentPreset: 'lead', cwd: '/tmp/run' },
    { type: 'turn/start' },
    { type: 'tool/result', data: { message: { isError: true } } },
    { type: 'tool/result', data: { message: { isError: false } } },
    { type: 'llm/retry' },
    { type: 'permission/preset' },
    { type: 'turn/end' },
    { type: 'turn/end' },
  ];
  fs.writeFileSync(file, `${noisy.map((event) => JSON.stringify(event)).join('\n')}\n{not json\n`, 'utf8');

  const summary = summarizeSessionLog(file);
  assert.equal(summary.skippedLines, 1);
  assert.equal(summary.counts.toolErrors, 1);
  assert.equal(summary.counts.retries, 1);
  assert.equal(summary.counts.permissions, 1);
  assert.equal(summary.counts.turns, 2);
  assert.equal(summary.cwd, '/tmp/run');
});
