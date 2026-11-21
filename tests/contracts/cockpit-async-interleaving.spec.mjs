import test from 'node:test';
import assert from 'node:assert/strict';
import { createGeneration, begin, isCurrent, bump } from '../../packages/bizsim-pack/src/client/async-guard.mjs';
import { setReact } from '../../packages/bizsim-pack/src/client/react.mjs';
import { entry, load, resetStore, useCases, useProcess, useProjection } from '../../packages/bizsim-pack/src/client/store.mjs';
import { loadSettings, resetSettings, settingsEntry } from '../../packages/bizsim-pack/src/client/settings.mjs';
import { hooksRuntime, settle } from '../helpers/client-hooks.mjs';

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

function ok(body) {
  return { ok: true, status: 200, json: async () => body };
}

function flush() {
  return new Promise((resolve) => setImmediate(resolve));
}

test('the async guard is one latest-wins/generation controller', () => {
  const generation = createGeneration();
  const seq = { value: 0 };
  const first = begin(seq, generation);
  assert.equal(isCurrent(seq, generation, first), true);
  const second = begin(seq, generation);
  assert.equal(isCurrent(seq, generation, first), false, 'a newer token invalidates an older one');
  assert.equal(isCurrent(seq, generation, second), true);
  bump(generation);
  assert.equal(isCurrent(seq, generation, second), false, 'a reset invalidates every in-flight token');
  const after = begin(seq, generation);
  assert.equal(isCurrent(seq, generation, after), true);
});

test('the projection store keeps the newest of two out-of-order responses', async () => {
  resetStore();
  const previous = globalThis.fetch;
  const older = deferred();
  const newer = deferred();
  const calls = [older, newer];
  globalThis.fetch = () => calls.shift().promise;
  load('session:x');
  load('session:x');
  newer.resolve(ok({ run: { id: 'new' } }));
  await flush();
  older.resolve(ok({ run: { id: 'old' } }));
  await flush();
  assert.equal(entry('session:x').data.run.id, 'new', 'an older response overwrote the newer one');
  globalThis.fetch = previous;
});

test('useProjection keeps the last good data when a refresh fails', async () => {
  const runtime = hooksRuntime();
  setReact(runtime.React);
  resetStore();
  let captured;
  function Component() {
    captured = useProjection('/ws');
    return null;
  }
  const previous = globalThis.fetch;
  globalThis.fetch = () => Promise.resolve(ok({ run: { id: 'p1' } }));
  await settle(runtime, Component, {});
  assert.equal(captured.data.run.id, 'p1');
  globalThis.fetch = () => Promise.resolve({ ok: false, status: 500, json: async () => ({ error: 'boom', code: 'error' }) });
  captured.reload();
  await flush();
  await settle(runtime, Component, {});
  assert.equal(captured.error, 'boom');
  assert.equal(captured.data.run.id, 'p1', 'a failed refresh blanked the projection');
  globalThis.fetch = previous;
  runtime.dispose();
});

test('useProcess keeps the newest response and the last good data on a late failure', async () => {
  const runtime = hooksRuntime();
  setReact(runtime.React);
  resetStore();
  let captured;
  let focusHandler = null;
  const previousWindow = globalThis.window;
  globalThis.window = {
    addEventListener: (name, handler) => { if (name === 'focus') focusHandler = handler; },
    removeEventListener: () => {},
  };
  const previous = globalThis.fetch;
  const calls = [];
  globalThis.fetch = () => {
    const slot = deferred();
    calls.push(slot);
    return slot.promise;
  };
  function Component() {
    captured = useProcess('/ws');
    return null;
  }
  await settle(runtime, Component, {});
  assert.equal(calls.length, 1, 'useProcess fetches once on mount');
  focusHandler();
  focusHandler();
  assert.equal(calls.length, 3);
  calls[2].resolve(ok({ phases: ['new'] }));
  await flush();
  calls[1].resolve(ok({ phases: ['older'] }));
  await flush();
  calls[0].resolve(ok({ phases: ['oldest'] }));
  await flush();
  await settle(runtime, Component, {});
  assert.deepEqual(captured.data.phases, ['new'], 'a stale useProcess response overwrote the newer one');

  focusHandler();
  const failing = calls[calls.length - 1];
  failing.resolve({ ok: false, status: 500, json: async () => ({}) });
  await flush();
  await settle(runtime, Component, {});
  assert.deepEqual(captured.data.phases, ['new'], 'a failed useProcess refresh blanked the last good data');
  assert.match(captured.error, /process HTTP 500/);
  globalThis.fetch = previous;
  globalThis.window = previousWindow;
  runtime.dispose();
});

test('useCases keeps the last good rows on a failed refresh', async () => {
  const runtime = hooksRuntime();
  setReact(runtime.React);
  let captured;
  const workspaces = {
    list: {
      getSnapshot: () => ({ items: [{ path: '/ws' }] }),
      subscribe: () => () => {},
    },
  };
  const previous = globalThis.fetch;
  globalThis.fetch = () => Promise.resolve(ok({ cases: [{ path: '/ws', isWorkspace: true, runs: [] }] }));
  function Component(props) {
    captured = useCases(props.workspaces, props.refresh);
    return null;
  }
  await settle(runtime, Component, { workspaces, refresh: 0 });
  assert.equal(captured.view.rows.length, 1);
  globalThis.fetch = () => Promise.resolve({ ok: false, status: 500, json: async () => ({}) });
  await settle(runtime, Component, { workspaces, refresh: 1 });
  assert.equal(captured.view.rows.length, 1, 'a failed refresh blanked the cases rows');
  assert.equal(captured.view.error, 'cases HTTP 500');
  globalThis.fetch = previous;
  runtime.dispose();
});

test('resetSettings drops an in-flight load that a reset cleared', async () => {
  resetSettings();
  const previous = globalThis.fetch;
  const slot = deferred();
  globalThis.fetch = () => slot.promise;
  const oldEntry = settingsEntry('/ws');
  let notified = 0;
  oldEntry.listeners.push(() => { notified += 1; });
  loadSettings('/ws');
  resetSettings();
  slot.resolve(ok({ settings: { pace: 'fast' } }));
  await flush();
  // The initial loading notification still fired; the resolved load must not.
  assert.equal(notified, 1, 'a reset response notified a cleared listener');
  assert.equal(oldEntry.settings, null, 'a reset response wrote the cleared settings entry');
  const fresh = settingsEntry('/ws');
  assert.notEqual(fresh, oldEntry, 'resetSettings must clear the cache');
  globalThis.fetch = previous;
});
