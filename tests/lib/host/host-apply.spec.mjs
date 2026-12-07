import test from 'node:test';
import assert from 'node:assert/strict';
import { apply, Config } from '../../../packages/bizsim-pack/src/index.ts';
import { sessionDirectoryOf } from '../../../packages/bizsim-pack/src/host/workspace.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { tempDir } from '../../helpers/paths.mjs';

test('the host half wires the present receipt and its existing listeners', () => {
  const listeners = [];
  const ctx = {
    on: (name, fn) => { listeners.push({ name, fn }); return () => {}; },
    inject: () => {},
    get: () => null,
  };
  assert.doesNotThrow(() => apply(ctx));
  assert.ok(listeners.some((entry) => entry.name === 'session/event'), 'missing session/event listener');
  assert.ok(listeners.some((entry) => entry.name === 'user-questions/request'), 'missing HITL listener');
  assert.ok(listeners.some((entry) => entry.name === 'tools/pre-execute'), 'missing egress listener');
});

test('the present listener is harmless for a non-present event', () => {
  const listeners = [];
  apply({ on: (name, fn) => { listeners.push({ name, fn }); return () => {}; }, inject: () => {}, get: () => null });
  const present = listeners.find((entry) => entry.name === 'session/event');
  assert.doesNotThrow(() => present.fn({ header: { id: 'session-host-apply' } }, { type: 'turn/end', seq: 1 }));
});

test('Config validates nested blocks and sessionDirectoryOf handles corrupt single-run fallback', () => {
  const nonObj = Config['~standard'].validate({ hostLog: 'bad' });
  assert.ok(nonObj.issues?.some((issue) => issue.message.includes('$.hostLog expected object')));
  const badMax = Config['~standard'].validate({ hostLog: { maxBytes: 0 } });
  assert.ok(badMax.issues?.some((issue) => issue.message.includes('$.hostLog.maxBytes expected positive integer')));

  const ws = tempDir('bsim-host-apply-ws-');
  const outside = path.join(ws, 'outside-state.json');
  fs.writeFileSync(outside, '{"run_id":"x","session_id":"session-other"}', 'utf8');
  const badRun = path.join(ws, 'runs', 'case-bad');
  fs.mkdirSync(badRun, { recursive: true });
  fs.symlinkSync(outside, path.join(badRun, 'state.json'));
  fs.writeFileSync(path.join(badRun, 'RUN_RECORD.md'), '# RUN_RECORD\n', 'utf8');
  assert.equal(sessionDirectoryOf(null, { session: { header: { id: 'session-other', cwd: ws } } }), null);
});
