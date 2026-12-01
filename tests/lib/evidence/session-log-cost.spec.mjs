import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { listChildSubagents } from '../../../packages/bizsim-pack/src/lib/session-log.mjs';

/** The parent's own durable record of a direct child (DSH's subagent/catalog event). */
function writeParentLog(groupDir, parentId, childIds, { mode = 'one-shot' } = {}) {
  const dir = path.join(groupDir, parentId);
  fs.mkdirSync(dir, { recursive: true });
  const events = [
    { type: 'session', version: 4, id: parentId, cwd: '/tmp/ws' },
    ...childIds.map((childId, index) => ({
      type: 'subagent/catalog',
      data: { version: 0, childId, childCreatedAt: index + 1, mode, label: `child-${index + 1}` },
    })),
  ];
  fs.writeFileSync(path.join(dir, 'session.v4.jsonl'), `${events.map((event) => JSON.stringify(event)).join('\n')}\n`, 'utf8');
}

function writeChildLog(groupDir, childId, { parentSession = 'session-lead-1', preset = 'validator' } = {}) {
  const dir = path.join(groupDir, childId);
  fs.mkdirSync(dir, { recursive: true });
  const events = [
    { type: 'session', version: 4, id: childId, cwd: '/tmp/ws', origin: 'subagent', parentSession, delegationDepth: 1, agentPreset: preset },
    { type: 'subagent/descriptor', data: { label: 'PEV-A validation iter-2', mode: 'one-shot' } },
  ];
  fs.writeFileSync(path.join(dir, 'session.v4.jsonl'), `${events.map((event) => JSON.stringify(event)).join('\n')}\n`, 'utf8');
}

// The candidate set is the parent's catalog, so a candidate log is only read from
// its head: a log whose first frame is valid and whose remainder is not a zstd
// frame still yields its child, and a whole-file reader would reject it on that
// tail.
test('a candidate log is read from its head, not to its end', () => {
  const sessionsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-head-read-'));
  try {
    const groupDir = path.join(sessionsDir, '--workspace-group--');
    const childId = '77d549fe-2627-47ed-8c0f-bac0a694d251';
    writeParentLog(groupDir, 'session-lead-1', [childId]);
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
    writeParentLog(groupDir, 'session-lead-1', [childId]);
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

// PERMANENT REGRESSION (2026-12-01): a home-wide fallback is gone. The parent
// catalogues one child; a matching sibling that the parent never catalogued and a
// matching child in another bucket must both stay out of the listing, because the
// candidate set is the parent's own record, not the home's contents.
test('a child outside the parent catalogue is not discovered', () => {
  const sessionsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-bounded-child-'));
  try {
    const groupDir = path.join(sessionsDir, '--workspace-group--');
    const otherGroup = path.join(sessionsDir, '--another-workspace--');
    const cataloguedId = '77d549fe-2627-47ed-8c0f-bac0a694d251';
    const siblingId = '88d549fe-2627-47ed-8c0f-bac0a694d252';
    const decoyId = '99d549fe-2627-47ed-8c0f-bac0a694d253';
    writeParentLog(groupDir, 'session-lead-1', [cataloguedId]);
    writeChildLog(groupDir, cataloguedId);
    writeChildLog(groupDir, siblingId);
    writeChildLog(otherGroup, decoyId);

    const listed = () => listChildSubagents('session-lead-1', { sessionsDir });
    const expected = [{ sessionId: cataloguedId, mode: 'one-shot', role: 'PEV-A validation iter-2' }];
    if (process.getuid?.() !== 0) {
      // An unrelated bucket the old home-wide scan would have walked; a bounded
      // discovery never touches it, so its permissions cannot fail the listing.
      fs.chmodSync(otherGroup, 0o000);
      try {
        assert.deepEqual(listed(), expected);
      } finally {
        fs.chmodSync(otherGroup, 0o700);
      }
    } else {
      assert.deepEqual(listed(), expected);
    }
  } finally {
    fs.rmSync(sessionsDir, { recursive: true, force: true });
  }
});

// The catalog is resolved by id, not by bucket adjacency: a child that DSH put in
// another workspace bucket is still this parent's child when the parent says so.
test('a catalogued child outside the parent bucket is discovered by id', () => {
  const sessionsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-foreign-child-'));
  try {
    const groupDir = path.join(sessionsDir, '--workspace-group--');
    const otherGroup = path.join(sessionsDir, '--another-workspace--');
    const childId = '77d549fe-2627-47ed-8c0f-bac0a694d251';
    writeParentLog(groupDir, 'session-lead-1', [childId]);
    writeChildLog(otherGroup, childId);

    assert.deepEqual(listChildSubagents('session-lead-1', { sessionsDir }), [
      { sessionId: childId, mode: 'one-shot', role: 'PEV-A validation iter-2' },
    ]);
  } finally {
    fs.rmSync(sessionsDir, { recursive: true, force: true });
  }
});

// An external-only catalogue still means "this parent declares its children"; a
// local session with a matching header that the parent never catalogued is not one
// of them, so the bucket rule must not step in.
test('an external-only catalogue does not fall back to the bucket', () => {
  const sessionsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-external-catalog-'));
  try {
    const groupDir = path.join(sessionsDir, '--workspace-group--');
    const externalId = 'aa000000-0000-4000-8000-000000000001';
    const siblingId = '88d549fe-2627-47ed-8c0f-bac0a694d252';
    writeParentLog(groupDir, 'session-lead-1', [externalId], { mode: 'external' });
    writeChildLog(groupDir, siblingId);

    assert.deepEqual(listChildSubagents('session-lead-1', { sessionsDir }), []);
  } finally {
    fs.rmSync(sessionsDir, { recursive: true, force: true });
  }
});

// A parent outside this home has no account of its children here, and this home is
// not that case's history: discovery must return nothing without enumerating the
// candidates. A foreign `state.session_id` is the real trigger of BUG-335.
test('a parent outside this home discovers nothing', () => {
  const sessionsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-missing-parent-'));
  try {
    const groupDir = path.join(sessionsDir, '--workspace-group--');
    const childId = '77d549fe-2627-47ed-8c0f-bac0a694d251';
    writeChildLog(groupDir, childId);

    assert.deepEqual(listChildSubagents('session-lead-1', { sessionsDir }), []);
    assert.deepEqual(listChildSubagents('session-missing-9999', { sessionsDir }), []);
  } finally {
    fs.rmSync(sessionsDir, { recursive: true, force: true });
  }
});
