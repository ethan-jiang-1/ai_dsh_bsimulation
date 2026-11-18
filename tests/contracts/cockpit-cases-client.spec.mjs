import test from 'node:test';
import assert from 'node:assert/strict';
import { hooksRuntime, settle } from '../helpers/client-hooks.mjs';
import { loadClientBundle } from '../helpers/client-bundle.mjs';
import { CASES_ID } from '../../packages/bizsim-pack/src/client/constants.mjs';

// The Cases home is client state: these mount the surface with the hook runtime
// and a fake fetch, so they are contracts (a fake React runtime is not an e2e
// entry), not the route's e2e suite.
/** A client harness whose workspace list can be updated under a stable path set. */
function casesClient(items) {
  const runtime = hooksRuntime();
  const { exported } = loadClientBundle({ react: runtime.React });
  const registrations = [];
  const listeners = [];
  const list = {
    getSnapshot: () => ({ items, phase: 'ready', state: 'idle', error: null }),
    subscribe: (listener) => { listeners.push(listener); return () => {}; },
  };
  const ctx = {
    effect: (fn) => fn(),
    locale: { bind: () => (key) => key, register: () => () => {}, getLocale: () => ({ active: 'en' }), subscribe: () => () => {} },
    sessions: { create: () => Promise.resolve('session-x'), list: { getSnapshot: () => ({ byId: {} }) } },
    workspaces: { list },
    get: () => undefined,
    sidebarRightTabs: { register: () => () => {} },
    sidebarRight: { openTab: () => {} },
    slots: { inject: (_name, callback) => callback(), register: (options, component) => { registrations.push({ ...options, component }); return () => {}; } },
  };
  exported.apply(ctx);
  const tab = registrations.find((entry) => entry.key === CASES_ID);
  assert.ok(tab, 'the Cases tab is registered');
  return {
    runtime,
    tab,
    notify: () => { for (const listener of listeners) listener(); },
    replaceItems: (next) => { items.length = 0; items.push(...next); },
  };
}

function caseRow(phase) {
  return {
    path: '/ws', isWorkspace: true,
    runs: [{ path: '/ws/runs/case-a', isRun: true, slug: 'case-a', question: 'Q1', phase, ready: 'ready', session: 'unlinked', sessionId: null, pending: null, updatedAt: '2026-11-13T00:00:00.000Z', error: null }],
  };
}

test('a workspace list update refetches the cases rows', async () => {
  const calls = [];
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    calls.push(String(url));
    return { ok: true, status: 200, json: async () => ({ cases: [caseRow(calls.length === 1 ? 'intake' : 'framed')] }) };
  };
  const items = [{ id: 'w1', workspaceId: 'w1', path: '/ws', title: 'ws' }];
  try {
    const client = casesClient(items);
    const surface = client.tab.component({ sessionId: 'session-x', t: (key) => key, locale: () => 'en' });
    const first = await settle(client.runtime, surface.type, surface.props);
    assert.equal(calls.length, 1, 'the first mount fetches');
    assert.match(JSON.stringify(first), /intake/);
    client.notify();
    const second = await settle(client.runtime, surface.type, surface.props);
    assert.equal(calls.length, 2, 'the same paths with a new list revision refetch');
    assert.match(JSON.stringify(second), /framed/);
    client.runtime.dispose();
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('a failed refresh keeps the last good cases rows', async () => {
  let fail = false;
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    if (fail) return { ok: false, status: 500, json: async () => ({ error: 'boom' }) };
    return { ok: true, status: 200, json: async () => ({ cases: [caseRow('intake')] }) };
  };
  const items = [{ id: 'w1', workspaceId: 'w1', path: '/ws', title: 'ws' }];
  try {
    const client = casesClient(items);
    const surface = client.tab.component({ sessionId: 'session-x', t: (key) => key, locale: () => 'en' });
    const first = await settle(client.runtime, surface.type, surface.props);
    assert.match(JSON.stringify(first), /case-a/);
    fail = true;
    client.notify();
    const second = await settle(client.runtime, surface.type, surface.props);
    const text = JSON.stringify(second);
    assert.match(text, /case-a/, 'the last good row stays on the page');
    assert.match(text, /cases\.error/, 'the failed refresh is named');
    client.runtime.dispose();
  } finally {
    globalThis.fetch = previousFetch;
  }
});

