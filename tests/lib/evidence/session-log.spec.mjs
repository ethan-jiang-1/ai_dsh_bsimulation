import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { findSessionDir, findSessionEvent, forEachSessionEvent, hasSessionLog, listChildSubagents, readEvents, readSessionHeader, readSessionText, sessionTimeline, summarizeSessionLog } from '../../../packages/bizsim-pack/src/lib/session-log.mjs';
import { buildProcessDetail } from '../../../packages/bizsim-pack/src/cockpit/process.mjs';
import { publishRun } from '../../../packages/bizsim-pack/src/lib/publish.mjs';
import { freezeTraceSummary, readTraceSummary } from '../../../packages/bizsim-pack/src/lib/trace.mjs';
import { freshRun, withHome } from '../../helpers/run.mjs';
import { mutateState, readState } from '../../../packages/bizsim-pack/src/lib/state.mjs';

const events = [
  { type: 'session', agentPreset: 'lead' },
  { type: 'system/message', data: { message: { content: [{ type: 'text', text: '你是 BizSim 的推演主编（Lead）。' }] } } },
  { type: 'request/header', data: { header: { tools: [{ name: 'ask_user_question' }, { name: 'present' }, { name: 'analyst' }, { name: 'critic' }, { name: 'panelist' }, { name: 'validator' }] } } },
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

test('summaries keep the last assistant text and the last tool error', () => {
  const file = tempFile('session.v4.jsonl');
  const events = [
    { type: 'assistant/message', data: { message: { content: [{ type: 'text', text: 'first' }] } } },
    { type: 'tool/result', data: { message: { isError: true, content: [{ type: 'text', text: 'file not found: x.md' }] } } },
    { type: 'assistant/message', data: { message: { content: [{ type: 'text', text: 'second' }] } } },
  ];
  fs.writeFileSync(file, `${events.map((event) => JSON.stringify(event)).join('\n')}\n`, 'utf8');
  const summary = summarizeSessionLog(file);
  assert.equal(summary.lastAssistant, 'second');
  assert.match(summary.lastError, /file not found/);
  assert.equal(summary.counts.toolErrors, 1);
});

test('sessionTimeline keeps the symptom rows and tags tool errors', () => {
  const file = tempFile('session.v4.jsonl');
  const events = [
    { type: 'session', cwd: '/tmp/run' },
    { type: 'turn/start' },
    { type: 'tool/call', data: { message: { name: 'read_file' } } },
    { type: 'tool/result', data: { message: { isError: true, content: [{ type: 'text', text: 'no such file' }] } } },
    { type: 'assistant/message', data: { message: { content: [{ type: 'text', text: 'Giving up.' }] } } },
    { type: 'turn/end' },
    { type: 'step/start' },
  ];
  fs.writeFileSync(file, `${events.map((event) => JSON.stringify(event)).join('\n')}\n`, 'utf8');
  const rows = sessionTimeline(file);
  assert.deepEqual(rows.map((row) => row.type), ['session', 'turn/start', 'tool/call', 'tool/result', 'assistant/message', 'turn/end']);
  assert.match(rows.find((row) => row.type === 'tool/result').detail, /^ERROR no such file/);
  assert.match(rows.find((row) => row.type === 'tool/call').detail, /read_file/);
});

test('sessionTimeline includes prompts, tool arguments, and present records', () => {
  const file = tempFile('session.v4.jsonl');
  const events = [
    { type: 'user/message', data: { message: { content: [{ type: 'text', text: 'answer A' }] } } },
    { type: 'tool/call', data: { message: { name: 'read_file', input: { path: 'basis/BASIS.md' } } } },
    { type: 'deliverables/presented', data: { files: [{ path: '/run/deliverables/FINAL.md' }] } },
    { type: 'turn/failed' },
  ];
  fs.writeFileSync(file, `${events.map((event) => JSON.stringify(event)).join('\n')}\n`, 'utf8');
  const rows = sessionTimeline(file);
  assert.ok(rows.some((row) => row.type === 'user/message' && /answer A/.test(row.detail)));
  assert.ok(rows.some((row) => row.type === 'tool/call' && /basis\/BASIS\.md/.test(row.detail)));
  assert.ok(rows.some((row) => row.type === 'deliverables/presented' && /FINAL\.md/.test(row.detail)));
  const summary = summarizeSessionLog(file);
  assert.equal(summary.lastTurnOutcome, 'failed');
  assert.equal(summary.turnEnded, false);
});

test('a reasoning block is not mistaken for the visible assistant answer', () => {
  const file = tempFile('session.v4.jsonl');
  const events = [
    {
      type: 'assistant/message',
      data: {
        message: {
          content: [
            { type: 'reasoning', text: 'The user asked for a token; I should answer exactly.' },
            { type: 'text', text: 'BIZSIM-VISIBLE-OK' },
          ],
        },
      },
    },
  ];
  fs.writeFileSync(file, `${events.map((event) => JSON.stringify(event)).join('\n')}\n`, 'utf8');
  const summary = summarizeSessionLog(file);
  assert.equal(summary.lastAssistant, 'BIZSIM-VISIBLE-OK');
  assert.equal(summary.assistantText, 'BIZSIM-VISIBLE-OK');
});

test('readSessionHeader skips junk and returns null without a session row', () => {
  const file = tempFile('session.v4.jsonl');
  fs.writeFileSync(file, 'not json\n{"type":"turn/start"}\n{"type":"session","agentPreset":"lead"}\n');
  assert.equal(readSessionHeader(file).agentPreset, 'lead');

  fs.writeFileSync(file, '{"type":"turn/start"}\n');
  assert.equal(readSessionHeader(file), null);

  const bad = tempFile('session.v4.jsonl.zstd');
  fs.writeFileSync(bad, 'not zstd');
  assert.throws(() => readSessionHeader(bad), /bad zstd framing/);
});

test('summary walks nested content shapes and an aborted turn', () => {
  const file = tempFile('session.v4.jsonl');
  const events = [
    { type: 'assistant/message', data: { message: { content: { text: 'object text' } } } },
    { type: 'assistant/message', data: { message: { content: { content: [{ type: 'text', text: 'nested text' }] } } } },
    { type: 'assistant/message', data: { message: { message: 'message text' } } },
    { type: 'assistant/message', data: { message: { content: [{ type: 'reasoning', text: 'only reasoning' }] } } },
    { type: 'turn/aborted' },
  ];
  fs.writeFileSync(file, `${events.map((event) => JSON.stringify(event)).join('\n')}\n`, 'utf8');
  const summary = summarizeSessionLog(file);
  assert.equal(summary.lastAssistant, 'message text');
  assert.equal(summary.lastTurnOutcome, 'aborted');
  assert.equal(summary.counts.aborted, 1);
});

test('the streaming reader visits in order and stops early', () => {
  const file = tempFile('session.v4.jsonl');
  fs.writeFileSync(file, body, 'utf8');
  const seen = [];
  const result = forEachSessionEvent(file, (event) => {
    seen.push(event.type);
    return seen.length < 3;
  });
  assert.deepEqual(seen, ['session', 'system/message', 'request/header']);
  assert.equal(result.stopped, true);
  assert.equal(result.events, 3);

  assert.equal(findSessionEvent(file, (event) => event.type === 'turn/end')?.type, 'turn/end');
});

test('a line longer than the read chunk parses once', () => {
  const file = tempFile('session.v4.jsonl');
  const huge = 'x'.repeat(1536 * 1024);
  const line = JSON.stringify({ type: 'tool/result', seq: 1, data: { text: huge } });
  fs.writeFileSync(file, `${JSON.stringify({ type: 'session', agentPreset: 'lead' })}\n${line}\n`, 'utf8');
  const summary = summarizeSessionLog(file);
  assert.equal(summary.eventCount, 2);
  assert.equal(summary.skippedLines, 0);
});

test('a line split across zstd frames parses once', () => {
  const file = tempFile('session.v4.jsonl.zstd');
  const line = `${JSON.stringify({ type: 'tool/result', seq: 7, data: { text: 'split-me' } })}\n`;
  const cut = Math.floor(line.length / 2);
  const first = zlib.zstdCompressSync(Buffer.from(line.slice(0, cut)));
  const second = zlib.zstdCompressSync(Buffer.from(line.slice(cut)));
  fs.writeFileSync(file, Buffer.concat([first, second]));
  const seen = [];
  const result = forEachSessionEvent(file, (event) => {
    seen.push(event.seq);
  });
  assert.equal(result.events, 1);
  assert.deepEqual(seen, [7]);
});

test('skips non-object JSONL rows such as null, scalars, and arrays without crashing', () => {
  const file = tempFile('non-object-rows.v4.jsonl');
  const rows = [
    JSON.stringify({ type: 'session', cwd: '/tmp/ws', agentPreset: 'lead' }),
    'null',
    '123',
    '"text"',
    '[]',
    JSON.stringify({ type: 'assistant/message', data: { message: { content: [{ type: 'text', text: 'ok' }] } } }),
    JSON.stringify({ type: 'turn/end' }),
  ];
  fs.writeFileSync(file, `${rows.join('\n')}\n`, 'utf8');

  const summary = summarizeSessionLog(file);
  assert.equal(summary.skippedLines, 4);
  assert.equal(summary.eventCount, 3);
  assert.equal(summary.turnEnded, true);
  assert.equal(sessionTimeline(file).length, 3);
  assert.equal(findSessionEvent(file, (event) => event.type === 'turn/end')?.type, 'turn/end');
});

test('listChildSubagents and process projection discover bare-UUID DSH subagent sessions', () => {
  const sessionsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-uuid-sub-'));
  const groupDir = path.join(sessionsDir, '--workspace-group--');
  const childId = '77d549fe-2627-47ed-8c0f-bac0a694d251';
  const childDir = path.join(groupDir, childId);
  const parentDir = path.join(groupDir, 'session-lead-1');
  const junkDir = path.join(groupDir, 'not-a-session-dir');
  fs.mkdirSync(childDir, { recursive: true });
  fs.mkdirSync(parentDir, { recursive: true });
  fs.mkdirSync(junkDir, { recursive: true });
  // DSH records each direct local child as one `subagent/catalog` event on the
  // parent; that record, not a home-wide scan, is the candidate set.
  fs.writeFileSync(path.join(parentDir, 'session.v4.jsonl'), [
    JSON.stringify({ type: 'session', version: 4, id: 'session-lead-1', cwd: '/tmp/ws' }),
    JSON.stringify({
      type: 'subagent/catalog',
      data: { version: 0, childId, childCreatedAt: 1, mode: 'continuable', label: 'PEV-A validation iter-2' },
    }),
  ].join('\n') + '\n', 'utf8');
  fs.writeFileSync(path.join(childDir, 'session.v4.jsonl'), [
    JSON.stringify({
      type: 'session',
      version: 4,
      id: childId,
      cwd: '/tmp/ws',
      origin: 'subagent',
      parentSession: 'session-lead-1',
      delegationDepth: 1,
      agentPreset: 'validator',
    }),
    JSON.stringify({
      type: 'subagent/descriptor',
      seq: 1,
      data: { label: 'PEV-A validation iter-2', mode: 'continuable' },
    }),
  ].join('\n') + '\n', 'utf8');
  fs.writeFileSync(path.join(junkDir, 'session.v4.jsonl'), JSON.stringify({
    type: 'session',
    id: 'not-a-session-dir',
    origin: 'subagent',
    parentSession: 'session-lead-1',
    agentPreset: 'validator',
  }) + '\n', 'utf8');

  assert.equal(findSessionDir(childId, sessionsDir), childDir);
  assert.equal(hasSessionLog(childId, { sessionsDir }), true);
  assert.equal(hasSessionLog('not-a-session-dir', { sessionsDir }), false);

  const children = listChildSubagents('session-lead-1', { sessionsDir });
  assert.deepEqual(children, [
    { sessionId: childId, mode: 'continuable', role: 'PEV-A validation iter-2' },
  ]);

  const runDir = freshRun({ type: 'stress_test' });
  mutateState(runDir, (state) => {
    state.session_id = 'session-lead-1';
  });
  const detail = buildProcessDetail(runDir, readState(runDir), { sessionsDir });
  assert.deepEqual(detail.subagents, [
    { sessionId: childId, mode: 'continuable', role: 'PEV-A validation iter-2', available: true },
  ]);
});

test('summarizeSessionLog excludes reasoning blocks from assistantText/lastAssistant and publish refreshes frozen summary', () => {
  const file = tempFile('session.v4.jsonl');
  const logEvents = [
    { type: 'session', agentPreset: 'lead' },
    { type: 'assistant/message', data: { message: { content: [{ type: 'reasoning', text: 'hidden prelude' }, { type: 'text', text: 'visible reply' }] } } },
    { type: 'assistant/message', data: { message: { content: [{ type: 'reasoning', text: 'secret internal thought' }] } } },
    { type: 'assistant/message', data: { message: { content: [{ type: 'thinking', text: 'more hidden thinking' }] } } },
    { type: 'subagent/catalog', data: { version: 0, childId: 'child-1', childCreatedAt: 1, mode: 'one-shot', label: 'analyst' } },
    { type: 'subagent/catalog', data: { version: 0, childId: 'child-2', childCreatedAt: 2, mode: 'one-shot', label: 'critic' } },
    { type: 'subagent/catalog', data: { version: 0, childId: 'child-1', childCreatedAt: 1, mode: 'one-shot', label: 'analyst' } },
    { type: 'turn/end' },
  ];
  fs.writeFileSync(file, `${logEvents.map((event) => JSON.stringify(event)).join('\n')}\n`, 'utf8');
  const summary = summarizeSessionLog(file);
  assert.equal(summary.lastAssistant, 'visible reply');
  assert.equal(summary.assistantText, 'visible reply');
  assert.doesNotMatch(summary.assistantText, /hidden prelude|secret internal thought|more hidden thinking/);
  assert.equal(summary.counts.teamMembers, 2);

  const runDir = freshRun();
  mutateState(runDir, (state) => {
    state.phase = 'closed';
    state.status = 'closed_unpublished';
    state.session_id = 'session-publish-sync-1';
  });
  const finalPath = path.join(runDir, 'deliverables/FINAL.md');
  fs.mkdirSync(path.dirname(finalPath), { recursive: true });
  fs.writeFileSync(finalPath, '# FINAL\n\n- outcome_kind: adopted\n\nbody\n', 'utf8');

  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-pub-freeze-'));
  const logDir = path.join(home, 'sessions', '--group--', 'session-publish-sync-1');
  fs.mkdirSync(logDir, { recursive: true });
  const logFile = path.join(logDir, 'session.v4.jsonl');
  const initialEvents = [
    { type: 'session', id: 'session-publish-sync-1', agentPreset: 'lead', cwd: path.dirname(path.dirname(runDir)) },
    { type: 'working-directory/change', data: { cwd: runDir } },
    { type: 'assistant/message', data: { message: { content: [{ type: 'text', text: 'brief presented' }] } } },
    { type: 'goal/change', data: { goal: { id: 'goal-1', revision: 1, objective: 'finish run', phase: 'active', maxGoalRounds: 16 }, roundsStarted: 1 } },
  ];
  fs.writeFileSync(logFile, `${initialEvents.map((event) => JSON.stringify(event)).join('\n')}\n`, 'utf8');
  withHome(home, () => freezeTraceSummary(runDir));
  const before = readTraceSummary(runDir);
  assert.equal(before.summary.turnEnded, false);
  assert.equal(before.summary.goal.phase, 'active');

  const trailingEvents = [
    { seq: 10, type: 'deliverables/presented', data: { files: [{ path: finalPath, description: 'brief' }] } },
    { seq: 11, type: 'goal/change', data: { goal: { id: 'goal-1', revision: 2, objective: 'finish run', phase: 'complete', maxGoalRounds: 16 }, roundsStarted: 2 } },
    { seq: 12, type: 'turn/end' },
  ];
  fs.appendFileSync(logFile, `${trailingEvents.map((event) => JSON.stringify(event)).join('\n')}\n`, 'utf8');
  withHome(home, () => publishRun(runDir));
  const after = readTraceSummary(runDir);
  assert.equal(after.summary.turnEnded, true);
  assert.equal(after.summary.counts.turns, 1);
  assert.equal(after.summary.goal.phase, 'complete');
});
