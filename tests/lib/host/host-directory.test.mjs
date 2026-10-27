import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { apply, sessionDirectoryOf } from '../../../packages/bizsim-pack/src/index.js';

function agent(cwd = '/header/case') {
  return { session: { header: { cwd } } };
}

test('the public working-directory service wins over the session header', () => {
  const ctx = { get: (name) => name === 'workingDirectory' ? { get: () => '/service/case' } : null };
  assert.equal(sessionDirectoryOf(ctx, agent()), '/service/case');
});

test('a missing service falls back to the session header', () => {
  assert.equal(sessionDirectoryOf({}, agent('/header/case')), '/header/case');
  assert.equal(sessionDirectoryOf({ get: () => null }, agent('/header/case')), '/header/case');
});

test('a throwing service falls back without failing the turn', () => {
  const ctx = { get: () => ({ get: () => { throw new Error('not ready'); } }) };
  assert.equal(sessionDirectoryOf(ctx, agent('/header/case')), '/header/case');
});

test('a ctx.get failure falls back without failing the turn', () => {
  const ctx = { get: () => { throw new Error('no services'); } };
  assert.equal(sessionDirectoryOf(ctx, agent('/header/case')), '/header/case');
});

test('no session or no cwd returns null', () => {
  assert.equal(sessionDirectoryOf({}, {}), null);
  assert.equal(sessionDirectoryOf({}, { session: { header: {} } }), null);
});


test('the HITL listener reads answers from the service directory, not the header', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-host-listener-'));
  const serviceDir = path.join(root, 'service-case');
  const headerDir = path.join(root, 'header-case');
  fs.mkdirSync(path.join(serviceDir, 'human'), { recursive: true });
  fs.mkdirSync(path.join(headerDir, 'human'), { recursive: true });
  fs.writeFileSync(path.join(serviceDir, 'state.json'), JSON.stringify({ phase: 'intake' }), 'utf8');
  fs.writeFileSync(path.join(serviceDir, 'human/ANSWERS.json'), JSON.stringify({
    schema: 1,
    operatorSupplied: true,
    answers: { 'h0-frame': { selected: ['Confirm'] } },
  }), 'utf8');

  const handlers = {};
  const registrations = [];
  const ctx = {
    get: (name) => name === 'workingDirectory' ? { get: () => serviceDir } : null,
    inject: (_names, callback) => callback({
      webServer: { register: () => () => {} },
      effect: (fn) => { const dispose = fn(); return () => dispose?.(); },
    }),
    on: (type, fn, options) => { handlers[type] = fn; registrations.push({ type, options }); return () => {}; },
  };
  apply(ctx);
  assert.equal(registrations.find((r) => r.type === 'user-questions/request')?.options?.prepend, true);

  const questions = [{ id: 'h0-frame', question: 'Confirm?', options: [{ label: 'Confirm' }, { label: 'Revise' }] }];
  const result = await handlers['user-questions/request'](
    { agent: { session: { header: { cwd: headerDir } } }, questions },
    () => 'next',
  );
  assert.deepEqual(result, { answers: [{ id: 'h0-frame', selected: ['Confirm'] }] });
});
