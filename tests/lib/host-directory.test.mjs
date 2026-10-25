import test from 'node:test';
import assert from 'node:assert/strict';
import { sessionDirectoryOf } from '../../packages/bizsim-pack/src/index.js';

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
