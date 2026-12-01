import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { listChildSubagents } from '../../../packages/bizsim-pack/src/lib/session-log.mjs';

// A parent that is missing from this home makes the child discovery look at every
// candidate. Only the head of each candidate is needed to decide whether it is a
// child, so the tail must never be touched: a log whose first frame is valid and
// whose remainder is not a zstd frame still yields its child, and a whole-file
// reader would reject the candidate on that tail.
test('a candidate log is read from its head, not to its end', () => {
  const sessionsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-head-read-'));
  try {
    const groupDir = path.join(sessionsDir, '--workspace-group--');
    const childId = '77d549fe-2627-47ed-8c0f-bac0a694d251';
    const childDir = path.join(groupDir, childId);
    fs.mkdirSync(childDir, { recursive: true });
    const head = `${[
      {
        type: 'session',
        version: 4,
        id: childId,
        cwd: '/tmp/ws',
        origin: 'subagent',
        parentSession: 'session-lead-1',
        delegationDepth: 1,
        agentPreset: 'validator',
      },
      { type: 'subagent/descriptor', seq: 1, data: { label: 'PEV-A validation iter-2', mode: 'continuable' } },
    ].map((event) => JSON.stringify(event)).join('\n')}\n`;
    const tail = Buffer.alloc(2 * 1024 * 1024, 0x7f);
    fs.writeFileSync(
      path.join(childDir, 'session.v4.jsonl.zstd'),
      Buffer.concat([zlib.zstdCompressSync(Buffer.from(head)), tail]),
    );

    assert.deepEqual(listChildSubagents('session-lead-1', { sessionsDir }), [
      { sessionId: childId, mode: 'continuable', role: 'PEV-A validation iter-2' },
    ]);
  } finally {
    fs.rmSync(sessionsDir, { recursive: true, force: true });
  }
});

// A header frame can be larger than the row head. The reader grows its starting cap
// instead of reporting the candidate as unreadable, so a fat first frame is still a
// session rather than a hole in the listing.
test('a first frame larger than the row head is still read', () => {
  const sessionsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-head-grow-'));
  try {
    const groupDir = path.join(sessionsDir, '--workspace-group--');
    const childId = '1a2b3c4d-0000-4000-8000-000000000000';
    const childDir = path.join(groupDir, childId);
    fs.mkdirSync(childDir, { recursive: true });
    const header = {
      type: 'session',
      version: 4,
      id: childId,
      cwd: '/tmp/ws',
      origin: 'subagent',
      parentSession: 'session-lead-1',
      agentPreset: 'critic',
      note: crypto.randomBytes(400 * 1024).toString('base64'),
    };
    const first = zlib.zstdCompressSync(Buffer.from(`${JSON.stringify(header)}\n`));
    assert.ok(first.length > 256 * 1024, `the fixture frame must exceed the row head (${first.length} bytes)`);
    fs.writeFileSync(path.join(childDir, 'session.v4.jsonl.zstd'), first);

    const children = listChildSubagents('session-lead-1', { sessionsDir });
    assert.equal(children.length, 1, 'a frame larger than the row head must still be parsed');
    assert.equal(children[0].sessionId, childId);
  } finally {
    fs.rmSync(sessionsDir, { recursive: true, force: true });
  }
});
