import test from 'node:test';
import assert from 'node:assert/strict';
import { createGeneration, begin, isCurrent, bump } from '../../packages/bizsim-pack/src/client/async-guard.mjs';
import { setReact } from '../../packages/bizsim-pack/src/client/react.mjs';
import { entry, getCachedProjection, load, markAutoOpenedSession, resetStore, store, useCases, useProcess, useProjection } from '../../packages/bizsim-pack/src/client/store.mjs';
import { loadSettings, resetSettings, saveSettings, settingsEntry, subscribeSettings, syncSettingsLocale } from '../../packages/bizsim-pack/src/client/settings.mjs';
import { Brief } from '../../packages/bizsim-pack/src/client/surfaces/brief.mjs';
import { openCase } from '../../packages/bizsim-pack/src/client/surfaces/actions.mjs';
import { QuickstartDock, resetQuickstartState, setOptionalRemote } from '../../packages/bizsim-pack/src/client/surfaces/quickstart.mjs';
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

test('Brief unbound session does not repoll POST /bizsim/cases on repeated 2s projection polls', async () => {
  const runtime = hooksRuntime();
  setReact(runtime.React);
  resetStore();
  const previous = globalThis.fetch;
  let projCount = 0;
  let casesCount = 0;
  globalThis.fetch = async (url) => {
    const target = String(url);
    if (target.startsWith('/bizsim/projection')) {
      projCount += 1;
      return ok({ code: 'no-run', run: null });
    }
    if (target === '/bizsim/cases') {
      casesCount += 1;
      return ok({ cases: [{ path: '/ws', isWorkspace: true, runs: [] }] });
    }
    return ok({});
  };
  try {
    const props = {
      t: (k) => k,
      sessionId: 'sess-unbound',
      useSessions: (selector) => selector({ byId: { 'sess-unbound': { cwd: '/ws' } } }),
    };
    await settle(runtime, Brief, props);
    assert.equal(projCount, 1);
    assert.equal(casesCount, 1, 'unbound Brief probes /bizsim/cases once on initial no-case transition');

    for (let i = 0; i < 3; i += 1) {
      load('session:sess-unbound');
      await flush();
      await settle(runtime, Brief, props);
    }
    assert.equal(projCount, 4, 'four projection polls completed');
    assert.equal(casesCount, 1, 'repeated no-run projection polls must not trigger repeated POST /bizsim/cases scans');
  } finally {
    globalThis.fetch = previous;
    runtime.dispose();
    resetStore();
  }

  // Unmounting while POST /bizsim/session/enter is in flight must not reload stale projection.
  const rt2 = hooksRuntime();
  setReact(rt2.React);
  resetStore();
  const enterSlot = deferred();
  let staleReloads = 0;
  globalThis.fetch = (url) => {
    const target = String(url);
    if (target.startsWith('/bizsim/projection')) {
      staleReloads += 1;
      return Promise.resolve(ok({ code: 'no-run', run: null }));
    }
    if (target === '/bizsim/cases') {
      return Promise.resolve(ok({
        cases: [{ path: '/ws', isWorkspace: true, runs: [{ isRun: true, path: '/ws/runs/c1', sessionId: 'sess-unmount' }] }],
      }));
    }
    if (target === '/bizsim/session/enter') return enterSlot.promise;
    return Promise.resolve(ok({}));
  };
  try {
    const props2 = {
      t: (k) => k,
      sessionId: 'sess-unmount',
      useSessions: (selector) => selector({ byId: { 'sess-unmount': { cwd: '/ws' } } }),
    };
    await settle(rt2, Brief, props2);
    const loadsBeforeUnmount = staleReloads;
    rt2.dispose();
    resetStore();
    enterSlot.resolve(ok({}));
    await flush();
    await flush();
    assert.equal(staleReloads, loadsBeforeUnmount, 'in-flight session/enter settling after unmount/reset must not trigger stale view.reload()');
    assert.equal(store['session:sess-unmount'], undefined, 'reset store must not be repopulated by stale session/enter reload');
  } finally {
    globalThis.fetch = previous;
    rt2.dispose();
    resetStore();
  }
});

test('subscribeSettings suppresses late loadSettings callbacks after unsubscribe or resetSettings', async () => {
  resetSettings();
  const previous = globalThis.fetch;
  const slowA = deferred();
  const fastB = deferred();
  globalThis.fetch = (url) => {
    const target = String(url);
    if (target.includes('%2Fws%2FA')) return slowA.promise;
    return fastB.promise;
  };
  try {
    let latest = null;
    let aCalls = 0;
    const unsubA = subscribeSettings('/ws/A', (snap) => {
      aCalls += 1;
      latest = { ws: '/ws/A', pace: snap.settings?.pace ?? null };
    });
    unsubA();
    const unsubB = subscribeSettings('/ws/B', (snap) => {
      latest = { ws: '/ws/B', pace: snap.settings?.pace ?? null };
    });
    fastB.resolve(ok({ settings: { pace: 'fast' } }));
    await flush();
    await flush();
    assert.deepEqual(latest, { ws: '/ws/B', pace: 'fast' });

    const aCallsBeforeSettle = aCalls;
    slowA.resolve(ok({ settings: { pace: 'slow' } }));
    await flush();
    await flush();
    assert.equal(aCalls, aCallsBeforeSettle, 'unsubscribed /ws/A listener must not fire after settle');
    assert.deepEqual(latest, { ws: '/ws/B', pace: 'fast' }, 'late /ws/A response must not overwrite /ws/B');
    unsubB();

    const slowC = deferred();
    globalThis.fetch = () => slowC.promise;
    let cCallsAfterReset = 0;
    let afterReset = false;
    const unsubC = subscribeSettings('/ws/C', () => {
      if (afterReset) cCallsAfterReset += 1;
    });
    unsubC();
    resetSettings();
    afterReset = true;
    slowC.resolve(ok({ settings: { pace: 'deep' } }));
    await flush();
    await flush();
    assert.equal(cCallsAfterReset, 0, 'in-flight loadSettings must not notify after unsub + resetSettings');

    // Queued saveSettings after resetSettings must not issue a stale POST.
    const postUrls = [];
    const postBodies = [];
    globalThis.fetch = (url, opts) => {
      postUrls.push(String(url));
      if (opts?.body) postBodies.push(JSON.parse(opts.body));
      return Promise.resolve(ok({ settings: { pace: 'fast', locale: 'en' } }));
    };
    resetSettings();
    const savePromise = saveSettings('/ws/D', { pace: 'fast', locale: 'en' });
    resetSettings();
    await savePromise;
    await flush();
    assert.equal(postUrls.length, 0, 'queued saveSettings after resetSettings must not POST /bizsim/run-settings');

    // syncSettingsLocale settling after last unsubscribe + new subscribe must not overwrite en -> zh.
    const syncSlot = deferred();
    let syncPosts = 0;
    globalThis.fetch = (url, opts) => {
      if (opts?.method === 'POST') {
        syncPosts += 1;
        postBodies.push(JSON.parse(opts.body));
        return syncSlot.promise;
      }
      return Promise.resolve(ok({ settings: { pace: 'auto', locale: 'zh' } }));
    };
    const off1 = subscribeSettings('/ws/E', () => {});
    await flush();
    await flush();
    syncSettingsLocale('/ws/E', 'en');
    await flush();
    off1();
    const off2 = subscribeSettings('/ws/E', () => {});
    syncSlot.resolve(ok({ settings: { pace: 'auto', locale: 'en' } }));
    await flush();
    await flush();
    assert.equal(syncPosts, 1, 'unsubscribing during syncSettingsLocale must not fire a second POST overwriting en back to zh');
    off2();
  } finally {
    globalThis.fetch = previous;
    resetSettings();
  }
});

test('openCase pending sidebarRight.mounted auto-open cleans up on resetStore and does not leak across dispose', async () => {
  resetStore();
  const previous = globalThis.fetch;
  globalThis.fetch = async () => ok({ run: '/ws/runs/case-1', retired: [] });
  let mountedSession = 'session-old';
  const listeners = [];
  const openedTabs = [];
  const ctx = {
    sessions: {
      create: async () => 'session-pending',
      list: { getSnapshot: () => ({ ids: ['session-old'], byId: { 'session-old': { id: 'session-old', blank: true, cwd: '/ws' } } }) },
    },
    workspaces: {
      list: { getSnapshot: () => ({ items: [{ workspaceId: 'w1', id: 'w1', path: '/ws', sessionIds: [] }], archivedSessionIds: [] }) },
    },
    get: (name) => (name === 'uiWorkspace' ? { openSession: () => {} } : undefined),
    sidebarRight: {
      mounted: {
        getSnapshot: () => mountedSession,
        subscribe: (fn) => {
          listeners.push(fn);
          return () => {
            const idx = listeners.indexOf(fn);
            if (idx >= 0) listeners.splice(idx, 1);
          };
        },
      },
      openTab: (kind, opts) => openedTabs.push({ kind, opts }),
    },
  };
  try {
    await openCase(ctx, 'w1', '/ws/runs/case-1', { view: true, workspacePath: '/ws' });
    assert.equal(listeners.length, 1, 'pending mounted watcher subscribes while session-old is mounted');
    assert.equal(openedTabs.length, 0);

    resetStore();
    assert.equal(listeners.length, 0, 'resetStore must unsubscribe pending sidebarRight.mounted listener');

    mountedSession = 'session-pending';
    listeners.slice().forEach((fn) => fn());
    assert.equal(openedTabs.length, 0, 'disposed auto-open watcher must never call openTab after resetStore');

    // Switching on the same sidebarRight to an already-auto-opened session cleans up the prior watcher.
    mountedSession = 'session-old';
    await openCase(ctx, 'w1', '/ws/runs/case-1', { view: true, workspacePath: '/ws' });
    assert.equal(listeners.length, 1);
    markAutoOpenedSession('session-already');
    const ctx2 = {
      ...ctx,
      sessions: { ...ctx.sessions, create: async () => 'session-already' },
    };
    await openCase(ctx2, 'w1', '/ws/runs/case-2', { view: true, workspacePath: '/ws' });
    assert.equal(listeners.length, 0, 'superseding openCase on same sidebarRight cleans up prior watcher even when new session is already auto-opened');
  } finally {
    globalThis.fetch = previous;
    resetStore();
  }
});

test('useCases and QuickstartDock readHostDefaultPreset drop in-flight responses settled after reset', async () => {
  const runtime = hooksRuntime();
  setReact(runtime.React);
  resetStore();
  const previous = globalThis.fetch;
  const casesSlot = deferred();
  globalThis.fetch = () => casesSlot.promise;
  let captured = null;
  const workspaces = {
    list: {
      getSnapshot: () => ({ items: [{ path: '/ws' }] }),
      subscribe: () => () => {},
    },
  };
  function CasesHost(props) {
    captured = useCases(props.workspaces, props.refresh);
    return null;
  }
  try {
    runtime.render(CasesHost, { workspaces, refresh: 0 });
    await flush();
    resetStore();
    casesSlot.resolve(ok({
      cases: [{
        path: '/ws',
        isWorkspace: true,
        runs: [{ path: '/ws/runs/case-ghost', isRun: true, slug: 'case-ghost', sessionId: 'sess-ghost', ready: 'ready', pending: null }],
      }],
    }));
    await flush();
    await flush();
    assert.equal(getCachedProjection('sess-ghost'), null, 'in-flight useCases response settled after resetStore must not repopulate passiveBySession');
    assert.equal(captured.view.rows.length, 0, 'in-flight useCases response settled after resetStore must not update view rows');

    const presetsSlot = deferred();
    setOptionalRemote({ agentPresets: { list: () => presetsSlot.promise } });
    resetQuickstartState();
    presetsSlot.resolve({ ok: true, value: { presets: [{ id: 'lead', isDefault: true }] } });
    await flush();
    await flush();

    const nonLeadRemote = { agentPresets: { list: async () => ({ ok: true, value: { presets: [{ id: 'other', isDefault: true }] } }) } };
    const tree = runtime.render(QuickstartDock, {
      t: (k) => k,
      sessionId: 'sess-new',
      session: { id: 'sess-new', blank: true, cwd: '/ws' },
      remote: nonLeadRemote,
      inputActions: { setDraft: () => {} },
    });
    assert.equal(tree, null, 'stale lead agentPresets response settled after resetQuickstartState must not poison resolvedHostDefaultPreset');
  } finally {
    globalThis.fetch = previous;
    runtime.dispose();
    resetStore();
  }
});
