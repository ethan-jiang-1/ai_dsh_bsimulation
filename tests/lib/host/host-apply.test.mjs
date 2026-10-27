import test from 'node:test';
import assert from 'node:assert/strict';
import { apply } from '../../../packages/bizsim-pack/src/index.js';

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
