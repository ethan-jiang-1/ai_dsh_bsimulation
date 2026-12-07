import test from 'node:test';
import assert from 'node:assert/strict';
import { hooksRuntime, settle } from '../helpers/client-hooks.mjs';
import { loadClientBundle } from '../helpers/client-bundle.mjs';
import { CASES_ID } from '../../packages/bizsim-pack/src/client/constants.mjs';
import { ZH } from '../../packages/bizsim-pack/src/client/dictionaries-zh.mjs';
import { EN } from '../../packages/bizsim-pack/src/client/dictionaries-en.mjs';
import { Cases } from '../../packages/bizsim-pack/src/client/surfaces/cases.mjs';
import { setReact } from '../../packages/bizsim-pack/src/client/react.mjs';
import { resetStore } from '../../packages/bizsim-pack/src/client/store.mjs';
import { setTabActiveViewer, trackTabMainView } from '../../packages/bizsim-pack/src/client/viewer-tabs.mjs';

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

test('CaseDetailPane previews selected case by run path even when recorded sessionId is missing or stale', async () => {
  const calls = [];
  let projectionFails = false;
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const target = String(url);
    calls.push(target);
    if (target.startsWith('bizsim/cases')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          cases: [{
            path: '/ws',
            isWorkspace: true,
            runs: [{
              path: '/ws/runs/case-stale',
              isRun: true,
              slug: 'case-stale',
              question: 'Q-stale?',
              phase: 'reviewed',
              ready: 'ready',
              session: 'linked',
              sessionId: 'stale-session-999',
              pending: null,
              updatedAt: '2026-11-27T00:00:00.000Z',
              error: null,
            }],
          }],
        }),
      };
    }
    if (target.includes('bizsim/projection?session=')) {
      return { ok: false, status: 404, json: async () => ({ code: 'no-case', error: 'session missing' }) };
    }
    if (target.includes('bizsim/projection?run=')) {
      if (projectionFails) {
        return { ok: false, status: 500, json: async () => ({ error: 'disk read failure' }) };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          run: { id: 'case-stale', path: '/ws/runs/case-stale', as_of: '2026-11-27T00:00:00Z' },
          readiness: { state: 'ready' },
          brief: { call: { recommendation: 'go', confidence: 'high', confidence_reason: 'Run-path preview works' }, crux: [], gaps: [] },
          process: { level: 'decision', steps: [] },
          ask: { hitl: null },
          reliability: { evidence: { state: 'ok' } },
          provenance: { sources: [] },
          audit: { dids: 0, decisions: 0 },
          final: { exists: true },
          errors: [],
        }),
      };
    }
    return { ok: true, status: 200, json: async () => ({}) };
  };

  const expand = (node) => {
    if (node === null || node === undefined || typeof node !== 'object') return node;
    if (Array.isArray(node)) return node.map(expand);
    if (typeof node.type === 'function') {
      const ch = (node.kids ?? []).length > 0 ? ((node.kids ?? []).length === 1 ? node.kids[0] : node.kids) : node.props?.children;
      return expand(node.type({ ...(node.props ?? {}), ...(ch !== undefined ? { children: ch } : {}) }));
    }
    const nextProps = node.props && node.props.children !== undefined
      ? { ...node.props, children: expand(node.props.children) }
      : node.props;
    return { ...node, props: nextProps, kids: (node.kids ?? []).map(expand) };
  };
  const findAll = (node, pred, out = []) => {
    if (!node || typeof node !== 'object') return out;
    if (Array.isArray(node)) { node.forEach((n) => findAll(n, pred, out)); return out; }
    if (pred(node)) out.push(node);
    const ch = node.props && node.props.children;
    if (ch !== undefined) findAll(ch, pred, out);
    (node.kids ?? []).forEach((k) => findAll(k, pred, out));
    return out;
  };

  const items = [{ id: 'w1', workspaceId: 'w1', path: '/ws', title: 'ws' }];
  let client;
  try {
    client = casesClient(items);
    const surface = client.tab.component({ sessionId: 'session-x', t: (key) => key, locale: () => 'en' });
    const first = await settle(client.runtime, surface.type, surface.props);
    const card = findAll(first, (n) => n.props && typeof n.props.onSelect === 'function')[0];
    assert.ok(card, 'case card renders');
    card.props.onSelect('/ws/runs/case-stale');
    const selectedTree = await settle(client.runtime, surface.type, surface.props);
    const detailEl = findAll(selectedTree, (n) => typeof n.type === 'function' && n.type.name === 'CaseDetailPane')[0];
    assert.ok(detailEl, 'CaseDetailPane element renders inside Cases');
    const detail = expand(await settle(client.runtime, detailEl.type, detailEl.props));
    const detailJson = JSON.stringify(detail);
    assert.match(detailJson, /Run-path preview works/, 'detail preview loads brief by run path even if recorded sessionId is stale');
    assert.equal(calls.some((u) => u.includes('bizsim/projection?session=')), false, 'CaseDetailPane must not query projection by stale sessionId');
    assert.equal(calls.some((u) => u.includes('bizsim/projection?run=%2Fws%2Fruns%2Fcase-stale')), true, 'CaseDetailPane must query projection by selected.row.path');
    const links = findAll(detail, (n) => n.type === 'a' && typeof n.props?.href === 'string');
    assert.ok(links.some((a) => a.props.href === 'bizsim/final?run=%2Fws%2Fruns%2Fcase-stale'), 'FINAL link uses ?run= instead of stale ?session=');

    projectionFails = true;
    const clientErr = casesClient(items);
    try {
      const errSurface = clientErr.tab.component({ sessionId: 'session-x', t: (key) => key, locale: () => 'en' });
      const errFirst = await settle(clientErr.runtime, errSurface.type, errSurface.props);
      const errCard = findAll(errFirst, (n) => n.props && typeof n.props.onSelect === 'function')[0];
      errCard.props.onSelect('/ws/runs/case-stale');
      const errTree = await settle(clientErr.runtime, errSurface.type, errSurface.props);
      const errDetailEl = findAll(errTree, (n) => typeof n.type === 'function' && n.type.name === 'CaseDetailPane')[0];
      const errDetail = expand(await settle(clientErr.runtime, errDetailEl.type, errDetailEl.props));
      assert.match(JSON.stringify(errDetail), /bsim-state--error/, 'projection failure surfaces error state cleanly');
    } finally {
      clientErr.runtime.dispose();
    }
  } finally {
    if (client) client.runtime.dispose();
    globalThis.fetch = previousFetch;
  }
});

test('Cases card supports keyboard activation and Escape dismisses preview without internal focus', async () => {
  const prevFetch = globalThis.fetch;
  const prevDoc = globalThis.document;
  const docListeners = new Map();
  globalThis.document = {
    addEventListener: (type, fn) => {
      if (!docListeners.has(type)) docListeners.set(type, new Set());
      docListeners.get(type).add(fn);
    },
    removeEventListener: (type, fn) => {
      docListeners.get(type)?.delete(fn);
    },
    dispatchEvent: (event) => {
      for (const fn of [...(docListeners.get(event.type) ?? [])]) fn(event);
    },
  };
  globalThis.fetch = async (url) => {
    if (String(url).startsWith('bizsim/cases')) {
      return { ok: true, status: 200, json: async () => ({ cases: [caseRow('reviewed')] }) };
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({
        run: { id: 'case-a', path: '/ws/runs/case-a', as_of: '2026-11-27T00:00:00Z' },
        readiness: { state: 'ready' },
        brief: { call: { recommendation: 'go', confidence: 'high', confidence_reason: 'ok' }, crux: [], gaps: [] },
        process: { level: 'decision', steps: [] },
        ask: { hitl: null },
        reliability: { evidence: { state: 'ok' } },
        provenance: { sources: [] },
        audit: { dids: 0, decisions: 0 },
        final: { exists: false },
        errors: [],
      }),
    };
  };
  const expand = (node) => {
    if (node === null || node === undefined || typeof node !== 'object') return node;
    if (Array.isArray(node)) return node.map(expand);
    if (typeof node.type === 'function') {
      const ch = (node.kids ?? []).length > 0 ? ((node.kids ?? []).length === 1 ? node.kids[0] : node.kids) : node.props?.children;
      return expand(node.type({ ...(node.props ?? {}), ...(ch !== undefined ? { children: ch } : {}) }));
    }
    const nextProps = node.props && node.props.children !== undefined
      ? { ...node.props, children: expand(node.props.children) }
      : node.props;
    return { ...node, props: nextProps, kids: (node.kids ?? []).map(expand) };
  };
  const findAll = (node, pred, out = []) => {
    if (!node || typeof node !== 'object') return out;
    if (Array.isArray(node)) { node.forEach((n) => findAll(n, pred, out)); return out; }
    if (pred(node)) out.push(node);
    const ch = node.props && node.props.children;
    if (ch !== undefined) findAll(ch, pred, out);
    (node.kids ?? []).forEach((k) => findAll(k, pred, out));
    return out;
  };
  let client;
  try {
    assert.match(loadClientBundle().exported.SURFACE_CSS, /\.bsim-case:focus-visible\s*\{/, 'CSS defines .bsim-case:focus-visible focus ring');
    client = casesClient([{ id: 'w1', workspaceId: 'w1', path: '/ws', title: 'ws' }]);
    const surface = client.tab.component({ sessionId: 'session-x', t: (key) => key, locale: () => 'en' });
    const tree = expand(await settle(client.runtime, surface.type, surface.props));
    const cardDiv = findAll(tree, (n) => n.type === 'div' && String(n.props?.className || '').split(/\s+/).includes('bsim-case'))[0];
    assert.ok(cardDiv, 'CaseCard root element renders');
    assert.equal(cardDiv.props.tabIndex, 0, 'CaseCard must be keyboard focusable via Tab');
    assert.equal(cardDiv.props.role, 'button', 'CaseCard exposes button role');
    assert.equal(cardDiv.props['aria-pressed'], false, 'unselected CaseCard exposes aria-pressed=false');
    assert.equal(typeof cardDiv.props.onKeyDown, 'function', 'CaseCard handles keydown');

    // Child target bubbling must not trigger card selection
    let prevented = false;
    const targetCard = {};
    cardDiv.props.onKeyDown({ key: 'Enter', target: { child: true }, currentTarget: targetCard, preventDefault: () => { prevented = true; } });
    assert.equal(prevented, false, 'nested child button keydown must not be captured by CaseCard');

    // Direct Enter activation selects the card cleanly
    cardDiv.props.onKeyDown({ key: 'Enter', target: targetCard, currentTarget: targetCard, preventDefault: () => { prevented = true; } });
    assert.equal(prevented, true, 'Enter on CaseCard prevents default scroll/click duplication and selects');
    const selectedTree = expand(await settle(client.runtime, surface.type, surface.props));
    const selectedCard = findAll(selectedTree, (n) => n.type === 'div' && String(n.props?.className || '').split(/\s+/).includes('bsim-case'))[0];
    assert.equal(selectedCard.props['aria-pressed'], true, 'selected CaseCard updates aria-pressed=true');

    // Dispatch Escape at document level (even when focus is outside .bsim-cases-page)
    globalThis.document.dispatchEvent({ type: 'keydown', key: 'Escape' });
    const dismissedTree = expand(await settle(client.runtime, surface.type, surface.props));
    const dismissedCard = findAll(dismissedTree, (n) => n.type === 'div' && String(n.props?.className || '').split(/\s+/).includes('bsim-case'))[0];
    assert.equal(dismissedCard.props['aria-pressed'], false, 'Escape dismisses selected card even without internal subtree focus');
  } finally {
    if (client) client.runtime.dispose();
    globalThis.document = prevDoc;
    globalThis.fetch = prevFetch;
  }
});

test('pickProject uses selection copy instead of new.submitting and recovers cleanly when picker stalls or fails', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  assert.equal(typeof ZH['cases.picking'], 'string');
  assert.ok(ZH['cases.picking'].length > 0 && ZH['cases.picking'] !== ZH['new.submitting'], 'zh has distinct cases.picking copy');
  assert.equal(typeof EN['cases.picking'], 'string');
  assert.ok(EN['cases.picking'].length > 0 && EN['cases.picking'] !== EN['new.submitting'], 'en has distinct cases.picking copy');
  assert.equal(typeof ZH['cases.pickUnavailable'], 'string');
  assert.ok(ZH['cases.pickUnavailable'].length > 0, 'zh has cases.pickUnavailable guidance');
  assert.equal(typeof EN['cases.pickUnavailable'], 'string');
  assert.ok(EN['cases.pickUnavailable'].length > 0, 'en has cases.pickUnavailable guidance');
  assert.equal(typeof ZH['cases.pickTimeout'], 'string');
  assert.ok(ZH['cases.pickTimeout'].length > 0 && ZH['cases.pickTimeout'] !== ZH['cases.pickUnavailable'], 'zh has distinct cases.pickTimeout guidance');
  assert.equal(typeof EN['cases.pickTimeout'], 'string');
  assert.ok(EN['cases.pickTimeout'].length > 0 && EN['cases.pickTimeout'] !== EN['cases.pickUnavailable'], 'en has distinct cases.pickTimeout guidance');

  const prevFetch = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({ cases: [] }) });

  const expand = (node) => {
    if (node === null || node === undefined || typeof node !== 'object') return node;
    if (Array.isArray(node)) return node.map(expand);
    if (typeof node.type === 'function') {
      const ch = (node.kids ?? []).length > 0 ? ((node.kids ?? []).length === 1 ? node.kids[0] : node.kids) : node.props?.children;
      return expand(node.type({ ...(node.props ?? {}), ...(ch !== undefined ? { children: ch } : {}) }));
    }
    const nextProps = node.props && node.props.children !== undefined
      ? { ...node.props, children: expand(node.props.children) }
      : node.props;
    return { ...node, props: nextProps, kids: (node.kids ?? []).map(expand) };
  };
  const findAll = (node, pred, out = []) => {
    if (!node || typeof node !== 'object') return out;
    if (Array.isArray(node)) { node.forEach((n) => findAll(n, pred, out)); return out; }
    if (pred(node)) out.push(node);
    const ch = node.props && node.props.children;
    if (ch !== undefined) findAll(ch, pred, out);
    (node.kids ?? []).forEach((k) => findAll(k, pred, out));
    return out;
  };
  const buttonText = (btn) => JSON.stringify(btn?.kids ?? btn?.props?.children ?? '');
  const findPickBtn = (tree) => findAll(tree, (n) => n.type === 'button' && /cases\.pickProject|cases\.picking|new\.submitting/.test(buttonText(n)))[0];

  try {
    // 1. Explicit timeout: displays cases.picking (never new.submitting), then recovers with cases.pickTimeout (never cases.pickUnavailable)
    {
      const client = casesClient([]);
      try {
        const surface = client.tab.component({ sessionId: 'session-x', t: (key) => key, locale: () => 'en' });
        const props = { ...surface.props, pickProject: () => new Promise(() => {}), pickTimeoutMs: 40 };
        const initial = expand(await settle(client.runtime, surface.type, props));
        const btn = findPickBtn(initial);
        assert.ok(btn, 'empty-workspace Cases renders pickProject button');
        assert.equal(Boolean(btn.props.disabled), false, 'pick button starts enabled');
        btn.props.onClick();

        const busyTree = expand(client.runtime.render(surface.type, props));
        const busyBtn = findPickBtn(busyTree);
        assert.ok(busyBtn, 'busy pick button remains rendered');
        assert.equal(busyBtn.props.disabled, true, 'pick button disables while awaiting picker');
        assert.match(buttonText(busyBtn), /cases\.picking/, 'busy button displays cases.picking');
        assert.doesNotMatch(buttonText(busyBtn), /new\.submitting/, 'busy button must not reuse new.submitting');

        t.mock.timers.tick(80);
        const recoveredTree = expand(await settle(client.runtime, surface.type, props));
        const recoveredBtn = findPickBtn(recoveredTree);
        assert.equal(Boolean(recoveredBtn.props.disabled), false, 'stalled picker recovers button to enabled state');
        assert.match(buttonText(recoveredBtn), /cases\.pickProject/, 'recovered button returns to cases.pickProject copy');
        assert.match(JSON.stringify(recoveredTree), /cases\.pickTimeout/, 'explicit timeout shows cases.pickTimeout guidance');
        assert.doesNotMatch(JSON.stringify(recoveredTree), /cases\.pickUnavailable/, 'explicit timeout must not show cases.pickUnavailable');
      } finally {
        client.runtime.dispose();
      }
    }

    // 2. Canceled picker (`null`): restores button and shows cases.pickCanceled
    {
      const client = casesClient([]);
      try {
        const surface = client.tab.component({ sessionId: 'session-x', t: (key) => key, locale: () => 'en' });
        const props = { ...surface.props, pickProject: () => Promise.resolve(null), pickTimeoutMs: 500 };
        const initial = expand(await settle(client.runtime, surface.type, props));
        findPickBtn(initial).props.onClick();
        const after = expand(await settle(client.runtime, surface.type, props));
        const afterBtn = findPickBtn(after);
        assert.equal(Boolean(afterBtn.props.disabled), false, 'canceled picker keeps button enabled');
        assert.match(JSON.stringify(after), /cases\.pickCanceled/, 'null return shows cases.pickCanceled');
        assert.doesNotMatch(JSON.stringify(after), /cases\.pickFailed/, 'null return does not show failure banner');
      } finally {
        client.runtime.dispose();
      }
    }

    // 3. Rejected picker: restores button and surfaces error message
    {
      const client = casesClient([]);
      try {
        const surface = client.tab.component({ sessionId: 'session-x', t: (key) => key, locale: () => 'en' });
        const props = { ...surface.props, pickProject: () => Promise.reject(new Error('picker boom')), pickTimeoutMs: 500 };
        const initial = expand(await settle(client.runtime, surface.type, props));
        findPickBtn(initial).props.onClick();
        const after = expand(await settle(client.runtime, surface.type, props));
        const afterBtn = findPickBtn(after);
        assert.equal(Boolean(afterBtn.props.disabled), false, 'failed picker restores button to enabled state');
        assert.match(JSON.stringify(after), /cases\.pickFailed/, 'rejection shows cases.pickFailed');
        assert.match(JSON.stringify(after), /picker boom/, 'rejection surfaces error message');
      } finally {
        client.runtime.dispose();
      }
    }

    // 4. Default pickProject (no pickTimeoutMs) keeps waiting past 30s and succeeds when user picks
    {
      const client = casesClient([]);
      try {
        let resolvePick;
        const surface = client.tab.component({ sessionId: 'session-x', t: (key) => key, locale: () => 'en' });
        const props = { ...surface.props, pickProject: () => new Promise((r) => { resolvePick = r; }) };
        const initial = expand(await settle(client.runtime, surface.type, props));
        findPickBtn(initial).props.onClick();

        t.mock.timers.tick(30_000);
        const waitingTree = expand(await settle(client.runtime, surface.type, props));
        const waitingBtn = findPickBtn(waitingTree);
        assert.equal(waitingBtn.props.disabled, true, 'default pickProject must stay in picking state after 30s');
        assert.match(buttonText(waitingBtn), /cases\.picking/);
        assert.doesNotMatch(JSON.stringify(waitingTree), /cases\.pickFailed|cases\.pickUnavailable|cases\.pickTimeout/);

        resolvePick('/ws/project-after-30s');
        const pickedTree = expand(await settle(client.runtime, surface.type, props));
        const pickedBtn = findPickBtn(pickedTree);
        assert.equal(Boolean(pickedBtn.props.disabled), false, 'resolved pick restores button');
        assert.doesNotMatch(JSON.stringify(pickedTree), /cases\.pickFailed|cases\.pickUnavailable|cases\.pickTimeout/);
      } finally {
        client.runtime.dispose();
      }
    }

    // 5. Missing/browse picker (`code: 'no-picker'`): maps cleanly to cases.pickUnavailable
    {
      const client = casesClient([]);
      try {
        const surface = client.tab.component({ sessionId: 'session-x', t: (key) => key, locale: () => 'en' });
        const noPickerErr = Object.assign(new Error('directory picker is unavailable'), { code: 'no-picker' });
        const props = { ...surface.props, pickProject: () => Promise.reject(noPickerErr) };
        const initial = expand(await settle(client.runtime, surface.type, props));
        findPickBtn(initial).props.onClick();
        const after = expand(await settle(client.runtime, surface.type, props));
        assert.match(JSON.stringify(after), /cases\.pickFailed/, 'no-picker renders failure line');
        assert.match(JSON.stringify(after), /cases\.pickUnavailable/, 'no-picker maps to cases.pickUnavailable');
      } finally {
        client.runtime.dispose();
      }
    }
  } finally {
    t.mock.timers.reset();
    globalThis.fetch = prevFetch;
  }
});

test('Cases open waits until sidebarRight session surface is adopted before consuming auto-open', async () => {
  const runtime = hooksRuntime();
  const { exported } = loadClientBundle({ react: runtime.React });
  const prevFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const target = String(url);
    if (target === 'bizsim/session/enter') {
      return { ok: true, status: 200, json: async () => ({ run: '/ws/runs/case-a', retired: [] }) };
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({
        run: { id: 'case-a', path: '/ws/runs/case-a', as_of: '2026-11-27T00:00:00Z' },
        readiness: { state: 'ready' },
        brief: { call: { recommendation: 'go', confidence: 'high', confidence_reason: 'ok' }, crux: [], gaps: [] },
        process: { level: 'decision', steps: [{ id: 'basis', state: 'ran' }] },
        ask: { hitl: null },
        final: { exists: false },
      }),
    };
  };

  let mountedSession = null;
  let adopted = false;
  let openAttempts = 0;
  const openedTabs = [];
  let resolveOpened;
  const openedPromise = new Promise((resolve, reject) => {
    resolveOpened = resolve;
    setTimeout(() => reject(new Error('timed out waiting for sidebarRight openTab retry')), 2000).unref();
  });
  const mountListeners = [];
  const regs = [];

  try {
    const ctx = {
      effect: (fn) => fn(),
      locale: { bind: () => (k) => (k === 'recommendation.conditional_go' ? 'Conditional go' : k), register: () => () => {}, getLocale: () => ({ active: 'en' }), subscribe: () => () => {} },
      sessions: {
        create: () => Promise.resolve('session-adopt'),
        list: { getSnapshot: () => ({ ids: [], byId: {} }) },
      },
      workspaces: {
        list: {
          getSnapshot: () => ({ items: [{ workspaceId: 'w1', id: 'w1', path: '/ws', sessionIds: [] }], archivedSessionIds: [], phase: 'ready' }),
          subscribe: () => () => {},
        },
      },
      get: (name) => name === 'uiWorkspace'
        ? {
          openSession: (sid) => {
            // DSH updates mounted synchronously before React mounts and calls adopt(sid).
            mountedSession = sid;
            mountListeners.slice().forEach((fn) => fn());
          },
        }
        : undefined,
      sidebarRightTabs: { register: () => () => {} },
      sidebarRight: {
        mounted: {
          getSnapshot: () => mountedSession,
          subscribe: (fn) => {
            mountListeners.push(fn);
            return () => {
              const i = mountListeners.indexOf(fn);
              if (i >= 0) mountListeners.splice(i, 1);
            };
          },
        },
        openTab: (kind, opts) => {
          openAttempts += 1;
          if (!adopted) {
            adopted = true;
            throw new Error('sidebarRight: no session surface is mounted');
          }
          openedTabs.push({ kind, opts });
          resolveOpened();
        },
      },
      slots: { inject: (_n, cb) => cb(), register: (o, c) => { regs.push({ ...o, component: c }); return () => {}; } },
    };
    exported.apply(ctx);

    await exported.openCase(ctx, 'w1', '/ws/runs/case-a', { view: true, workspacePath: '/ws' });
    await openedPromise;
    assert.ok(openAttempts >= 2, 'retries after pre-adopt openTab throws');
    assert.deepEqual(openedTabs, [{ kind: 'bizsim-cockpit', opts: { params: { section: 'brief' } } }], 'opens BizSim brief tab once surface is adopted');

    const dockReg = regs.find((r) => r.name === 'conversation.input.dock');
    const dockEl = dockReg.component({ sessionId: 'session-adopt', cwd: '/ws' });
    await settle(runtime, dockEl.type, dockEl.props);
    assert.equal(openedTabs.length, 1, 'successful auto-open marks one-shot token so CaseProgressDock does not re-open');
  } finally {
    globalThis.fetch = prevFetch;
    runtime.dispose();
  }
});

test('clicking New session after Cases view open does not reuse run-bound blank viewer', async () => {
  const runtime = hooksRuntime();
  const { exported } = loadClientBundle({ react: runtime.React });
  const prevFetch = globalThis.fetch;

  const archived = [];
  const createdSessions = [];
  const openedSessions = [];
  const enterRequests = [];
  const workspaceSessionIds = [];
  const sessionsById = {};
  const sessionOrder = [];
  let seq = 0;

  globalThis.fetch = async (url, options = {}) => {
    const target = String(url);
    if (target === 'bizsim/session/enter') {
      const body = JSON.parse(String(options.body || '{}'));
      enterRequests.push(body);
      if (body.mode === 'retire') {
        const retired = (body.candidates || []).filter((id) => sessionsById[id]?.blank && !archived.includes(id));
        return { ok: true, status: 200, json: async () => ({ run: null, retired }) };
      }
      if (sessionsById[body.sessionId]) {
        sessionsById[body.sessionId].projectionValues = { workingDirectory: body.run };
      }
      return { ok: true, status: 200, json: async () => ({ run: body.run, retired: [] }) };
    }
    return { ok: true, status: 200, json: async () => ({}) };
  };

  try {
    const sessions = {
      list: { getSnapshot: () => ({ ids: sessionOrder, byId: sessionsById }) },
      create: async (req) => {
        if (req.sessionId && sessionsById[req.sessionId]?.blank && !archived.includes(req.sessionId)) {
          return req.sessionId;
        }
        seq += 1;
        const id = `session-${seq}`;
        sessionsById[id] = { id, blank: true, cwd: '/ws', projectionValues: { workingDirectory: '/ws' } };
        sessionOrder.push(id);
        if (req.workspaceId === 'w1') workspaceSessionIds.push(id);
        return id;
      },
    };
    // Faithfully mirrors DSH UiWorkspaceService.openWorkspace / createInWorkspace predicate.
    const uiWorkspace = {
      openSession: (sid) => openedSessions.push(sid),
      async openWorkspace(workspaceId) {
        const blank = sessionOrder.find((id) => {
          const s = sessionsById[id];
          return s && s.blank && s.cwd === '/ws' && workspaceSessionIds.includes(id) && !archived.includes(id);
        });
        const nextId = await sessions.create({ workspaceId, ...(blank ? { sessionId: blank } : {}), agentPreset: 'lead' });
        createdSessions.push(nextId);
        return nextId;
      },
    };
    const ctx = {
      effect: (fn) => fn(),
      locale: { bind: () => (k) => (k === 'recommendation.conditional_go' ? 'Conditional go' : k), register: () => () => {}, getLocale: () => ({ active: 'en' }), subscribe: () => () => {} },
      sessions,
      workspaces: {
        list: {
          getSnapshot: () => ({ items: [{ workspaceId: 'w1', id: 'w1', path: '/ws', sessionIds: workspaceSessionIds }], archivedSessionIds: archived, phase: 'ready' }),
          subscribe: () => () => {},
        },
        archiveSession: async (id) => { if (!archived.includes(id)) archived.push(id); },
      },
      get: (name) => name === 'uiWorkspace' ? uiWorkspace : undefined,
      sidebarRightTabs: { register: () => () => {} },
      sidebarRight: { openTab: () => {} },
      slots: { inject: (_n, cb) => cb(), register: () => () => {} },
    };
    exported.apply(ctx);

    const viewerId = await exported.openCase(ctx, 'w1', '/ws/runs/case-rich', { view: true, workspacePath: '/ws' });
    assert.equal(viewerId, 'session-1');

    const newSessionId = await uiWorkspace.openWorkspace('w1');
    assert.notEqual(newSessionId, viewerId, 'New session after Cases view open must not reuse run-bound blank viewer');
    assert.ok(archived.includes(viewerId), 'run-bound blank viewer must be archived before createInWorkspace picks a blank');
    assert.ok(enterRequests.some((req) => req.mode === 'retire' && req.candidates.includes(viewerId)), 'retires tracked viewer via /bizsim/session/enter mode=retire');
    assert.equal(sessionsById[newSessionId].projectionValues.workingDirectory, '/ws', 'new session keeps clean project working directory');
  } finally {
    globalThis.fetch = prevFetch;
    runtime.dispose();
  }
});

test('apply activates cleanly on a strict Cordis Context proxy before uiWorkspace is provided', async () => {
  const runtime = hooksRuntime();
  const { exported } = loadClientBundle({ react: runtime.React });
  const allowed = new Set([...(exported.inject || []), 'effect', 'inject', 'get', 'on']);
  const deferred = [];
  const base = {
    effect: (fn) => fn(),
    inject: (deps, cb) => deferred.push({ deps, cb }),
    get: () => undefined,
    locale: { bind: () => (k) => (k === 'recommendation.conditional_go' ? 'Conditional go' : k), register: () => () => {}, getLocale: () => ({ active: 'en' }), subscribe: () => () => {} },
    sessions: { list: { getSnapshot: () => ({ ids: [], byId: {} }) } },
    workspaces: { list: { getSnapshot: () => ({ items: [], archivedSessionIds: [] }), subscribe: () => () => {} } },
    sidebarRightTabs: { register: () => () => {} },
    sidebarRight: { openTab: () => {} },
    slots: { inject: () => () => {}, register: () => () => {} },
  };
  const strictCtx = new Proxy(base, {
    get(target, prop, receiver) {
      if (typeof prop === 'symbol') return Reflect.get(target, prop, receiver);
      if (!allowed.has(prop)) {
        throw new Error(`cannot get property "${String(prop)}" without inject`);
      }
      return Reflect.get(target, prop, receiver);
    },
  });

  exported.apply(strictCtx);

  const openCalls = [];
  const fakeUiWorkspace = { openWorkspace: async (id) => { openCalls.push(id); return 's-new'; } };
  const guardInject = deferred.find((entry) => Array.isArray(entry.deps) && entry.deps.includes('uiWorkspace'));
  assert.ok(guardInject, 'installViewerReuseGuard registers deferred uiWorkspace inject');
  const strictScope = new Proxy({ get: (name) => name === 'uiWorkspace' ? fakeUiWorkspace : undefined }, {
    get(target, prop, receiver) {
      if (prop === 'uiWorkspace') throw new Error('cannot get property "uiWorkspace" without inject');
      return Reflect.get(target, prop, receiver);
    },
  });
  guardInject.cb(strictScope);
  assert.ok(fakeUiWorkspace.__bizsimViewerGuard, 'deferred uiWorkspace inject installs viewer reuse guard');
  await fakeUiWorkspace.openWorkspace('w-missing');
  assert.deepEqual(openCalls, ['w-missing']);

  // Also verify AskOptions (rendered by briefDocument) exposes aria-expanded on the fold toggle when > 3 options exist.
  const { exported: askExp } = loadClientBundle({ react: runtime.React });
  const docTree = askExp.briefDocument({
    t: (k) => k,
    cwd: '/ws',
    p: {
      run: { id: 'case-x', path: '/ws/runs/case-x', as_of: '2026-11-27T00:00:00Z' },
      readiness: { state: 'ready' },
      brief: {
        call: { recommendation: 'go', confidence: 'high', confidence_reason: 'ok' },
        crux: [],
        gaps: [],
        ask: {
          question: 'Pick route',
          recommended: 'Opt 1',
          options: [
            { label: 'Opt 1' },
            { label: 'Opt 2' },
            { label: 'Opt 3' },
            { label: 'Opt 4' },
          ],
        },
      },
      process: { level: 'decision', steps: [] },
      ask: { hitl: null },
      final: { exists: false },
    },
  });
  const renderAll = async (node) => {
    if (!node || typeof node !== 'object') return node;
    if (Array.isArray(node)) return Promise.all(node.map(renderAll));
    if (typeof node.type === 'function') {
      const mergedProps = node.kids?.length ? { ...(node.props || {}), children: node.kids } : (node.props || {});
      return renderAll(await settle(runtime, node.type, mergedProps));
    }
    return {
      ...node,
      props: node.props ? { ...node.props, children: await renderAll(node.props.children) } : node.props,
      kids: await renderAll(node.kids),
    };
  };
  const toggleBtn = await renderAll(docTree);
  const foldMatch = JSON.stringify(toggleBtn).includes('"aria-expanded":false');
  assert.ok(foldMatch, 'AskOptions fold toggle button marks aria-expanded: false');
  runtime.dispose();
});

test('CaseCard renders recommendation verdict badge when row.recommendation is present', () => {
  const runtime = hooksRuntime();
  const { exported } = loadClientBundle({ react: runtime.React });
  const registrations = [];
  const list = {
    getSnapshot: () => ({ items: [{ id: 'w1', workspaceId: 'w1', path: '/ws', title: 'ws' }], phase: 'ready', state: 'idle', error: null }),
    subscribe: () => () => {},
  };
  const ctx = {
    effect: (fn) => fn(),
    locale: { bind: () => (k) => (k === 'recommendation.conditional_go' ? 'Conditional go' : k), register: () => () => {}, getLocale: () => ({ active: 'en' }), subscribe: () => () => {} },
    sessions: { list: { getSnapshot: () => ({ byId: {} }) } },
    workspaces: { list },
    get: () => undefined,
    sidebarRightTabs: { register: () => () => {} },
    sidebarRight: { openTab: () => {} },
    slots: { inject: (_name, cb) => cb(), register: (opts, comp) => { registrations.push({ ...opts, comp }); return () => {}; } },
  };
  exported.apply(ctx);
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: true,
    status: 200,
    json: async () => ({
      cases: [{
        path: '/ws',
        isWorkspace: true,
        runs: [{
          path: '/ws/runs/case-rec',
          isRun: true,
          slug: 'case-rec',
          question: 'Expand to DACH?',
          phase: 'reviewed',
          ready: 'ready_with_gaps',
          recommendation: 'conditional_go',
          session: 'unlinked',
          sessionId: null,
          pending: 'candidate_disposition',
          updatedAt: '2026-11-28T00:00:00.000Z',
          error: null,
        }],
      }],
    }),
  });
  const tab = registrations.find((e) => e.key === CASES_ID);
  const surface = tab.comp({ sessionId: 's1', t: (k) => (k === 'recommendation.conditional_go' ? 'Conditional go' : k), locale: () => 'en' });
  const expand = (node) => {
    if (node === null || node === undefined || typeof node !== 'object') return node;
    if (Array.isArray(node)) return node.map(expand);
    if (typeof node.type === 'function') {
      const merged = node.kids?.length ? { ...(node.props || {}), children: node.kids } : (node.props || {});
      return expand(node.type(merged));
    }
    return { ...node, kids: (node.kids ?? []).map(expand) };
  };
  return settle(runtime, surface.type, surface.props).then((tree) => {
    assert.match(JSON.stringify(expand(tree)), /"bsim-tag bsim-tag--warn"\},"kids":\[\[\["Conditional go"\]\]\]/, 'CaseCard shows verdict badge when present');
  }).finally(() => {
    globalThis.fetch = previousFetch;
    runtime.dispose();
  });
});

test('Cases empty state offers one-click switch to default-bsim-workspace via POST /bizsim/workspace/default', async () => {
  const runtime = hooksRuntime();
  const { exported } = loadClientBundle({ react: runtime.React });
  const registrations = [];
  const opened = [];
  const calls = [];
  const uiWorkspace = {
    openWorkspace: async (workspaceId, _beforeOpen, options) => {
      opened.push({ workspaceId, options });
    },
  };
  const ctx = {
    effect: (fn) => fn(),
    locale: { bind: () => (k) => EN[k] || k, register: () => () => {}, getLocale: () => ({ active: 'en' }), subscribe: () => () => {} },
    sessions: { list: { getSnapshot: () => ({ byId: {} }) } },
    workspaces: { list: { getSnapshot: () => ({ items: [], phase: 'ready', state: 'idle', error: null }), subscribe: () => () => {} } },
    get: (name) => (name === 'uiWorkspace' ? uiWorkspace : undefined),
    sidebarRightTabs: { register: () => () => {} },
    sidebarRight: { openTab: () => {} },
    slots: { inject: (_name, cb) => cb(), register: (opts, comp) => { registrations.push({ ...opts, comp }); return () => {}; } },
  };
  exported.apply(ctx);
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async (url, options = {}) => {
    calls.push({ url: String(url), method: options.method || 'GET' });
    if (String(url) === 'bizsim/workspace/default' && options.method === 'POST') {
      return { ok: true, status: 200, json: async () => ({ workspaceId: 'ws-default-bsim', path: '/docs/deepseek-harness/default-bsim-workspace', title: 'default-bsim-workspace', created: true }) };
    }
    return { ok: true, status: 200, json: async () => ({ cases: [], currentRun: null }) };
  };
  const expand = (node) => {
    if (node === null || node === undefined || typeof node !== 'object') return node;
    if (Array.isArray(node)) return node.map(expand);
    if (typeof node.type === 'function') {
      const merged = node.kids?.length ? { ...(node.props || {}), children: node.kids } : (node.props || {});
      return expand(node.type(merged));
    }
    return { ...node, kids: (node.kids ?? []).map(expand) };
  };
  const findButtons = (node, out = []) => {
    if (!node || typeof node !== 'object') return out;
    if (Array.isArray(node)) { node.forEach((child) => findButtons(child, out)); return out; }
    if (node.type === 'button') out.push(node);
    (node.kids ?? []).forEach((child) => findButtons(child, out));
    return out;
  };
  try {
    const tab = registrations.find((e) => e.key === CASES_ID);
    const surface = tab.comp({ sessionId: 's1', locale: () => 'en' });
    const tree = await settle(runtime, surface.type, surface.props);
    const buttons = findButtons(expand(tree));
    const defBtn = buttons.find((btn) => /Start your first simulation/.test(JSON.stringify(btn)));
    assert.ok(defBtn, 'Cases empty state must offer Start your first simulation primary button');
    assert.match(JSON.stringify(tree), /bsim-cases-advanced/, 'pickProject must be folded under details.bsim-cases-advanced');
    assert.doesNotMatch(JSON.stringify(tree), /No case workspaces yet/);
    await defBtn.props.onClick();
    await new Promise((resolve) => setImmediate(resolve));
    assert.ok(calls.some((call) => call.url === 'bizsim/workspace/default' && call.method === 'POST'));
    assert.deepEqual(opened, [{ workspaceId: 'ws-default-bsim', options: { agentPreset: 'lead' } }]);
  } finally {
    globalThis.fetch = previousFetch;
    runtime.dispose();
  }
});

test('Cases empty state renders profile-configured defaultWorkspaceName from GET /bizsim/workspace in zh', async () => {
  const runtime = hooksRuntime();
  const { exported } = loadClientBundle({ react: runtime.React });
  const registrations = [];
  const opened = [];
  const uiWorkspace = {
    openWorkspace: async (workspaceId, _beforeOpen, options) => {
      opened.push({ workspaceId, options });
    },
  };
  const ctx = {
    effect: (fn) => fn(),
    locale: { bind: () => (k) => ZH[k] || k, register: () => () => {}, getLocale: () => ({ active: 'zh' }), subscribe: () => () => {} },
    sessions: { list: { getSnapshot: () => ({ byId: {} }) } },
    workspaces: { list: { getSnapshot: () => ({ items: [], phase: 'ready', state: 'idle', error: null }), subscribe: () => () => {} } },
    get: (name) => (name === 'uiWorkspace' ? uiWorkspace : undefined),
    sidebarRightTabs: { register: () => () => {} },
    sidebarRight: { openTab: () => {} },
    slots: { inject: (_name, cb) => cb(), register: (opts, comp) => { registrations.push({ ...opts, comp }); return () => {}; } },
  };
  exported.apply(ctx);
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async (url, options = {}) => {
    if (String(url) === 'bizsim/workspace') {
      return { ok: true, status: 200, json: async () => ({ workspace: null, exists: false, defaultWorkspaceName: 'acme-bsim-workspace' }) };
    }
    if (String(url) === 'bizsim/workspace/default' && options.method === 'POST') {
      return { ok: true, status: 200, json: async () => ({ workspaceId: 'ws-acme-1', path: '/docs/deepseek-harness/acme-bsim-workspace', title: 'acme-bsim-workspace', created: true }) };
    }
    return { ok: true, status: 200, json: async () => ({ cases: [], currentRun: null }) };
  };
  const expand = (node) => {
    if (node === null || node === undefined || typeof node !== 'object') return node;
    if (Array.isArray(node)) return node.map(expand);
    if (typeof node.type === 'function') {
      const merged = node.kids?.length ? { ...(node.props || {}), children: node.kids } : (node.props || {});
      return expand(node.type(merged));
    }
    return { ...node, kids: (node.kids ?? []).map(expand) };
  };
  const findButtons = (node, out = []) => {
    if (!node || typeof node !== 'object') return out;
    if (Array.isArray(node)) { node.forEach((child) => findButtons(child, out)); return out; }
    if (node.type === 'button') out.push(node);
    (node.kids ?? []).forEach((child) => findButtons(child, out));
    return out;
  };
  try {
    const tab = registrations.find((e) => e.key === CASES_ID);
    const surface = tab.comp({ sessionId: 's1', locale: () => 'zh' });
    const tree = await settle(runtime, surface.type, surface.props);
    const buttons = findButtons(expand(tree));
    const defBtn = buttons.find((btn) => /acme-bsim-workspace|开启第一次商业推演/.test(JSON.stringify(btn)));
    assert.ok(defBtn, `Cases empty state must render zh primary button for custom or default workspace, got: ${JSON.stringify(buttons)}`);
    await defBtn.props.onClick();
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(opened, [{ workspaceId: 'ws-acme-1', options: { agentPreset: 'lead' } }]);
  } finally {
    globalThis.fetch = previousFetch;
    runtime.dispose();
  }
});

test('CaseDetailPane renders legacy state and FINAL link for legacy runs instead of empty briefDocument', async () => {
  const findAll = (node, predicate, out = []) => {
    if (!node || typeof node !== 'object') return out;
    if (Array.isArray(node)) { node.forEach((child) => findAll(child, predicate, out)); return out; }
    if (predicate(node)) out.push(node);
    const ch = node.props && node.props.children;
    for (const child of [...(node.kids ?? []), ...(Array.isArray(ch) ? ch : ch ? [ch] : [])]) findAll(child, predicate, out);
    return out;
  };
  const prevFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const target = String(url);
    if (target === 'bizsim/cases') {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          cases: [{
            path: '/ws',
            isWorkspace: true,
            runs: [{
              path: '/ws/runs/case-legacy-reviewed', isRun: true, slug: 'case-legacy-reviewed',
              question: 'Legacy Q', phase: 'reviewed', updatedAt: '2026-11-10T00:00:00Z',
              ready: 'legacy', session: 'unlinked', sessionId: null, pending: null, error: null,
            }],
          }],
        }),
      };
    }
    if (target.startsWith('bizsim/projection?run=')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          run: { id: 'case-legacy-reviewed', path: '/ws/runs/case-legacy-reviewed', as_of: '2026-11-10T00:00:00Z' },
          legacy: true,
          readiness: { state: 'legacy' },
          brief: null,
          final: { exists: true },
        }),
      };
    }
    return { ok: true, status: 200, json: async () => ({}) };
  };
  const runtime = hooksRuntime();
  setReact(runtime.React);
  resetStore();
  const workspaces = {
    list: {
      getSnapshot: () => ({ items: [{ workspaceId: 'w1', id: 'w1', path: '/ws', title: 'ws' }], phase: 'ready', state: 'idle', error: null }),
      subscribe: () => () => {},
    },
  };
  const expand = (node) => {
    if (node === null || node === undefined || typeof node !== 'object') return node;
    if (Array.isArray(node)) return node.map(expand);
    if (typeof node.type === 'function') {
      const merged = node.kids?.length ? { ...(node.props || {}), children: node.kids } : (node.props || {});
      return expand(node.type(merged));
    }
    return { ...node, kids: (node.kids ?? []).map(expand) };
  };
  try {
    const props = { sessionId: 's1', t: (k) => k, locale: () => 'en', workspaces };
    const first = await settle(runtime, Cases, props);
    const card = findAll(first, (n) => n.props && typeof n.props.onSelect === 'function')[0];
    card.props.onSelect('/ws/runs/case-legacy-reviewed');
    const selectedTree = await settle(runtime, Cases, props);
    const detailEl = findAll(selectedTree, (n) => typeof n.type === 'function' && n.type.name === 'CaseDetailPane')[0];
    const detail = expand(await settle(runtime, detailEl.type, detailEl.props));
    const dumped = JSON.stringify(detail);
    assert.match(dumped, /brief\.legacy/, 'legacy run in CaseDetailPane must render brief.legacy state');
    assert.match(dumped, /bizsim\/final\?run=/, 'legacy run in CaseDetailPane must offer FINAL link');
    assert.doesNotMatch(dumped, /bsim-doc|brief\.noAgainst|brief\.noGaps/, 'legacy run must not fall through into empty briefDocument');
  } finally {
    runtime.dispose();
    resetStore();
    globalThis.fetch = prevFetch;
  }
});

test('CaseDetailPane classifies HTTP 500, corrupt JSON, run-set-as-workspace, and 200 no-run via projectionState', async () => {
  const findAll = (node, predicate, out = []) => {
    if (!node || typeof node !== 'object') return out;
    if (Array.isArray(node)) { node.forEach((child) => findAll(child, predicate, out)); return out; }
    if (predicate(node)) out.push(node);
    const ch = node.props && node.props.children;
    for (const child of [...(node.kids ?? []), ...(Array.isArray(ch) ? ch : ch ? [ch] : [])]) findAll(child, predicate, out);
    return out;
  };
  const prevFetch = globalThis.fetch;
  const expand = (node) => {
    if (node === null || node === undefined || typeof node !== 'object') return node;
    if (Array.isArray(node)) return node.map(expand);
    if (typeof node.type === 'function') {
      const merged = node.kids?.length ? { ...(node.props || {}), children: node.kids } : (node.props || {});
      return expand(node.type(merged));
    }
    return { ...node, kids: (node.kids ?? []).map(expand) };
  };
  const renderCaseWithProjection = async (slug, projectionResponse) => {
    const runPath = `/ws/runs/${slug}`;
    globalThis.fetch = async (url) => {
      const target = String(url);
      if (target === 'bizsim/cases') {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            cases: [{
              path: '/ws',
              isWorkspace: true,
              runs: [{
                path: runPath, isRun: true, slug,
                question: 'Q', phase: 'reviewed', updatedAt: '2026-12-03T00:00:00Z',
                ready: 'ready', session: 'unlinked', sessionId: null, pending: null, error: null,
              }],
            }],
          }),
        };
      }
      if (target.startsWith('bizsim/projection?run=')) return projectionResponse();
      return { ok: true, status: 200, json: async () => ({}) };
    };
    const runtime = hooksRuntime();
    setReact(runtime.React);
    resetStore();
    const workspaces = {
      list: {
        getSnapshot: () => ({ items: [{ workspaceId: 'w1', id: 'w1', path: '/ws', title: 'ws' }], phase: 'ready', state: 'idle', error: null }),
        subscribe: () => () => {},
      },
    };
    try {
      const props = { sessionId: 's1', t: (k) => k, locale: () => 'en', workspaces };
      const first = await settle(runtime, Cases, props);
      const card = findAll(first, (n) => n.props && typeof n.props.onSelect === 'function')[0];
      card.props.onSelect(runPath);
      const selectedTree = await settle(runtime, Cases, props);
      const detailEl = findAll(selectedTree, (n) => typeof n.type === 'function' && n.type.name === 'CaseDetailPane')[0];
      return JSON.stringify(expand(await settle(runtime, detailEl.type, detailEl.props)));
    } finally {
      runtime.dispose();
      resetStore();
    }
  };
  try {
    const http500 = await renderCaseWithProjection('case-500', () => ({ ok: false, status: 500, json: async () => ({ error: 'boom' }) }));
    assert.match(http500, /brief\.error/, 'HTTP 500 must render brief.error');
    assert.doesNotMatch(http500, /brief\.unreadable/, 'HTTP 500 must not be mislabeled brief.unreadable');

    const corruptJson = await renderCaseWithProjection('case-badjson', () => ({ ok: true, status: 200, json: async () => { throw new SyntaxError('Unexpected token'); } }));
    assert.match(corruptJson, /brief\.error/, 'corrupt JSON must render brief.error');
    assert.doesNotMatch(corruptJson, /brief\.unreadable/, 'corrupt JSON must not be mislabeled brief.unreadable');

    const runSet = await renderCaseWithProjection('case-runset', () => ({ ok: false, status: 400, json: async () => ({ code: 'run-set-as-workspace', workspace: '/ws' }) }));
    assert.match(runSet, /brief\.runSet/, 'run-set-as-workspace must render RunSetState (brief.runSet)');
    assert.doesNotMatch(runSet, /brief\.unreadable/, 'run-set-as-workspace must not be mislabeled brief.unreadable');

    const noRun = await renderCaseWithProjection('case-norun', () => ({ ok: true, status: 200, json: async () => ({ code: 'no-run', run: null }) }));
    assert.match(noRun, /brief\.noCase/, '200 no-run must render brief.noCase');
    assert.doesNotMatch(noRun, /bsim-doc|brief\.noAgainst/, '200 no-run must not fall through into empty briefDocument');
  } finally {
    globalThis.fetch = prevFetch;
  }
});

// BUG-456 regression
test('CaseDetailPane forwards non-null sessionId to FINAL and document links', async () => {
  const findAll = (node, predicate, out = []) => {
    if (!node || typeof node !== 'object') return out;
    if (Array.isArray(node)) { node.forEach((child) => findAll(child, predicate, out)); return out; }
    if (predicate(node)) out.push(node);
    const ch = node.props && node.props.children;
    for (const child of [...(node.kids ?? []), ...(Array.isArray(ch) ? ch : ch ? [ch] : [])]) findAll(child, predicate, out);
    return out;
  };
  const expand = (node) => {
    if (node === null || node === undefined || typeof node !== 'object') return node;
    if (Array.isArray(node)) return node.map(expand);
    if (typeof node.type === 'function') {
      const merged = node.kids?.length ? { ...(node.props || {}), children: node.kids } : (node.props || {});
      return expand(node.type(merged));
    }
    return { ...node, kids: (node.kids ?? []).map(expand) };
  };
  const prevFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const target = String(url);
    if (target === 'bizsim/cases') {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          cases: [{
            path: '/ws',
            isWorkspace: true,
            runs: [{
              path: '/ws/runs/case-doc-links', isRun: true, slug: 'case-doc-links',
              question: 'Q', phase: 'reviewed', updatedAt: '2026-12-03T00:00:00Z',
              ready: 'ready', session: 'unlinked', sessionId: null, pending: null, error: null,
            }],
          }],
        }),
      };
    }
    if (target.startsWith('bizsim/projection?run=')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          run: { id: 'case-doc-links', path: '/ws/runs/case-doc-links', phase: 'reviewed' },
          readiness: { state: 'ready' },
          brief: { call: { recommendation: 'go', confidence_reason: 'ok' }, crux: [], against: {}, gaps: [], ask: null },
          process: { steps: [{ id: 'basis', state: 'ran' }] },
          final: { exists: true, path: 'deliverables/FINAL.md' },
          legacy: false,
        }),
      };
    }
    return { ok: true, status: 200, json: async () => ({}) };
  };
  const openedDocs = [];
  const runtime = hooksRuntime();
  setReact(runtime.React);
  resetStore();
  try {
    const workspaces = {
      list: {
        getSnapshot: () => ({ items: [{ workspaceId: 'w1', id: 'w1', path: '/ws', title: 'ws' }], phase: 'ready', state: 'idle', error: null }),
        subscribe: () => () => {},
      },
    };
    const props = {
      sessionId: 'sess-active-1',
      t: (k) => k,
      locale: () => 'en',
      workspaces,
      openDocument: (sid, runPath, rel) => { openedDocs.push({ sid, runPath, rel }); return true; },
    };
    const first = await settle(runtime, Cases, props);
    findAll(first, (n) => n.props && typeof n.props.onSelect === 'function')[0].props.onSelect('/ws/runs/case-doc-links');
    const selectedTree = await settle(runtime, Cases, props);
    const detailEl = findAll(selectedTree, (n) => typeof n.type === 'function' && n.type.name === 'CaseDetailPane')[0];
    const detailTree = expand(await settle(runtime, detailEl.type, detailEl.props));

    const finalAnchor = findAll(detailTree, (n) => n.type === 'a' && typeof n.props?.onClick === 'function')[0];
    assert.ok(finalAnchor, 'FINAL anchor in CaseDetailPane must wire onClick when active session exists');
    finalAnchor.props.onClick({ preventDefault: () => {} });
    assert.deepEqual(openedDocs[0], { sid: 'sess-active-1', runPath: '/ws/runs/case-doc-links', rel: 'deliverables/FINAL.md' });

    const basisBtn = findAll(detailTree, (n) => n.type === 'button' && JSON.stringify(n).includes('doc.basis'))[0];
    assert.ok(basisBtn, 'CaseDetailPane EvidenceFooter must render basis document button');
    basisBtn.props.onClick();
    assert.deepEqual(openedDocs[1], { sid: 'sess-active-1', runPath: '/ws/runs/case-doc-links', rel: 'basis/BASIS.md' });
  } finally {
    globalThis.fetch = prevFetch;
    runtime.dispose();
    resetStore();
  }
});

// BUG-457 regression
test('Cases filterTabs classify status=superseded under closed rather than active', async () => {
  const findAll = (node, predicate, out = []) => {
    if (!node || typeof node !== 'object') return out;
    if (Array.isArray(node)) { node.forEach((child) => findAll(child, predicate, out)); return out; }
    if (predicate(node)) out.push(node);
    const ch = node.props && node.props.children;
    for (const child of [...(node.kids ?? []), ...(Array.isArray(ch) ? ch : ch ? [ch] : [])]) findAll(child, predicate, out);
    return out;
  };
  const prevFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (String(url) === 'bizsim/cases') {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          cases: [{
            path: '/ws',
            isWorkspace: true,
            runs: [
              { path: '/ws/runs/case-sup', isRun: true, slug: 'case-sup', question: 'Superseded', phase: 'basis', status: 'superseded', updatedAt: '2026-12-03T00:00:00Z', ready: false, session: 'unlinked', sessionId: null, pending: null, error: null },
              { path: '/ws/runs/case-live', isRun: true, slug: 'case-live', question: 'Live', phase: 'basis', status: 'active', updatedAt: '2026-12-03T00:00:00Z', ready: false, session: 'unlinked', sessionId: null, pending: null, error: null },
            ],
          }],
        }),
      };
    }
    return { ok: true, status: 200, json: async () => ({}) };
  };
  const runtime = hooksRuntime();
  setReact(runtime.React);
  resetStore();
  try {
    const workspaces = {
      list: {
        getSnapshot: () => ({ items: [{ workspaceId: 'w1', id: 'w1', path: '/ws', title: 'ws' }], phase: 'ready', state: 'idle', error: null }),
        subscribe: () => () => {},
      },
    };
    const props = { sessionId: 's1', t: (k) => k, locale: () => 'en', workspaces };
    const allTree = await settle(runtime, Cases, props);
    const pills = findAll(allTree, (n) => n.props && String(n.props.className || '').includes('bsim-filter-pill'));
    const activePill = pills.find((p) => JSON.stringify(p).includes('cases.filterActive'));
    const closedPill = pills.find((p) => JSON.stringify(p).includes('cases.filterClosed'));
    assert.ok(activePill && closedPill);

    activePill.props.onClick();
    const activeTree = JSON.stringify(await settle(runtime, Cases, props));
    assert.doesNotMatch(activeTree, /case-sup/, 'status=superseded must not appear under Active filter');
    assert.match(activeTree, /case-live/);

    closedPill.props.onClick();
    const closedTree = JSON.stringify(await settle(runtime, Cases, props));
    assert.match(closedTree, /case-sup/, 'status=superseded must appear under Closed filter');
    assert.doesNotMatch(closedTree, /case-live/);
  } finally {
    globalThis.fetch = prevFetch;
    runtime.dispose();
    resetStore();
  }
});

test('BUG-557: installViewerReuseGuard disposes cleanly across Cordis-style shadow method Proxies and does not double-wrap on remount', async () => {
  const prevFetch = globalThis.fetch;
  const retireCalls = [];
  globalThis.fetch = async (url, init) => {
    if (String(url).includes('bizsim/session/enter')) {
      retireCalls.push(JSON.parse(String(init?.body || '{}')));
      return { ok: true, status: 200, json: async () => ({ run: null, retired: [] }) };
    }
    return { ok: true, status: 200, json: async () => ({}) };
  };
  const runtime = hooksRuntime();
  const { exported } = loadClientBundle({ react: runtime.React });
  try {
    const rawService = {
      openCalls: 0,
      async openWorkspace(workspaceId) {
        this.openCalls += 1;
        return `new-${workspaceId}-${this.openCalls}`;
      },
    };
    // Mirror Cordis Service proxy: every property access returns a new shadow closure wrapper.
    const uiWorkspaceProxy = new Proxy(rawService, {
      get(target, prop, receiver) {
        const value = Reflect.get(target, prop, receiver);
        if (typeof value === 'function') {
          return function shadowMethod(...args) {
            return value.apply(target, args);
          };
        }
        return value;
      },
    });
    const sessionsById = {
      'sess-viewer': { id: 'sess-viewer', blank: true, cwd: '/ws', projectionValues: { workingDirectory: '/ws/runs/case-a' } },
    };
    const makeCtx = () => {
      const cleanups = [];
      const ctx = {
        effect: (fn) => cleanups.push(fn()),
        locale: { bind: () => (k) => k, register: () => () => {}, getLocale: () => ({ active: 'en' }), subscribe: () => () => {} },
        sessions: { list: { getSnapshot: () => ({ ids: ['sess-viewer'], byId: sessionsById }) } },
        workspaces: {
          list: {
            getSnapshot: () => ({ items: [{ workspaceId: 'w1', id: 'w1', path: '/ws', sessionIds: ['sess-viewer'] }], archivedSessionIds: [] }),
            subscribe: () => () => {},
          },
        },
        get: (name) => (name === 'uiWorkspace' ? uiWorkspaceProxy : undefined),
        sidebarRightTabs: { register: () => () => {} },
        sidebarRight: { openTab: () => {} },
        slots: { inject: () => () => {}, register: () => () => {} },
        _dispose: () => cleanups.splice(0).forEach((fn) => { if (typeof fn === 'function') fn(); }),
      };
      return ctx;
    };

    const ctx1 = makeCtx();
    exported.apply(ctx1);
    ctx1._dispose();

    // After dispose, openWorkspace must NOT call retireWorkspaceViewers at all.
    await uiWorkspaceProxy.openWorkspace('w1');
    assert.equal(retireCalls.length, 0, 'disposed plugin must not run viewer retirement guard');

    // Remount on the same Cordis proxy must install exactly one guard (not stack 2x).
    const ctx2 = makeCtx();
    exported.apply(ctx2);
    await uiWorkspaceProxy.openWorkspace('w1');
    assert.equal(retireCalls.length, 1, 'remounted plugin must invoke retireWorkspaceViewers exactly once');
    ctx2._dispose();
  } finally {
    globalThis.fetch = prevFetch;
    runtime.dispose();
  }
});

test('BUG-563: blankWorkspaceMembers excludes external retainedBy.mainView and other browser tabs in localStorage while preserving single-tab retirement', async () => {
  const prevFetch = globalThis.fetch;
  const prevStorage = globalThis.localStorage;
  const storageMap = new Map();
  globalThis.localStorage = {
    getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
    setItem: (k, v) => { storageMap.set(k, String(v)); },
    removeItem: (k) => { storageMap.delete(k); },
  };
  const enterCalls = [];
  let seq = 0;
  globalThis.fetch = async (url, init) => {
    if (String(url).includes('bizsim/session/enter')) {
      const body = JSON.parse(String(init?.body || '{}'));
      enterCalls.push(body);
      return { ok: true, status: 200, json: async () => ({ run: body.run ?? null, retired: [] }) };
    }
    return { ok: true, status: 200, json: async () => ({}) };
  };
  const runtime = hooksRuntime();
  const { exported } = loadClientBundle({ react: runtime.React });
  try {
    // Seed active viewer held by another browser tab in shared localStorage.
    globalThis.localStorage.setItem('bizsim.activeViewers.v1', JSON.stringify({
      'other-tab-id': { sessionId: 'sess-tab-a', ts: Date.now() },
    }));
    const sessionsById = {
      'sess-tab-a': { id: 'sess-tab-a', blank: true, cwd: '/ws', projectionValues: { workingDirectory: '/ws/runs/case-a' } },
      'sess-retained-other': { id: 'sess-retained-other', blank: true, cwd: '/ws', retainedBy: { mainView: 1 }, projectionValues: { workingDirectory: '/ws/runs/case-r' } },
      'sess-idle-orphan': { id: 'sess-idle-orphan', blank: true, cwd: '/ws', projectionValues: { workingDirectory: '/ws/runs/case-orphan' } },
    };
    const ids = Object.keys(sessionsById);
    const sessions = {
      list: { getSnapshot: () => ({ ids, byId: sessionsById }), subscribe: () => () => {} },
      create: async () => {
        seq += 1;
        const id = `sess-new-${seq}`;
        sessionsById[id] = { id, blank: true, cwd: '/ws', projectionValues: { workingDirectory: '/ws' } };
        ids.push(id);
        return id;
      },
    };
    const ctx = {
      effect: () => () => {},
      locale: { bind: () => (k) => k, register: () => () => {}, getLocale: () => ({ active: 'en' }), subscribe: () => () => {} },
      sessions,
      workspaces: {
        list: {
          getSnapshot: () => ({ items: [{ workspaceId: 'w1', id: 'w1', path: '/ws', sessionIds: ids }], archivedSessionIds: [] }),
          subscribe: () => () => {},
        },
        archiveSession: async () => {},
      },
      get: (name) => (name === 'uiWorkspace' ? { openSession: () => {}, openWorkspace: async () => 'x' } : undefined),
      sidebarRightTabs: { register: () => () => {} },
      sidebarRight: { openTab: () => {} },
      slots: { inject: () => () => {}, register: () => () => {} },
    };
    exported.apply(ctx);

    await exported.openCase(ctx, 'w1', '/ws/runs/case-b', { view: true, workspacePath: '/ws' });
    const viewCall = enterCalls.find((c) => c.mode === 'view');
    assert.ok(viewCall, 'openCase submits POST /bizsim/session/enter');
    assert.equal(viewCall.candidates.includes('sess-tab-a'), false, 'must exclude viewer open in another tab');
    assert.equal(viewCall.candidates.includes('sess-retained-other'), false, 'must exclude session retained by another mainView');
    assert.equal(viewCall.candidates.includes('sess-idle-orphan'), true, 'idle unretained orphan remains a retirement candidate');
    assert.deepEqual(viewCall.activeSessions, ['sess-tab-a'], 'must forward activeSessions from other tabs to host');
  } finally {
    globalThis.fetch = prevFetch;
    globalThis.localStorage = prevStorage;
    runtime.dispose();
  }
});

test('BUG-548: CaseDetailPane evidence button opens case session and previews document when sidebarRight surface is unmounted', async () => {
  const prevFetch = globalThis.fetch;
  const runtime = hooksRuntime();
  const { exported } = loadClientBundle({ react: runtime.React });
  setReact(runtime.React);
  resetStore();
  let mountedSid = null;
  const mountListeners = [];
  const openedResources = [];
  const openedSessions = [];
  globalThis.fetch = async (url, init) => {
    const target = String(url);
    if (target.includes('bizsim/cases')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          cases: [{
            path: '/ws',
            isWorkspace: true,
            runs: [{
              path: '/ws/runs/case-doc-548',
              isRun: true,
              slug: 'case-doc-548',
              question: 'Should we expand?',
              phase: 'reviewed',
              status: 'active',
              updatedAt: '2026-12-05T00:00:00Z',
              ready: 'ready',
              session: 'linked',
              sessionId: 'sess-doc-548',
              pending: null,
              error: null,
            }],
          }],
        }),
      };
    }
    if (target.includes('bizsim/projection')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          run: { id: 'case-doc-548', path: '/ws/runs/case-doc-548', phase: 'reviewed', as_of: '2026-12-05T00:00:00Z' },
          readiness: { state: 'ready', missing: [], errors: [] },
          brief: { call: { recommendation: 'go', confidence: 'high', confidence_reason: 'ok' }, crux: [], gaps: [], ask: { question: 'Go?', options: [] }, against: {} },
          process: { level: 'standard', steps: [{ id: 'basis', state: 'ran' }, { id: 'scenarios', state: 'ran' }] },
          final: { exists: false },
          errors: [],
          missing: [],
        }),
      };
    }
    if (target.includes('bizsim/session/enter') && init?.method === 'POST') {
      return { ok: true, status: 200, json: async () => ({ run: '/ws/runs/case-doc-548', retired: [] }) };
    }
    return { ok: true, status: 200, json: async () => ({}) };
  };
  try {
    const regs = [];
    const uiWorkspace = {
      openSession: (sid) => {
        openedSessions.push(sid);
        setTimeout(() => {
          mountedSid = sid;
          mountListeners.slice().forEach((fn) => fn());
        }, 0);
      },
      openWorkspace: async () => 'x',
    };
    const sidebarRight = {
      mounted: {
        getSnapshot: () => mountedSid,
        subscribe: (fn) => { mountListeners.push(fn); return () => {}; },
      },
      openTab: () => {},
      openResource: (address, opts) => {
        if (!mountedSid) throw new Error('sidebarRight: no session surface is mounted');
        openedResources.push({ address, opts });
      },
    };
    exported.apply({
      effect: (fn) => fn(),
      locale: { bind: () => (k) => k, register: () => () => {}, getLocale: () => ({ active: 'en' }), subscribe: () => () => {} },
      sessions: {
        create: async () => 'sess-new-548',
        list: { getSnapshot: () => ({ ids: ['sess-doc-548'], byId: { 'sess-doc-548': { id: 'sess-doc-548', blank: false, cwd: '/ws' } } }), subscribe: () => () => {} },
      },
      workspaces: {
        list: { getSnapshot: () => ({ items: [{ workspaceId: 'w1', id: 'w1', path: '/ws', title: 'ws', sessionIds: ['sess-doc-548'] }], archivedSessionIds: [], phase: 'ready', state: 'idle' }), subscribe: () => () => {} },
      },
      get: (name) => (name === 'uiWorkspace' ? uiWorkspace : name === 'sidebarRight' ? sidebarRight : undefined),
      sidebarRightTabs: { register: () => () => {} },
      sidebarRight,
      slots: { inject: (_n, cb) => cb(), register: (o, c) => { regs.push({ ...o, component: c }); return () => {}; } },
    });
    const casesReg = regs.find((r) => r.name === 'main' && r.key === 'dsh-bizsim-cases');
    assert.ok(casesReg);
    const findDeep = (node, pred) => {
      if (!node || typeof node !== 'object') return null;
      if (Array.isArray(node)) {
        for (const item of node) { const hit = findDeep(item, pred); if (hit) return hit; }
        return null;
      }
      if (pred(node)) return node;
      return findDeep(node.kids, pred) || findDeep(node.props?.children, pred);
    };
    const outerCases = await settle(runtime, casesReg.component, { sessionId: 's0', t: (k) => k });
    const casesNode = findDeep(outerCases, (n) => n && n.type && n.type.name === 'Cases') || { type: casesReg.component, props: outerCases.props };
    const listTree = await settle(runtime, casesNode.type, casesNode.props);
    const rowEl = findDeep(listTree, (n) => n && n.props && typeof n.props.onSelect === 'function');
    assert.ok(rowEl, 'Cases renders selectable row');
    rowEl.props.onSelect('/ws/runs/case-doc-548');
    const selTree = await settle(runtime, casesNode.type, casesNode.props);
    const detailNode = findDeep(selTree, (n) => n && n.type && n.type.name === 'CaseDetailPane');
    assert.ok(detailNode, 'Cases mounts CaseDetailPane');
    const expandTree = (node) => {
      if (!node || typeof node !== 'object') return node;
      if (Array.isArray(node)) return node.map(expandTree);
      if (typeof node.type === 'function') {
        const kids = (node.kids ?? []).length === 1 ? node.kids[0] : (node.kids ?? []);
        return expandTree(node.type({ ...(node.props ?? {}), children: kids }));
      }
      return { ...node, kids: (node.kids ?? []).map(expandTree) };
    };
    const detailTree = expandTree(await settle(runtime, detailNode.type, detailNode.props));
    const basisBtn = findDeep(detailTree, (n) => n && (n.type === 'button' || n.type === 'dsh-btn') && JSON.stringify(n.kids || n.props?.children || '').includes('doc.basis'));
    assert.ok(basisBtn, 'CaseDetailPane renders doc.basis evidence button');
    basisBtn.props.onClick();
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(openedSessions.length, 1, 'clicking evidence button while unmounted opens the case session');
    assert.equal(openedResources.length, 1, 'evidence document opens once session surface mounts');
    assert.match(openedResources[0].address, /basis\/BASIS\.md$/);
  } finally {
    globalThis.fetch = prevFetch;
    runtime.dispose();
    resetStore();
  }
});

test('trackTabMainView tracks mainView retain transitions and binds window lifecycle listeners cleanly', () => {
  const prevWindow = globalThis.window;
  const listeners = {};
  const added = [];
  const removed = [];
  globalThis.window = {
    addEventListener: (ev, fn) => { added.push(ev); listeners[ev] = fn; },
    removeEventListener: (ev, fn) => { removed.push(ev); if (listeners[ev] === fn) delete listeners[ev]; },
  };
  try {
    let snap = { byId: { 's-ret': { retainedBy: { mainView: 1 } } }, ids: ['s-ret'] };
    let onSnap;
    const stop = trackTabMainView({
      sessions: {
        list: {
          getSnapshot: () => snap,
          subscribe: (cb) => { onSnap = cb; return () => { onSnap = null; }; },
        },
      },
    });
    assert.ok(added.includes('pagehide') && added.includes('beforeunload'));
    snap = { byId: { 's-ret': { retainedBy: { mainView: 0 } } }, ids: ['s-ret'] };
    if (onSnap) onSnap();
    if (listeners.pagehide) listeners.pagehide();
    stop();
    assert.ok(removed.includes('pagehide') && removed.includes('beforeunload'));
  } finally {
    setTabActiveViewer('');
    if (prevWindow === undefined) delete globalThis.window;
    else globalThis.window = prevWindow;
  }
});

test('BUG-574: new session from a case viewer starts on the project workspace, not the case run', async () => {
  const { apply } = await import('../../packages/bizsim-pack/src/client/registration.mjs');
  const prevFetch = globalThis.fetch;
  const runtime = hooksRuntime();
  setReact(runtime.React);
  resetStore();
  const regs = [];
  const enterCalls = [];
  const sessionsById = {
    'sess-viewer': {
      id: 'sess-viewer',
      blank: true,
      cwd: '/ws',
      retainedBy: { mainView: 1 },
      projectionValues: { workingDirectory: '/ws/runs/case-rich', agentPreset: 'lead' },
    },
  };
  const ids = ['sess-viewer'];
  const archivedSessionIds = [];
  let seq = 0;
  let activeOpened = '';
  const uiWorkspace = {
    openSession: (sid) => { activeOpened = sid; },
    openWorkspace: async (wsId, beforeOpen, opts) => {
      const targetWs = wsId === 'w1' ? '/ws' : '';
      const blank = ids.find((id) => {
        const s = sessionsById[id];
        return s && s.blank && s.cwd === targetWs && !archivedSessionIds.includes(id)
          && (!opts?.agentPreset || !s.projectionValues?.agentPreset || s.projectionValues.agentPreset === opts.agentPreset);
      });
      let sid = blank;
      if (!sid) {
        seq += 1;
        sid = `sess-fresh-${seq}`;
        sessionsById[sid] = { id: sid, blank: true, cwd: '/ws', projectionValues: { workingDirectory: '/ws', agentPreset: 'lead' } };
        ids.push(sid);
      }
      if (typeof beforeOpen === 'function') beforeOpen(sid);
      activeOpened = sid;
    },
    startSession: (wsId, opts) => uiWorkspace.openWorkspace(wsId || 'w1', undefined, opts),
  };
  globalThis.fetch = async (url, init) => {
    const target = String(url);
    if (target.includes('bizsim/session/enter')) {
      const body = JSON.parse(String(init?.body || '{}'));
      enterCalls.push(body);
      if (body.mode === 'retire' && Array.isArray(body.candidates)) {
        for (const c of body.candidates) {
          if (!archivedSessionIds.includes(c)) archivedSessionIds.push(c);
        }
        return { ok: true, status: 200, json: async () => ({ run: null, retired: body.candidates }) };
      }
      if (body.mode === 'reset' && body.sessionId && sessionsById[body.sessionId]) {
        sessionsById[body.sessionId].projectionValues.workingDirectory = body.workspace || '/ws';
        return { ok: true, status: 200, json: async () => ({ run: null, reset: body.workspace || '/ws' }) };
      }
    }
    return { ok: true, status: 200, json: async () => ({}) };
  };
  const ctx = {
    effect: (fn) => { const d = fn(); if (typeof d === 'function') test.after(d); return d; },
    locale: { bind: () => (k) => k, register: () => () => {}, getLocale: () => ({ active: 'en' }), subscribe: () => () => {} },
    sessions: { list: { getSnapshot: () => ({ ids, byId: sessionsById }), subscribe: () => () => {} }, create: async () => 'sess-fallback' },
    workspaces: {
      list: { getSnapshot: () => ({ items: [{ workspaceId: 'w1', id: 'w1', path: '/ws', title: 'WS', sessionIds: ids }], archivedSessionIds, phase: 'ready' }), subscribe: () => () => {} },
      archiveSession: async (id) => { if (!archivedSessionIds.includes(id)) archivedSessionIds.push(id); },
    },
    get: (name) => (name === 'uiWorkspace' ? uiWorkspace : undefined),
    sidebarRightTabs: { register: () => () => {} },
    sidebarRight: { openTab: () => {} },
    slots: { inject: (_n, cb) => cb(), register: (o, c) => { regs.push({ ...o, component: c }); return () => {}; } },
  };
  try {
    apply(ctx);
    const casesReg = regs.find((r) => r.name === 'main' && r.key === CASES_ID);
    const el = casesReg.component({ sessionId: 'sess-viewer', t: (k) => k });
    await el.props.onNewSimulation();
    assert.ok(activeOpened, 'a session should be opened');
    assert.equal(
      sessionsById[activeOpened].projectionValues.workingDirectory,
      '/ws',
      'landed new session must have workingDirectory on project workspace, not case run',
    );
  } finally {
    globalThis.fetch = prevFetch;
    setTabActiveViewer('');
    runtime.dispose();
    resetStore();
  }
});

test('BUG-583: a stale case open cannot activate over the latest one', async () => {
  const { openCase } = await import('../../packages/bizsim-pack/src/client/surfaces/actions.mjs');
  const prevFetch = globalThis.fetch;
  const opened = [];
  const resolvers = {};
  globalThis.fetch = async (url, init) => {
    if (String(url).includes('bizsim/session/enter')) {
      const body = JSON.parse(String(init?.body || '{}'));
      return new Promise((resolve) => {
        resolvers[body.run] = () => resolve({ ok: true, status: 200, json: async () => ({ run: body.run, retired: [] }) });
      });
    }
    return { ok: true, status: 200, json: async () => ({}) };
  };
  let seq = 0;
  const ctx = {
    sessions: {
      list: { getSnapshot: () => ({ ids: [], byId: {} }) },
      create: async () => `sess-${++seq}`,
    },
    workspaces: {
      list: { getSnapshot: () => ({ items: [{ workspaceId: 'w1', id: 'w1', path: '/ws', sessionIds: [] }], archivedSessionIds: [] }) },
    },
    get: (name) => (name === 'uiWorkspace' ? { openSession: (id) => opened.push(id) } : undefined),
    sidebarRight: { openTab: () => {} },
  };
  try {
    const first = openCase(ctx, 'w1', '/ws/runs/case-1', { workspacePath: '/ws', openBrief: false });
    const second = openCase(ctx, 'w1', '/ws/runs/case-2', { workspacePath: '/ws', openBrief: false });
    await new Promise((r) => setImmediate(r));
    if (resolvers['/ws/runs/case-2']) resolvers['/ws/runs/case-2']();
    await second;
    if (resolvers['/ws/runs/case-1']) resolvers['/ws/runs/case-1']();
    await first;
    assert.deepEqual(opened, ['sess-2'], 'only the latest open request may activate its session');
  } finally {
    globalThis.fetch = prevFetch;
  }
});

test('BUG-591: a read-only case viewer locks the composer via conversation.blocks until retired or non-blank', async () => {
  const { apply } = await import('../../packages/bizsim-pack/src/client/registration.mjs');
  const runtime = hooksRuntime();
  setReact(runtime.React);
  resetStore();
  const blockCalls = [];
  const blockState = new Map();
  let sessionsById = {
    'sess-viewer': {
      id: 'sess-viewer',
      blank: true,
      cwd: '/ws',
      retainedBy: { mainView: 1 },
      projectionValues: { workingDirectory: '/ws/runs/case-ro', agentPreset: 'lead' },
    },
    'sess-live': {
      id: 'sess-live',
      blank: false,
      cwd: '/ws',
      projectionValues: { workingDirectory: '/ws/runs/case-live', agentPreset: 'lead' },
    },
  };
  let listener = null;
  const cleanups = [];
  const ctx = {
    effect: (fn) => { const d = fn(); if (typeof d === 'function') cleanups.push(d); return d; },
    locale: { bind: () => (k) => k, register: () => () => {}, getLocale: () => ({ active: 'en' }), subscribe: () => () => {} },
    sessions: {
      list: {
        getSnapshot: () => ({ ids: Object.keys(sessionsById), byId: sessionsById }),
        subscribe: (cb) => { listener = cb; return () => { listener = null; }; },
      },
    },
    workspaces: {
      list: { getSnapshot: () => ({ items: [{ workspaceId: 'w1', id: 'w1', path: '/ws', sessionIds: Object.keys(sessionsById) }], archivedSessionIds: [] }), subscribe: () => () => {} },
    },
    get: (name) => (name === 'conversation'
      ? { blocks: { set: (sid, val) => { blockCalls.push({ sid, val }); if (val) blockState.set(sid, val); else blockState.delete(sid); } } }
      : undefined),
    sidebarRightTabs: { register: () => () => {} },
    sidebarRight: { openTab: () => {} },
    slots: { inject: () => () => {}, register: () => () => {} },
  };
  try {
    apply(ctx);
    assert.ok(blockState.get('sess-viewer')?.reason, 'blank case viewer must be locked via conversation.blocks');
    assert.equal(blockState.get('sess-live'), undefined, 'active non-blank session must stay unlocked');
    sessionsById['sess-viewer'] = { ...sessionsById['sess-viewer'], blank: false };
    if (listener) listener();
    assert.equal(blockState.get('sess-viewer'), undefined, 'becoming non-blank clears the composer block');
  } finally {
    cleanups.splice(0).forEach((fn) => fn());
    setTabActiveViewer('');
    runtime.dispose();
    resetStore();
  }
});

test('BUG-592: a pending HITL with a dead linked session offers a way to open and answer it', async () => {
  const { CaseProgressDock } = await import('../../packages/bizsim-pack/src/client/surfaces/ambient.mjs');
  const { briefNotReady } = await import('../../packages/bizsim-pack/src/client/surfaces/brief.mjs');
  const { resumePendingCaseInChat } = await import('../../packages/bizsim-pack/src/client/surfaces/actions.mjs');
  const prevFetch = globalThis.fetch;
  const runtime = hooksRuntime();
  setReact(runtime.React);
  resetStore();
  globalThis.fetch = async (url) => {
    if (String(url).includes('bizsim/projection')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          run: { id: 'case-h1', path: '/ws/runs/case-h1', phase: 'reviewed', as_of: '2026-12-05T00:00:00Z' },
          readiness: { state: 'not_ready', completeness: 'incomplete', missing: [{ field: 'brief', why: 'not settled' }] },
          ask: { hitl: { type: 'review_route', question: 'Ready for review route?' } },
          final: { exists: false },
          errors: [],
          missing: [{ field: 'brief', why: 'not settled' }],
        }),
      };
    }
    return { ok: true, status: 200, json: async () => ({}) };
  };
  const resumed = [];
  const findDeep = (node, pred) => {
    if (!node || typeof node !== 'object') return null;
    if (Array.isArray(node)) {
      for (const item of node) { const hit = findDeep(item, pred); if (hit) return hit; }
      return null;
    }
    if (pred(node)) return node;
    return findDeep(node.kids, pred) || findDeep(node.props?.children, pred);
  };
  try {
    const dockTree = await settle(runtime, CaseProgressDock, {
      t: (k) => k,
      sessionId: 'sess-orphan-viewer',
      cwd: '/ws/runs/case-h1',
      session: { blank: true, cwd: '/ws' },
      onResumePendingCase: (rp, hitl) => resumed.push({ rp, hitl }),
      onNewSimulation: () => {},
    });
    const resumeBtn = findDeep(dockTree, (n) => n && typeof n.props?.onClick === 'function' && JSON.stringify(n.kids || n.props?.children || '').includes('viewer.resumePendingInChat'));
    assert.ok(resumeBtn, 'CaseProgressDock on orphaned pending HITL viewer offers viewer.resumePendingInChat');
    resumeBtn.props.onClick();
    assert.equal(resumed.length, 1);
    assert.equal(resumed[0].rp, '/ws/runs/case-h1');

    const notReadyTree = briefNotReady({
      t: (k) => k,
      readonly: true,
      p: {
        run: { id: 'case-h1', path: '/ws/runs/case-h1', phase: 'reviewed' },
        readiness: { state: 'not_ready', completeness: 'incomplete' },
        missing: [{ field: 'brief', why: 'missing' }],
        ask: { hitl: { type: 'review_route', question: 'Ready?' } },
        final: { exists: false },
      },
      onResumePendingCase: (rp, hitl) => resumed.push({ rp, hitl }),
    });
    assert.match(JSON.stringify(notReadyTree), /viewer\.resumePendingInChat/, 'not_ready readonly brief also surfaces viewer.resumePendingInChat for pending HITL');

    const started = [];
    await resumePendingCaseInChat({
      workspaces: { list: { getSnapshot: () => ({ items: [{ workspaceId: 'w1', id: 'w1', path: '/ws' }], archivedSessionIds: [] }) } },
      sessions: { list: { getSnapshot: () => ({ byId: {} }) } },
      get: (n) => (n === 'uiWorkspace' ? { startSession: (id, opts) => started.push({ id, opts }) } : undefined),
    }, '/ws/runs/case-h1', { type: 'review_route', question: 'Ready?' }, (k) => EN[k] || k);
    assert.equal(started.length, 1, 'resumePendingCaseInChat starts a fresh Lead session with a prefilled draft');
    assert.match(String(started[0].opts.prompt), /case-h1/);
  } finally {
    globalThis.fetch = prevFetch;
    runtime.dispose();
    resetStore();
  }
});

test('BUG-593: a dead linked session is not labelled linked in Cases', async () => {
  const { CaseCard } = await import('../../packages/bizsim-pack/src/client/surfaces/cases.mjs');
  const prevFetch = globalThis.fetch;
  const runtime = hooksRuntime();
  setReact(runtime.React);
  resetStore();
  globalThis.fetch = async () => ({
    ok: true,
    status: 200,
    json: async () => ({
      cases: [{
        path: '/ws',
        isWorkspace: true,
        runs: [
          { path: '/ws/runs/case-live', isRun: true, slug: 'case-live', question: 'Live Q', phase: 'reviewed', ready: 'ready', session: 'linked', sessionId: 'sess-live', pending: null, updatedAt: '2026-12-05T02:00:00Z', error: null },
          { path: '/ws/runs/case-dead', isRun: true, slug: 'case-dead', question: 'Dead Q', phase: 'reviewed', ready: 'ready', session: 'linked', sessionId: 'sess-dead', pending: null, updatedAt: '2026-12-05T01:00:00Z', error: null },
        ],
      }],
    }),
  });
  const expand = (node) => {
    if (node === null || node === undefined || typeof node !== 'object') return node;
    if (Array.isArray(node)) return node.map(expand);
    if (typeof node.type === 'function') {
      const merged = node.kids?.length ? { ...(node.props || {}), children: node.kids } : (node.props || {});
      return expand(node.type(merged));
    }
    return { ...node, kids: (node.kids ?? []).map(expand) };
  };
  try {
    const props = {
      t: (k) => k,
      workspaces: { list: { getSnapshot: () => ({ items: [{ workspaceId: 'w1', id: 'w1', path: '/ws', title: 'WS', sessionIds: ['sess-live'] }], archivedSessionIds: ['sess-dead'], phase: 'ready' }), subscribe: () => () => {} } },
      sessions: { list: { getSnapshot: () => ({ ids: ['sess-live'], byId: { 'sess-live': { id: 'sess-live', blank: false, cwd: '/ws' } } }), subscribe: () => () => {} } },
    };
    const tree = expand(await settle(runtime, Cases, props));
    const findCards = (node, out = []) => {
      if (!node || typeof node !== 'object') return out;
      if (Array.isArray(node)) { node.forEach((c) => findCards(c, out)); return out; }
      if (typeof node.className === 'string' || typeof node.props?.className === 'string') {
        const cls = node.className || node.props?.className || '';
        if (cls.includes('bsim-case') && !cls.includes('bsim-cases')) out.push(node);
      }
      if (node.kids) findCards(node.kids, out);
      if (node.props?.children) findCards(node.props.children, out);
      return out;
    };
    const jsonText = JSON.stringify(tree);
    assert.doesNotMatch(jsonText, /cases\.linked/, 'UX v8: healthy live linked card omits redundant cases.linked badge');
    assert.match(jsonText, /cases\.sessionStale/, 'dead linked session renders cases.sessionStale instead of cases.linked');
    assert.doesNotMatch(jsonText, /bsim-case-ws-pill/, 'single-workspace Cases list hides redundant workspace pill');
    assert.doesNotMatch(jsonText, /bsim-case-slug/, 'normal CaseCard hides raw slug from visible body');
  } finally {
    globalThis.fetch = prevFetch;
    runtime.dispose();
    resetStore();
  }
});

test('UX v8 (3/3): CaseCard declutters to 4 commercial cues, keeps slug on title, shows workspace pill only when multi-workspace, and flags stale/unlinked', async () => {
  const { CaseCard } = await import('../../packages/bizsim-pack/src/client/surfaces/case-card.mjs');
  const { ZH } = await import('../../packages/bizsim-pack/src/client/dictionaries-zh.mjs');
  const runtime = hooksRuntime();
  setReact(runtime.React);
  const expand = (node) => {
    if (node === null || node === undefined || typeof node !== 'object') return node;
    if (Array.isArray(node)) return node.map(expand);
    if (typeof node.type === 'function') {
      const merged = node.kids?.length ? { ...(node.props || {}), children: node.kids } : (node.props || {});
      return expand(node.type(merged));
    }
    return { ...node, kids: (node.kids ?? []).map(expand) };
  };
  const tZh = (k) => ZH[k] ?? k;
  const row = {
    path: '/ws/runs/case-coffee-pilot',
    slug: 'case-coffee-pilot',
    question: '是否先开 3 家试点门店？',
    phase: 'reviewed',
    ready: 'ready',
    recommendation: 'conditional_go',
    session: 'linked',
    sessionId: 'sess-1',
    pending: null,
    updatedAt: '2026-12-06T00:00:00.000Z',
  };
  try {
    const singleWsCard = expand(CaseCard({
      t: tZh,
      locale: 'zh',
      workspace: { workspaceId: 'w1', title: 'BizSim' },
      row,
      showWorkspace: false,
      sessionLiveness: 'live',
      open: () => {},
    }));
    const singleJson = JSON.stringify(singleWsCard);
    assert.match(singleJson, /是否先开 3 家试点门店？/);
    assert.match(singleJson, /有条件进入/);
    assert.match(singleJson, /已评审/);
    assert.match(singleJson, /"title":"case-coffee-pilot"/, 'raw slug moves to title tooltip');
    assert.doesNotMatch(singleJson, /bsim-case-ws-pill/, 'single-workspace card omits workspace pill');
    assert.doesNotMatch(singleJson, /bsim-case-slug/, 'normal card omits visible slug chip');
    assert.doesNotMatch(singleJson, /会话已挂接/, 'healthy card omits noisy Session linked tag');
    assert.doesNotMatch(singleJson, /"完整"/, 'normal card omits redundant readiness pill');

    const multiWsCard = expand(CaseCard({
      t: tZh,
      locale: 'zh',
      workspace: { workspaceId: 'w2', title: '华东项目' },
      row: { ...row, session: 'unlinked', sessionId: null },
      showWorkspace: true,
      sessionLiveness: 'unlinked',
      open: () => {},
    }));
    const multiJson = JSON.stringify(multiWsCard);
    assert.match(multiJson, /bsim-case-ws-pill/, 'multi-workspace card keeps workspace pill');
    assert.match(multiJson, /华东项目/);
    assert.match(multiJson, /会话未挂接/, 'unlinked abnormal card still surfaces unlinked badge');

    const { caseReadiness, joinCases } = await import('../../packages/bizsim-pack/src/client/cases.mjs');
    assert.equal(caseReadiness(tZh, true), ZH['readiness.ready']);
    assert.equal(caseReadiness(tZh, false), ZH['readiness.not_ready']);
    assert.equal(caseReadiness(tZh, 'ready_with_gaps'), ZH['readiness.ready_with_gaps']);
    assert.equal(caseReadiness(tZh, ''), '—');
    const joined = joinCases(
      [{ workspaceId: 'w1', path: '/ws-plain', title: 'Plain' }, { workspaceId: 'w2', path: '/ws-run', title: 'Run' }],
      [{ path: '/ws-plain', isWorkspace: false, runs: [] }, { path: '/ws-run', isWorkspace: true, runs: [row] }],
      ['/ws-plain', '/ws-run'],
    );
    assert.equal(joined.notRun, 1);
    assert.equal(joined.cases.length, 1);
    assert.equal(joined.workspaceCount, 1);

    const joinedWithDefault = joinCases(
      [
        { workspaceId: 'wd', path: '/docs/deepseek-harness/default-bsim-workspace', title: 'BizSim' },
        { workspaceId: 'wc', path: '/docs/deepseek-harness/custom-ws', title: 'Custom' },
        { workspaceId: 'w2', path: '/ws-run', title: 'Run' },
      ],
      [
        { path: '/docs/deepseek-harness/default-bsim-workspace', isWorkspace: false, runs: [] },
        { path: '/docs/deepseek-harness/custom-ws', isWorkspace: false, runs: [], isDefaultWorkspace: true },
        { path: '/ws-run', isWorkspace: true, runs: [row] },
      ],
      ['/docs/deepseek-harness/default-bsim-workspace', '/docs/deepseek-harness/custom-ws', '/ws-run'],
    );
    assert.equal(joinedWithDefault.notRun, 0, 'empty default BizSim workspaces must not inflate notRun');
    assert.equal(joinedWithDefault.workspaceCount, 1);

    const { readCases } = await import('../../packages/bizsim-pack/src/cockpit/cases.mjs');
    const fs = await import('node:fs');
    const os = await import('node:os');
    const path = await import('node:path');
    const tmpDef = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-defws-'));
    try {
      const [defRow] = readCases([tmpDef], { defaultWorkspacePath: tmpDef });
      assert.equal(defRow.isDefaultWorkspace, true, 'readCases marks empty configured default workspace');
    } finally {
      fs.rmSync(tmpDef, { recursive: true, force: true });
    }
  } finally {
    runtime.dispose();
  }
});

// BUG-621 regression
test('Cases always opens unlinked cases in view mode so prior blank viewers retire and composer locks immediately', async () => {
  const runtime = hooksRuntime();
  setReact(runtime.React);
  resetStore();
  const prevFetch = globalThis.fetch;
  const openCalls = [];
  const workspaces = {
    list: {
      getSnapshot: () => ({ items: [{ workspaceId: 'w1', id: 'w1', path: '/ws', title: 'Project' }], phase: 'ready', state: 'idle', error: null }),
      subscribe: () => () => {},
    },
  };
  globalThis.fetch = async (url) => {
    if (String(url) === 'bizsim/cases') {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          cases: [{
            path: '/ws',
            isWorkspace: true,
            runs: [
              {
                path: '/ws/runs/case-unlinked-1', isRun: true, slug: 'case-unlinked-1',
                question: 'Historical unlinked question', phase: 'reviewed', updatedAt: '2026-12-06T00:00:00Z',
                ready: 'ready', session: 'unlinked', sessionId: null, pending: null, error: null,
              },
            ],
          }],
        }),
      };
    }
    return { ok: true, status: 200, json: async () => ({}) };
  };
  const findAll = (node, pred, out = []) => {
    if (!node || typeof node !== 'object') return out;
    if (Array.isArray(node)) { node.forEach((n) => findAll(n, pred, out)); return out; }
    if (pred(node)) out.push(node);
    const ch = node.props && node.props.children;
    for (const c of [...(node.kids ?? []), ...(Array.isArray(ch) ? ch : ch ? [ch] : [])]) findAll(c, pred, out);
    return out;
  };
  try {
    const props = {
      sessionId: 's1',
      t: (k) => EN[k] ?? k,
      locale: () => 'en',
      workspaces,
      openCase: async (wsId, runPath, opts) => { openCalls.push({ wsId, runPath, opts }); },
    };
    const tree = await settle(runtime, Cases, props);
    const card = findAll(tree, (n) => n.props && typeof n.props.open === 'function')[0];
    assert.ok(card, 'Cases renders unlinked CaseCard');
    card.props.open();
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(openCalls.length, 1);
    assert.equal(openCalls[0].opts.view, true, 'opening an unlinked case from Cases must pass view: true');
  } finally {
    runtime.dispose();
    resetStore();
    globalThis.fetch = prevFetch;
  }
});

// BUG-624 regression
test('Cases clears split grid when cases empty out, honors host modal guard in section onKeyDown, and ignores stale openSelected rejections', async () => {
  const runtime = hooksRuntime();
  setReact(runtime.React);
  resetStore();
  const prevFetch = globalThis.fetch;
  const prevDoc = globalThis.document;
  let hostDialogOpen = false;
  globalThis.document = {
    addEventListener: () => {},
    removeEventListener: () => {},
    querySelector: (sel) => (hostDialogOpen && String(sel).includes('[role="dialog"]') ? {} : null),
  };
  let rowsMode = 'one';
  const wsListeners = [];
  let wsItems = [{ workspaceId: 'w1', id: 'w1', path: '/ws', title: 'Project' }];
  const workspaces = {
    list: {
      getSnapshot: () => ({ items: wsItems, phase: 'ready', state: 'idle', error: null }),
      subscribe: (fn) => { wsListeners.push(fn); return () => {}; },
    },
  };
  globalThis.fetch = async (url) => {
    if (String(url) === 'bizsim/cases') {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          cases: rowsMode === 'one'
            ? [{
              path: '/ws',
              isWorkspace: true,
              runs: [{
                path: '/ws/runs/case-a', isRun: true, slug: 'case-a',
                question: 'Case A?', phase: 'reviewed', updatedAt: '2026-12-06T00:00:00Z',
                ready: 'ready', session: 'unlinked', sessionId: null, pending: null, error: null,
              }],
            }]
            : [{ path: '/ws', isWorkspace: true, runs: [] }],
        }),
      };
    }
    return { ok: true, status: 200, json: async () => ({}) };
  };
  const findAll = (node, pred, out = []) => {
    if (!node || typeof node !== 'object') return out;
    if (Array.isArray(node)) { node.forEach((n) => findAll(n, pred, out)); return out; }
    if (pred(node)) out.push(node);
    const ch = node.props && node.props.children;
    for (const c of [...(node.kids ?? []), ...(Array.isArray(ch) ? ch : ch ? [ch] : [])]) findAll(c, pred, out);
    return out;
  };
  let rejectFirstOpen;
  let openSeq = 0;
  const openCase = () => {
    openSeq += 1;
    if (openSeq === 1) {
      return new Promise((_res, rej) => { rejectFirstOpen = rej; });
    }
    return Promise.resolve();
  };
  try {
    const props = { sessionId: 's1', t: (k) => EN[k] ?? k, locale: () => 'en', workspaces, openCase };
    const first = await settle(runtime, Cases, props);
    const card = findAll(first, (n) => n.props && typeof n.props.onSelect === 'function')[0];
    card.props.onSelect('/ws/runs/case-a');
    let selectedTree = await settle(runtime, Cases, props);
    assert.match(String(selectedTree.props?.className || ''), /bsim-cases-page--detail/);

    // 1. React section onKeyDown must respect host modal overlay on Escape.
    hostDialogOpen = true;
    selectedTree.props.onKeyDown({ key: 'Escape', defaultPrevented: false });
    selectedTree = await settle(runtime, Cases, props);
    assert.match(
      String(selectedTree.props?.className || ''),
      /bsim-cases-page--detail/,
      'Cases section onKeyDown must not close CaseDetailPane while a host dialog is open',
    );

    // 2. Stale openSelected rejection must not clobber a newer successful open.
    const cardAgain = findAll(selectedTree, (n) => n.props && typeof n.props.open === 'function')[0];
    cardAgain.props.open(); // seq 1 (pending)
    cardAgain.props.open(); // seq 2 (resolves)
    await new Promise((resolve) => setImmediate(resolve));
    rejectFirstOpen(new Error('stale open failure'));
    await new Promise((resolve) => setImmediate(resolve));
    const afterRace = await settle(runtime, Cases, props);
    assert.doesNotMatch(JSON.stringify(afterRace), /stale open failure/, 'stale openSelected rejection must not surface after a newer open');

    // 3. When cases empty out while selectedPath is set, empty state must NOT keep bsim-cases-page--detail.
    hostDialogOpen = false;
    rowsMode = 'empty';
    wsItems = [{ workspaceId: 'w2', id: 'w2', path: '/ws-empty', title: 'Empty' }];
    wsListeners.forEach((fn) => fn());
    const emptyTree = await settle(runtime, Cases, props);
    assert.doesNotMatch(
      String(emptyTree.props?.className || ''),
      /bsim-cases-page--detail/,
      'Cases empty state must not keep broken split grid class when selectedPath lingered',
    );
  } finally {
    runtime.dispose();
    resetStore();
    globalThis.fetch = prevFetch;
    if (prevDoc === undefined) delete globalThis.document;
    else globalThis.document = prevDoc;
  }
});



