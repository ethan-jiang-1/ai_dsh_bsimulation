import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as zlib from 'node:zlib';
import {
  describeSessionLookup,
  readSessionHeader,
} from '../../../packages/bizsim-pack/src/lib/session-log.mjs';
import { attachSession } from '../../../packages/bizsim-pack/src/lib/trace.mjs';
import { mutateState, readState } from '../../../packages/bizsim-pack/src/lib/state.mjs';
import { bsim, freshRun, withHome, workspaceOf } from '../../helpers/run.mjs';

const SESSION = 'session-adapter-0001';

function zstdFrame(events) {
  return zlib.zstdCompressSync(Buffer.from(`${events.map((event) => JSON.stringify(event)).join('\n')}\n`, 'utf8'));
}

function writeLog(home, runDir, { split = false, generation = 'v4' } = {}) {
  const dir = path.join(home, 'sessions', '--group--', SESSION);
  fs.mkdirSync(dir, { recursive: true });
  const parent = path.dirname(runDir);
  const workspace = path.basename(parent) === 'runs' ? path.dirname(parent) : parent;
  const header = { type: 'session', id: SESSION, agentPreset: 'lead', cwd: workspace };
  const change = { type: 'working-directory/change', data: { cwd: runDir } };
  const tool = { type: 'turn/end' };
  const body = split
    ? Buffer.concat([zstdFrame([{ type: 'assistant/message', data: { message: { content: [{ type: 'text', text: 'hi' }] } } }]), zstdFrame([header, change, tool])])
    : zstdFrame([header, change, tool]);
  const file = path.join(dir, `session.${generation}.jsonl.zstd`);
  fs.writeFileSync(file, body);
  return { dir, file };
}

test('a multi-frame zstd log exposes its header without a full read', () => {
  const runDir = freshRun();
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-session-home-'));
  const { file } = writeLog(home, runDir, { split: true });
  const header = readSessionHeader(file);
  assert.equal(header.id, SESSION);
  assert.equal(header.cwd, workspaceOf(runDir));
});

test('a header in the first frame stops before a malformed later frame', () => {
  const runDir = freshRun();
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-session-home-'));
  const dir = path.join(home, 'sessions', '--group--', SESSION);
  fs.mkdirSync(dir, { recursive: true });
  const headerEvent = { type: 'session', id: SESSION, agentPreset: 'lead', cwd: runDir };
  const body = Buffer.concat([zstdFrame([headerEvent]), zstdFrame(['{ not json'])]);
  const file = path.join(dir, 'session.v4.jsonl.zstd');
  fs.writeFileSync(file, body);
  const header = readSessionHeader(file);
  assert.equal(header.id, SESSION);
  assert.equal(header.type, 'session');
});

test('an unknown generation is reported as unsupported', () => {
  const runDir = freshRun();
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-session-home-'));
  const { dir } = writeLog(home, runDir, { generation: 'v5' });
  mutateState(runDir, (state) => { state.session_id = SESSION; });
  const lookup = withHome(home, () => describeSessionLookup(SESSION));
  assert.deepEqual(lookup.unsupported, ['v5']);
  assert.equal(lookup.log, null);
  const check = withHome(home, () => bsim(['check', runDir, '--gate', 'trace'], { DSH_HOME: home }));
  assert.equal(check.status, 1);
  assert.match(check.stdout, /unsupported log generation \(v5\)/);
  assert.ok(dir);
});

test('a symlinked case links by canonical path', (t) => {
  if (process.platform === 'win32') return t.skip('symlink semantics differ on Windows');
  const runDir = freshRun();
  const link = path.join(path.dirname(runDir), 'case-link');
  fs.symlinkSync(runDir, link, 'dir');
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-session-home-'));
  writeLog(home, runDir);
  withHome(home, () => attachSession(link, SESSION));
  assert.equal(readState(runDir).session_id, SESSION);
});
