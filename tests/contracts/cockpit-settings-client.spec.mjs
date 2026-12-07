import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { hooksRuntime, loadBundle, settle, settleAll, stubFetch } from '../helpers/client-hooks.mjs';
import { textOf } from '../helpers/client-bundle.mjs';
import { registerCockpitRoutes } from '../../packages/bizsim-pack/src/cockpit/routes.mjs';
import { saveSettings, subscribeSettings, syncSettingsLocale, resetSettings } from '../../packages/bizsim-pack/src/client/settings.mjs';
import { entry as storeEntry, resetStore } from '../../packages/bizsim-pack/src/client/store.mjs';
import { SettingsEntry, SettingsTab, heroPaceLabel, settingsEntryLabel } from '../../packages/bizsim-pack/src/client/surfaces/settings.mjs';
import { settingsLocalePatch } from '../../packages/bizsim-pack/src/client/settings-sync.mjs';
import { setDshPrimitives } from '../../packages/bizsim-pack/src/client/dsh-primitives.mjs';
import { SURFACE_CSS } from '../../packages/bizsim-pack/src/client/shell.mjs';
import { mountEnhancements } from '../../packages/bizsim-pack/src/client/enhancements.mjs';
import { ZH } from '../../packages/bizsim-pack/src/client/dictionaries-zh.mjs';
import { EN } from '../../packages/bizsim-pack/src/client/dictionaries-en.mjs';
import { createClient } from '../../packages/bizsim-pack/src/client/index.mjs';

/** Flush the promise microtasks a fetch/response chain schedules. */
async function flushSettings() {
  for (let i = 0; i < 6; i += 1) await new Promise((resolve) => setImmediate(resolve));
}

const WORKSPACE = '/tmp/bsim-settings-project';
const SESSION = 'session-1';

function settings(overrides = {}) {
  return {
    v: 1,
    pace: 'auto',
    pace_text: '',
    evidence: 'auto',
    evidence_text: '',
    output: 'auto',
    output_text: '',
    locale: 'zh',
    updatedAt: null,
    ...overrides,
  };
}

/** Boot the real bundle with a fake host context and return its registrations. */
function boot({ locale = 'zh', uiWorkspace = undefined, omitSwitchHandler = false } = {}) {
  const runtime = hooksRuntime();
  const exported = loadBundle(runtime.React);
  const registrations = [];
  let dictionaries = null;
  let currentLocale = locale;
  const localeListeners = [];
  const effectDisposers = [];
  const ctx = {
    effect: (fn) => {
      const cleanup = fn();
      if (typeof cleanup === 'function') effectDisposers.push(cleanup);
    },
    locale: {
      bind: () => (key) => (dictionaries && dictionaries[currentLocale] ? dictionaries[currentLocale][key] : key),
      register: (_namespace, registered) => {
        dictionaries = registered;
        return () => {};
      },
      // The vendor's LocaleSnapshot shape (not the old `{ id }` fake).
      getLocale: () => ({ active: currentLocale, locales: [], revision: 1 }),
      subscribe: (listener) => {
        localeListeners.push(listener);
        return () => {
          const index = localeListeners.indexOf(listener);
          if (index >= 0) localeListeners.splice(index, 1);
        };
      },
    },
    sessions: {
      list: { getSnapshot: () => ({ byId: {} }) },
      create: () => Promise.resolve(SESSION),
    },
    workspaces: {
      list: { getSnapshot: () => ({ items: [], phase: 'ready', state: 'idle', error: null }), subscribe: () => () => {} },
    },
    get: (name) => (name === 'uiWorkspace' ? uiWorkspace : undefined),
    sidebarRightTabs: { register: () => () => {} },
    sidebarRight: { openTab: () => {} },
    slots: {
      inject: (_name, callback) => callback(),
      register: (options, component) => {
        registrations.push({ ...options, component });
        return () => {};
      },
    },
  };
  exported.apply(ctx);
  const entry = registrations.find((registration) => registration.name === 'conversation.input.left');
  const rawTab = registrations.find((registration) => registration.name === 'sidebar.right.pane.tab' && registration.key === 'dsh-bizsim-pack');
  const MountedSettingsHub = rawTab
    ? function MountedSettingsHub(p) {
      const el = rawTab.component(p);
      const hubTree = el.type(el.props);
      const findEmbedded = (node) => {
        if (!node || typeof node !== 'object') return null;
        if (Array.isArray(node)) {
          for (const item of node) { const hit = findEmbedded(item); if (hit) return hit; }
          return null;
        }
        if (typeof node.type === 'function' && node.props && node.props.embedded) return node;
        return findEmbedded(node.kids) || findEmbedded(node.props && node.props.children);
      };
      const target = findEmbedded(hubTree);
      if (!target) return hubTree;
      const targetProps = omitSwitchHandler ? { ...target.props, onUseDefaultWorkspace: undefined } : target.props;
      return target.type(targetProps);
    }
    : null;
  const tab = MountedSettingsHub
    ? {
      ...rawTab,
      component: (props) => runtime.React.createElement(MountedSettingsHub, { ...props, navigation: { params: { section: 'settings' } } }),
    }
    : rawTab;
  return {
    runtime, exported, entry, tab, registrations, dictionaries: () => dictionaries,
    disposeEffects: () => {
      while (effectDisposers.length > 0) effectDisposers.pop()();
    },
    setLocale: (value) => {
      currentLocale = value;
      for (const listener of [...localeListeners]) listener();
    },
  };
}

function sessionProps() {
  return {
    sessionId: SESSION,
    useSessions: (selector) => selector({ byId: { [SESSION]: { cwd: WORKSPACE } } }),
    locale: () => 'zh',
    localeSubscribe: () => () => {},
  };
}

function propsWithCwd(cwd) {
  return {
    sessionId: SESSION,
    useSessions: (selector) => selector({ byId: { [SESSION]: { cwd } } }),
    locale: () => 'zh',
    localeSubscribe: () => () => {},
  };
}

function expand(node) {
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
}

function nodes(tree) {
  const out = [];
  const walk = (node) => {
    if (node === null || node === undefined || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (const child of node) walk(child);
      return;
    }
    out.push(node);
    for (const kid of node.kids ?? []) walk(kid);
  };
  walk(tree);
  return out;
}

function radios(tree, field) {
  return nodes(tree).filter((node) => node.type === 'button' && node.props.role === 'radio' && node.props['data-field'] === field);
}

function customInput(tree) {
  return nodes(tree).filter((node) => node.type === 'input' && node.props.type === 'text' && node.props['aria-invalid'] === true)[0] ?? null;
}

test('the composer entry records the active interface locale through the browser route', async () => {
  const b = boot({ locale: 'en' });
  const calls = [];
  const previousFetch = globalThis.fetch;
  globalThis.fetch = stubFetch({ settings: settings({ locale: null }), calls });
  try {
    const element = b.entry.component({
      ...sessionProps(),
      locale: () => 'en',
      label: 'Settings',
      title: 'Run settings',
      open: () => {},
    });
    await settle(b.runtime, element.type, element.props);
  } finally {
    globalThis.fetch = previousFetch;
    b.runtime.dispose();
  }
  const posts = calls.filter((call) => call.method === 'POST');
  assert.equal(posts.length, 1, 'the locale is written once, not once per render');
  assert.equal(posts[0].body.workspace, WORKSPACE);
  assert.equal(posts[0].body.settings.locale, 'en');
  assert.equal(posts[0].body.settings.pace, 'auto', 'the locale write keeps the three settings groups');
});

test('a matching locale writes nothing', async () => {
  const b = boot({ locale: 'zh' });
  const calls = [];
  const previousFetch = globalThis.fetch;
  globalThis.fetch = stubFetch({ settings: settings(), calls });
  try {
    const element = b.entry.component(sessionProps());
    await settle(b.runtime, element.type, element.props);
  } finally {
    globalThis.fetch = previousFetch;
    b.runtime.dispose();
  }
  assert.deepEqual(calls.filter((call) => call.method === 'POST'), []);
  assert.equal(calls.filter((call) => call.method === 'GET').length, 1, 'the entry still reads the settings');
});

test('selecting custom with no text shows an inline error and writes nothing', async () => {
  const b = boot();
  const calls = [];
  const previousFetch = globalThis.fetch;
  globalThis.fetch = stubFetch({ settings: settings({ pace: 'fast' }), calls });
  try {
    const element = b.tab.component(sessionProps());
    let tree = await settle(b.runtime, element.type, element.props);
    assert.equal(radios(expand(tree), 'pace').length, 5, 'the pace group keeps its five options');

    radios(expand(tree), 'pace')[4].props.onClick();
    tree = await settle(b.runtime, element.type, element.props);
    const shown = expand(tree);
    assert.equal(calls.filter((call) => call.method === 'POST').length, 0, 'selecting custom saves nothing');
    assert.match(textOf(shown), /自定义需要写出要求/, 'the page explains why it is not saved');
    assert.ok(customInput(shown), 'the text field is marked invalid');
    assert.equal(customInput(shown).props.value, '', 'the requirement is still empty');

    customInput(shown).props.onChange({ target: { value: 'two days' } });
    tree = await settle(b.runtime, element.type, element.props);
    assert.equal(calls.filter((call) => call.method === 'POST').length, 0, 'typing alone does not save');

    const typed = customInput(expand(tree));
    assert.equal(typed, null, 'the inline error clears once there is text');
    nodes(expand(tree))
      .filter((node) => node.type === 'input' && node.props.type === 'text')[0]
      .props.onBlur();
    await settle(b.runtime, element.type, element.props);
    const posts = calls.filter((call) => call.method === 'POST');
    assert.equal(posts.length, 1, 'the blur with text saves once');
    assert.equal(posts[0].body.settings.pace, 'custom');
    assert.equal(posts[0].body.settings.pace_text, 'two days');
  } finally {
    globalThis.fetch = previousFetch;
    b.runtime.dispose();
  }
});

test('an empty custom does not ride a save of another group', async () => {
  const b = boot();
  const calls = [];
  const previousFetch = globalThis.fetch;
  globalThis.fetch = stubFetch({ settings: settings({ pace: 'fast' }), calls });
  try {
    const element = b.tab.component(sessionProps());
    let tree = await settle(b.runtime, element.type, element.props);
    radios(expand(tree), 'pace')[4].props.onClick();
    tree = await settle(b.runtime, element.type, element.props);
    assert.equal(calls.filter((call) => call.method === 'POST').length, 0);

    // Change evidence while the pace draft is still an empty custom.
    radios(expand(tree), 'evidence')[1].props.onClick();
    await settle(b.runtime, element.type, element.props);
    const posts = calls.filter((call) => call.method === 'POST');
    assert.equal(posts.length, 1, 'the other group saves');
    assert.equal(posts[0].body.settings.evidence, 'bp_only');
    assert.equal(posts[0].body.settings.pace, 'fast', 'the empty custom is replaced by the persisted value');
    assert.equal(posts[0].body.settings.pace_text, '');
  } finally {
    globalThis.fetch = previousFetch;
    b.runtime.dispose();
  }
});

test('named_human is a selectable evidence value', async () => {
  const b = boot();
  const calls = [];
  const previousFetch = globalThis.fetch;
  globalThis.fetch = stubFetch({ settings: settings(), calls });
  try {
    const element = b.tab.component(sessionProps());
    const tree = await settle(b.runtime, element.type, element.props);
    const evidence = radios(expand(tree), 'evidence');
    assert.equal(evidence.length, 6, 'evidence lists six options');
    assert.match(textOf(expand(tree)), /指定人访谈/, 'named_human is translated');
    evidence[4].props.onClick();
    await settle(b.runtime, element.type, element.props);
    const posts = calls.filter((call) => call.method === 'POST');
    assert.equal(posts.length, 1);
    assert.equal(posts[0].body.settings.evidence, 'named_human');
  } finally {
    globalThis.fetch = previousFetch;
    b.runtime.dispose();
  }
});

test('a settings save updates the composer entry without a remount', async () => {
  const b = boot();
  const calls = [];
  const previousFetch = globalThis.fetch;
  globalThis.fetch = stubFetch({ settings: settings({ pace: 'auto' }), calls });
  try {
    const tabElement = b.tab.component(sessionProps());
    const entryElement = b.entry.component(sessionProps());
    const entries = [
      { Component: tabElement.type, props: tabElement.props },
      { Component: entryElement.type, props: entryElement.props },
    ];
    let [tabTree, entryTree] = await settleAll(b.runtime, entries);
    assert.match(textOf(expand(entryTree)), /设置 · 自动/, 'the entry names the default pace');

    radios(expand(tabTree), 'pace')[1].props.onClick();
    [tabTree, entryTree] = await settleAll(b.runtime, entries);
    assert.match(textOf(expand(entryTree)), /设置 · 快/, 'the entry follows a saved pace without a remount');
    const posts = calls.filter((call) => call.method === 'POST');
    assert.equal(posts.length, 1);
    assert.equal(posts[0].body.settings.pace, 'fast');
    assert.equal(posts[0].body.settings.locale, 'zh', 'the pace save keeps the recorded locale');
    assert.doesNotMatch(textOf(expand(tabTree)), /undefined/);
  } finally {
    globalThis.fetch = previousFetch;
    b.runtime.dispose();
  }
});

test('a locale write that fails after unmount does not retry', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const b = boot({ locale: 'en' });
  const posts = [];
  let rejectWrite;
  const pending = new Promise((_, reject) => { rejectWrite = reject; });
  globalThis.fetch = async (url, options = {}) => {
    const method = options.method ?? 'GET';
    if (method === 'GET') return { ok: true, status: 200, json: async () => ({ settings: settings({ locale: null }) }) };
    posts.push(JSON.parse(options.body).settings);
    return pending;
  };
  try {
    const element = b.entry.component({
      ...sessionProps(), label: 'Settings', title: 'Run settings', open: () => {},
    });
    await settle(b.runtime, element.type, element.props);
    assert.equal(posts.length, 1, 'the first locale write is attempted');
    // Unmount while the write is still in flight, then let it fail: a retry
    // scheduled for the dead subscriber is the defect this guard prevents.
    b.runtime.dispose();
    rejectWrite(new Error('write failed after unmount'));
    await flushSettings();
    t.mock.timers.tick(650);
    await flushSettings();
    assert.equal(posts.length, 1, 'an unmounted consumer must not retry the failed write');
  } finally {
    b.runtime.dispose();
  }
});

test('a failed settings read retries and recovers while mounted', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const b = boot({ locale: 'en' });
  let gets = 0;
  globalThis.fetch = async (url, options = {}) => {
    const method = options.method ?? 'GET';
    if (method === 'GET') {
      gets += 1;
      return gets === 1
        ? { ok: false, status: 500, json: async () => ({ error: 'temporary' }) }
        : { ok: true, status: 200, json: async () => ({ settings: settings({ locale: 'en' }) }) };
    }
    return { ok: true, status: 200, json: async () => ({ settings: settings({ locale: 'en' }) }) };
  };
  try {
    const element = b.entry.component({
      ...sessionProps(), locale: () => 'en', label: 'Settings', title: 'Run settings', open: () => {},
    });
    await settle(b.runtime, element.type, element.props);
    assert.equal(gets, 1, 'the first read fails');
    t.mock.timers.tick(320);
    const tree = await settle(b.runtime, element.type, element.props);
    assert.equal(gets, 2, 'the bounded retry reads again');
    assert.match(textOf(expand(tree)), /Settings · Auto/, 'the recovered settings drive the entry');
  } finally {
    b.runtime.dispose();
  }
});

test('a failed locale write retries and records the interface locale', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const b = boot({ locale: 'en' });
  const posts = [];
  let failures = 1;
  globalThis.fetch = async (url, options = {}) => {
    const method = options.method ?? 'GET';
    const body = options.body ? JSON.parse(options.body) : null;
    if (method === 'GET') return { ok: true, status: 200, json: async () => ({ settings: settings({ locale: null }) }) };
    posts.push(body.settings);
    if (failures > 0) {
      failures -= 1;
      return { ok: false, status: 500, json: async () => ({ error: 'locale write failed' }) };
    }
    return { ok: true, status: 200, json: async () => ({ settings: body.settings }) };
  };
  try {
    const element = b.entry.component({
      ...sessionProps(), locale: () => 'en', label: 'Settings', title: 'Run settings', open: () => {},
    });
    await settle(b.runtime, element.type, element.props);
    assert.ok(posts.length >= 1, 'the first locale write is attempted');
    assert.equal(posts[0].locale, 'en');
    t.mock.timers.tick(620);
    await settle(b.runtime, element.type, element.props);
    assert.ok(posts.length >= 2, 'the failed locale write is retried');
    assert.equal(posts[posts.length - 1].locale, 'en', 'the retry still records the interface locale');
  } finally {
    b.runtime.dispose();
  }
});

test('a stale locale retry does not overwrite a newer locale', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const b = boot({ locale: 'en' });
  const posts = [];
  let fail = true;
  globalThis.fetch = async (url, options = {}) => {
    const method = options.method ?? 'GET';
    const body = options.body ? JSON.parse(options.body) : null;
    if (method === 'GET') return { ok: true, status: 200, json: async () => ({ settings: settings({ locale: null }) }) };
    posts.push(body.settings);
    if (fail) return { ok: false, status: 500, json: async () => ({ error: 'temporary' }) };
    return { ok: true, status: 200, json: async () => ({ settings: body.settings }) };
  };
  try {
    const element = b.entry.component({
      ...sessionProps(), label: 'Settings', title: 'Run settings', open: () => {},
    });
    await settle(b.runtime, element.type, element.props);
    b.setLocale('zh');
    await settle(b.runtime, element.type, element.props);
    fail = false;
    t.mock.timers.tick(650);
    await settle(b.runtime, element.type, element.props);
    const last = posts[posts.length - 1];
    assert.equal(last.locale, 'zh', 'the stale en retry must not win after the locale switch');
  } finally {
    b.runtime.dispose();
  }
});

test('a successful settings save clears the saving status', async () => {
  const b = boot();
  const calls = [];
  const previousFetch = globalThis.fetch;
  globalThis.fetch = stubFetch({ settings: settings({ locale: 'zh' }), calls });
  try {
    const tabElement = b.tab.component(sessionProps());
    const entryElement = b.entry.component({ ...sessionProps(), label: '设置', title: 'Run settings', open: () => {} });
    let [tabTree] = await settleAll(b.runtime, [
      { Component: tabElement.type, props: tabElement.props },
      { Component: entryElement.type, props: entryElement.props },
    ]);
    const clicked = radios(expand(tabTree), 'pace')[1];
    assert.ok(clicked, 'the fast pace must render');
    clicked.props.onClick();
    let [nextTabTree] = await settleAll(b.runtime, [
      { Component: tabElement.type, props: tabElement.props },
      { Component: entryElement.type, props: entryElement.props },
    ]);
    const text = textOf(expand(nextTabTree));
    assert.doesNotMatch(text, /保存中/, 'a completed save must not stay in the saving state');
    assert.match(text, /已保存/, 'a completed save shows the saved status');
  } finally {
    globalThis.fetch = previousFetch;
    b.runtime.dispose();
  }
});

test('a delayed locale write cannot overwrite a later user save', async () => {
  const b = boot({ locale: 'en' });
  const server = { settings: settings({ locale: null }) };
  const posts = [];
  let releaseLocale;
  const localeGate = new Promise((resolve) => { releaseLocale = resolve; });
  globalThis.fetch = async (url, options = {}) => {
    const method = options.method ?? 'GET';
    const body = options.body ? JSON.parse(options.body) : null;
    if (method === 'GET') return { ok: true, status: 200, json: async () => ({ settings: server.settings }) };
    posts.push(body.settings);
    if (posts.length === 1) {
      await localeGate;
      server.settings = body.settings;
      return { ok: true, status: 200, json: async () => ({ settings: body.settings }) };
    }
    server.settings = body.settings;
    return { ok: true, status: 200, json: async () => ({ settings: body.settings }) };
  };
  try {
    const entryElement = b.entry.component({
      ...sessionProps(), locale: () => 'en', label: 'Settings', title: 'Run settings', open: () => {},
    });
    await settle(b.runtime, entryElement.type, entryElement.props);
    assert.equal(posts.length, 1, 'the locale write is in flight');
    const tabElement = b.tab.component(sessionProps());
    let [, tabTree] = await settleAll(b.runtime, [
      { Component: entryElement.type, props: entryElement.props },
      { Component: tabElement.type, props: tabElement.props },
    ]);
    radios(expand(tabTree), 'pace')[1].props.onClick();
    await settleAll(b.runtime, [
      { Component: entryElement.type, props: entryElement.props },
      { Component: tabElement.type, props: tabElement.props },
    ]);
    assert.equal(posts.length, 1, 'the user save is queued behind the locale write');
    releaseLocale();
    const [finalEntryTree] = await settleAll(b.runtime, [
      { Component: entryElement.type, props: entryElement.props },
      { Component: tabElement.type, props: tabElement.props },
    ]);
    assert.equal(posts.length, 2, 'the queued user save runs after the locale write');
    assert.equal(server.settings.pace, 'fast', 'the later user save wins on the host');
    assert.equal(posts[1].pace, 'fast', 'the queued save carried the user pace');
    assert.match(textOf(expand(finalEntryTree)), /Settings · Fast/, 'the entry follows the saved pace');
  } finally {
    b.runtime.dispose();
  }
});

test('the settings page follows a session workspace switch', async () => {
  const b = boot();
  const gets = [];
  globalThis.fetch = async (url, options = {}) => {
    const method = options.method ?? 'GET';
    if (method === 'GET' && String(url).includes('bizsim/run-settings')) {
      gets.push(String(url));
      const pace = decodeURIComponent(String(url)).includes('/tmp/bsim-explore-ws-b') ? 'slow' : 'fast';
      return { ok: true, status: 200, json: async () => ({ settings: settings({ pace, locale: 'zh' }) }) };
    }
    return { ok: true, status: 200, json: async () => ({ settings: settings({ locale: 'zh' }) }) };
  };
  try {
    const first = b.tab.component(propsWithCwd('/tmp/bsim-explore-ws-a'));
    await settle(b.runtime, first.type, first.props);
    const second = b.tab.component(propsWithCwd('/tmp/bsim-explore-ws-b'));
    const tree = await settle(b.runtime, second.type, second.props);
    assert.ok(gets.some((url) => url.includes('bsim-explore-ws-b')), 'the new session workspace is read');
    assert.match(textOf(expand(tree)), /慢/, 'the page shows the new workspace settings');
  } finally {
    b.runtime.dispose();
  }
});

test('clearing the session cwd clears the settings workspace', async () => {
  const b = boot();
  const calls = [];
  globalThis.fetch = async (url, options = {}) => {
    const method = options.method ?? 'GET';
    calls.push({ method, url: String(url).startsWith('/') ? String(url) : '/' + String(url) });
    if (method === 'GET' && String(url).includes('bizsim/workspace')) {
      return { ok: true, status: 200, json: async () => ({ workspace: null, exists: false }) };
    }
    if (method === 'GET') {
      return { ok: true, status: 200, json: async () => ({ settings: settings({ pace: 'fast', locale: 'zh' }) }) };
    }
    return { ok: true, status: 200, json: async () => ({ settings: settings({ pace: 'fast', locale: 'zh' }) }) };
  };
  try {
    const first = b.tab.component(propsWithCwd(WORKSPACE));
    await settle(b.runtime, first.type, first.props);
    const settingsReadsBefore = calls.filter((call) => call.url.includes('bizsim/run-settings')).length;
    assert.equal(settingsReadsBefore, 1);
    const second = b.tab.component(propsWithCwd(undefined));
    const tree = await settle(b.runtime, second.type, second.props);
    const workspaceReads = calls.filter((call) => call.url.includes('bizsim/workspace')).length;
    const settingsReadsAfter = calls.filter((call) => call.url.includes('bizsim/run-settings')).length;
    assert.equal(workspaceReads, 1, 'the empty cwd falls back to the startup workspace lookup');
    assert.equal(settingsReadsAfter, settingsReadsBefore, 'the old workspace is not read again');
    assert.match(textOf(expand(tree)), /没有工作区/, 'the page shows the no-workspace state');
  } finally {
    b.runtime.dispose();
  }
});

test('a failed locale write is visible until a retry records it', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const b = boot({ locale: 'en' });
  const posts = [];
  let fail = true;
  globalThis.fetch = async (url, options = {}) => {
    const method = options.method ?? 'GET';
    const body = options.body ? JSON.parse(options.body) : null;
    if (method === 'GET') return { ok: true, status: 200, json: async () => ({ settings: settings({ locale: null }) }) };
    posts.push(body.settings);
    if (fail) return { ok: false, status: 500, json: async () => ({ error: 'locale write failed' }) };
    return { ok: true, status: 200, json: async () => ({ settings: body.settings }) };
  };
  try {
    const entryElement = b.entry.component({
      ...sessionProps(), locale: () => 'en', label: 'Settings', title: 'Run settings', open: () => {},
    });
    const tabElement = b.tab.component(sessionProps());
    const entries = [
      { Component: entryElement.type, props: entryElement.props },
      { Component: tabElement.type, props: tabElement.props },
    ];
    let [entryTree, tabTree] = await settleAll(b.runtime, entries);
    assert.ok(posts.length >= 1, 'the first locale write is attempted');
    assert.match(
      textOf(expand(entryTree)),
      /Settings · Language not recorded/,
      'the entry must say the language was not recorded instead of pretending it followed the interface',
    );
    assert.match(
      textOf(expand(tabTree)),
      /Interface language was not saved/,
      'the settings page carries a readable, specific failure',
    );

    fail = false;
    t.mock.timers.tick(620);
    await flushSettings();
    [entryTree, tabTree] = await settleAll(b.runtime, entries);
    assert.ok(posts.length >= 2, 'the retry records the locale');
    assert.equal(posts[posts.length - 1].locale, 'en');
    assert.match(textOf(expand(entryTree)), /Settings · Auto/, 'the entry returns to the pace after the locale is recorded');
    assert.doesNotMatch(textOf(expand(tabTree)), /The interface language was not written/);
  } finally {
    b.runtime.dispose();
  }
});

test('the real DSH locale snapshot shape records en', async () => {
  const b = boot({ locale: 'en' });
  const calls = [];
  const twoDaysAgo = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async (url, options = {}) => {
    const method = options.method ?? 'GET';
    const body = options.body ? JSON.parse(options.body) : null;
    calls.push({ url: String(url), method, body });
    const ok = (payload) => ({ ok: true, status: 200, json: async () => payload });
    if (method === 'GET' && String(url).startsWith('bizsim/run-settings?workspace=')) {
      return ok({ settings: settings({ locale: 'zh' }) });
    }
    if (method === 'POST' && String(url) === 'bizsim/run-settings') {
      return ok({ settings: body.settings });
    }
    if (String(url).startsWith('bizsim/projection?')) {
      return ok({
        run: { id: 'case-a', path: `${WORKSPACE}/runs/case-a`, type: 'decision_review', iteration: 1, schema: 11, as_of: twoDaysAgo },
        brief: {
          call: { recommendation: 'go', confidence: 'high', confidence_reason: 'x', owner: 'CEO', clock: 'Q1', trigger: null },
          crux: [], change: [], against: { dissent: [], red_team: [] }, gaps: [],
          ask: { question: 'Q?', options: [], recommended: null, recorded: null },
          instrument: { not_done: '', validation: { conditions: [] } },
        },
        process: { level: 'decision', steps: [], refusals: [], gates: [], conditions: [] },
        ask: { question: 'Q?', options: [], recommended: null, hitl: null, recorded: null },
        provenance: { sources: [] }, audit: { dids: 0, decisions: 0 },
        reliability: { evidence: { state: 'unknown' }, panel: { state: 'missing' }, validation: { state: 'missing' } },
        readiness: { state: 'ready', missing: [] }, missing: [], errors: [], legacy: false,
        final: { path: 'deliverables/FINAL.md', exists: true }, session: 'linked',
      });
    }
    throw new Error(`unexpected fetch: ${method} ${url}`);
  };
  try {
    const tab = b.tab.component(sessionProps());
    await settle(b.runtime, tab.type, tab.props);
    const posted = calls.find((call) => call.method === 'POST' && call.url === 'bizsim/run-settings');
    assert.ok(posted, 'the interface locale was never recorded');
    assert.equal(posted.body.settings.locale, 'en');

    const brief = b.registrations.find((registration) => registration.key === 'dsh-bizsim-pack');
    const surface = brief.component({ sessionId: SESSION, t: (key) => key, useSessions: sessionProps().useSessions, locale: () => 'en' });
    const tree = await settle(b.runtime, surface.type, surface.props);
    const text = textOf(expand(tree), { separator: ' ', props: true });
    assert.match(text, /2 days ago/, 'an en interface still formatted the run time in zh');
  } finally {
    globalThis.fetch = previousFetch;
    b.runtime.dispose();
  }
});

test('a failed save still hands the pending locale off', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const requests = [];
  const previousFetch = globalThis.fetch;
  globalThis.fetch = (url, options = {}) => new Promise((resolve, reject) => {
    requests.push({ url: String(url).startsWith('/') ? String(url) : '/' + String(url), method: options.method ?? 'GET', body: options.body ? JSON.parse(options.body) : null, resolve, reject });
  });
  const seen = [];
  const off = subscribeSettings(WORKSPACE, (snapshot) => seen.push(snapshot));
  try {
    requests[0].resolve({ ok: true, status: 200, json: async () => ({ settings: settings({ locale: null }) }) });
    await flushSettings();
    const save = saveSettings(WORKSPACE, settings({ pace: 'fast', locale: null }));
    syncSettingsLocale(WORKSPACE, 'en');
    await flushSettings();
    requests[1].resolve({ ok: false, status: 500, json: async () => ({ error: 'boom' }) });
    await save;
    t.mock.timers.tick(650);
    await flushSettings();
    const localePosts = requests.filter((request) => request.method === 'POST'
      && request.body && request.body.settings && request.body.settings.locale === 'en');
    assert.ok(localePosts.length >= 1, 'the interface locale still reaches the file after a failed save');
    for (const request of requests) {
      if (request.method === 'POST' && !request.settled) {
        request.resolve({ ok: true, status: 200, json: async () => ({ settings: settings({ locale: 'en' }) }) });
      }
    }
    await flushSettings();
  } finally {
    off();
    globalThis.fetch = previousFetch;
  }
});

test('a read superseded by a save does not overwrite it', async () => {
  const requests = [];
  const previousFetch = globalThis.fetch;
  globalThis.fetch = (url, options = {}) => new Promise((resolve, reject) => {
    requests.push({ method: options.method ?? 'GET', resolve, reject });
  });
  const seen = [];
  const off = subscribeSettings(WORKSPACE, (snapshot) => seen.push(snapshot));
  try {
    const save = saveSettings(WORKSPACE, settings({ pace: 'fast' }));
    await flushSettings();
    requests[1].resolve({ ok: true, status: 200, json: async () => ({ settings: settings({ pace: 'fast' }) }) });
    await save;
    assert.equal(seen[seen.length - 1].saved, true);
    requests[0].reject(new Error('network down'));
    await flushSettings();
    assert.equal(seen[seen.length - 1].error, null, 'the superseded read failure must not surface');
    assert.equal(seen[seen.length - 1].saved, true, 'the saved form stays');
  } finally {
    off();
    globalThis.fetch = previousFetch;
  }
});

test('a corrupt settings read falls back and never writes', async () => {
  const b = boot({ locale: 'en' });
  const calls = [];
  globalThis.fetch = async (url, options = {}) => {
    const method = options.method ?? 'GET';
    calls.push({ url: String(url), method });
    if (method === 'GET' && String(url).startsWith('bizsim/run-settings?')) {
      return { ok: false, status: 500, json: async () => ({ error: 'settings file is unreadable', code: 'settings-unreadable' }) };
    }
    if (method === 'POST') return { ok: true, status: 200, json: async () => ({ settings: settings() }) };
    throw new Error(`unexpected fetch: ${method} ${url}`);
  };
  try {
    const entryElement = b.entry.component({ ...sessionProps(), locale: () => 'en', label: 'Settings', title: 'Run settings', open: () => {} });
    const tabElement = b.tab.component(sessionProps());
    const entries = [
      { Component: entryElement.type, props: entryElement.props },
      { Component: tabElement.type, props: tabElement.props },
    ];
    const [entryTree] = await settleAll(b.runtime, entries);
    await flushSettings();
    assert.match(textOf(expand(entryTree)), /Settings · Unavailable/);
    assert.equal(
      calls.filter((call) => call.method === 'POST').length,
      0,
      'a failed read must not be written back',
    );
  } finally {
    b.runtime.dispose();
  }
});

test('default DSH internal workspace does not trigger unreadable run-settings error badge', async () => {
  const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-default-ws-'));
  const defaultWs = path.join(tmpHome, 'workspaces', 'default');
  fs.mkdirSync(defaultWs, { recursive: true });
  const prevHome = process.env.DSH_HOME;
  const prevBsimHome = process.env.BSIM_HOME;
  process.env.DSH_HOME = tmpHome;
  delete process.env.BSIM_HOME;
  const routes = new Map();
  registerCockpitRoutes({ connection: { requestRejection: () => undefined }, webServer: { register: (route) => { routes.set(route.path, route.handler); return () => {}; } } });
  const handler = routes.get('/bizsim/run-settings');
  const b = boot({ locale: 'en' });
  const calls = [];
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async (url, options = {}) => {
    const method = options.method ?? 'GET';
    const bodyText = options.body ? String(options.body) : '';
    calls.push({ url: String(url), method });
    const req = bodyText
      ? Object.assign(Readable.from([bodyText]), { method, url: String(url).startsWith('/') ? String(url) : '/' + String(url) })
      : Object.assign(Readable.from([]), { method, url: String(url).startsWith('/') ? String(url) : '/' + String(url) });
    const out = { status: 0, body: '' };
    await handler(req, {
      writeHead: (status) => { out.status = status; },
      end: (chunk) => { out.body = chunk ?? ''; },
    });
    return {
      ok: out.status >= 200 && out.status < 300,
      status: out.status,
      json: async () => JSON.parse(out.body || '{}'),
    };
  };
  try {
    const entryElement = b.entry.component({
      ...propsWithCwd(defaultWs),
      locale: () => 'en',
      label: 'Settings',
      title: 'Run settings',
      open: () => {},
    });
    const tabElement = b.tab.component({ ...propsWithCwd(defaultWs), locale: () => 'en' });
    const [entryTree, tabTree] = await settleAll(b.runtime, [
      { Component: entryElement.type, props: entryElement.props },
      { Component: tabElement.type, props: tabElement.props },
    ]);
    await flushSettings();
    const entryText = textOf(expand(entryTree));
    const tabText = textOf(expand(tabTree));
    assert.doesNotMatch(entryText, /Unavailable|未读取/, 'default DSH workspace must not show unreadable error badge');
    assert.match(entryText, /^Settings/, 'default DSH workspace renders neutral Settings label');
    assert.match(tabText, /No workspace/, 'SettingsTab explains no project workspace is chosen yet');
    assert.doesNotMatch(tabText, /Unavailable|inside the DSH home/, 'SettingsTab must not show DSH-home 400 error');
    assert.equal(calls.filter((call) => call.method === 'POST').length, 0, 'must not write into DSH home');
  } finally {
    globalThis.fetch = previousFetch;
    b.runtime.dispose();
    if (prevHome === undefined) delete process.env.DSH_HOME;
    else process.env.DSH_HOME = prevHome;
    if (prevBsimHome === undefined) delete process.env.BSIM_HOME;
    else process.env.BSIM_HOME = prevBsimHome;
    fs.rmSync(tmpHome, { recursive: true, force: true });
  }
});

test('DSH Documents default-workspace and directories containing .desk/state.json are handled cleanly', async () => {
  const tmpDocs = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-docs-ws-'));
  const docsDefaultWs = path.join(tmpDocs, 'Documents', 'deepseek-harness', 'default-workspace');
  fs.mkdirSync(path.join(docsDefaultWs, '.desk'), { recursive: true });
  fs.writeFileSync(path.join(docsDefaultWs, '.desk', 'state.json'), '{"panel":"closed"}');
  const projectWithDesk = path.join(tmpDocs, 'real-project');
  fs.mkdirSync(path.join(projectWithDesk, '.desk'), { recursive: true });
  fs.writeFileSync(path.join(projectWithDesk, '.desk', 'state.json'), '{"panel":"open"}');
  const routes = new Map();
  registerCockpitRoutes({ connection: { requestRejection: () => undefined }, webServer: { register: (route) => { routes.set(route.path, route.handler); return () => {}; } } });
  const handler = routes.get('/bizsim/run-settings');
  const b = boot({ locale: 'en' });
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async (url, options = {}) => {
    const method = options.method ?? 'GET';
    const bodyText = options.body ? String(options.body) : '';
    const req = bodyText
      ? Object.assign(Readable.from([bodyText]), { method, url: String(url).startsWith('/') ? String(url) : '/' + String(url) })
      : Object.assign(Readable.from([]), { method, url: String(url).startsWith('/') ? String(url) : '/' + String(url) });
    const out = { status: 0, body: '' };
    await handler(req, {
      writeHead: (status) => { out.status = status; },
      end: (chunk) => { out.body = chunk ?? ''; },
    });
    return {
      ok: out.status >= 200 && out.status < 300,
      status: out.status,
      json: async () => JSON.parse(out.body || '{}'),
    };
  };
  try {
    const entryElement = b.entry.component({
      ...propsWithCwd(docsDefaultWs),
      locale: () => 'en',
      label: 'Settings',
      title: 'Run settings',
      open: () => {},
    });
    const tabElement = b.tab.component({ ...propsWithCwd(docsDefaultWs), locale: () => 'en' });
    const [entryTree, tabTree] = await settleAll(b.runtime, [
      { Component: entryElement.type, props: entryElement.props },
      { Component: tabElement.type, props: tabElement.props },
    ]);
    await flushSettings();
    const entryText = textOf(expand(entryTree));
    const tabText = textOf(expand(tabTree));
    assert.doesNotMatch(entryText, /Unavailable|未读取/, 'Documents default-workspace must not show unreadable badge');
    assert.match(entryText, /^Settings/);
    assert.match(tabText, /No workspace/, 'SettingsTab guides user to open a project folder');
    assert.doesNotMatch(tabText, /is a run set|Unavailable/, 'Documents default-workspace with .desk/state.json must not fail with run-set error');

    const projTabEl = b.tab.component({ ...propsWithCwd(projectWithDesk), locale: () => 'en' });
    const [projTabTree] = await settleAll(b.runtime, [
      { Component: projTabEl.type, props: projTabEl.props },
    ]);
    await flushSettings();
    assert.doesNotMatch(textOf(expand(projTabTree)), /is a run set|Unavailable/, 'regular project with .desk/state.json must load default settings cleanly');
  } finally {
    globalThis.fetch = previousFetch;
    b.runtime.dispose();
    fs.rmSync(tmpDocs, { recursive: true, force: true });
  }
});

test('default-bsim-workspace supports run-settings + locale sync and default-workspace offers one-click switch', async () => {
  const tmpDocs = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-default-bsim-ws-'));
  const docsGenericWs = path.join(tmpDocs, 'Documents', 'deepseek-harness', 'default-workspace');
  const docsBsimWs = path.join(tmpDocs, 'Documents', 'deepseek-harness', 'default-bsim-workspace');
  fs.mkdirSync(docsGenericWs, { recursive: true });
  fs.mkdirSync(docsBsimWs, { recursive: true });
  const routes = new Map();
  const openedWorkspaces = [];
  const registry = {
    list: () => [],
    resolveByPath: async () => undefined,
    create: async (target) => ({ id: 'ws-bsim-1', path: fs.realpathSync(target), title: path.basename(target), sessionIds: [] }),
  };
  registerCockpitRoutes({
  connection: { requestRejection: () => undefined },
    get: (name) => (name === 'workspaceRegistry' ? registry : undefined),
    webServer: { register: (route) => { routes.set(route.path, route.handler); return () => {}; } },
  });
  const settingsHandler = routes.get('/bizsim/run-settings');
  const defaultWsHandler = routes.get('/bizsim/workspace/default');
  assert.ok(defaultWsHandler, 'bizsim/workspace/default route must exist');

  const prevDocs = process.env.BSIM_DOCUMENTS_DIR;
  process.env.BSIM_DOCUMENTS_DIR = path.join(tmpDocs, 'Documents');
  const b = boot({
    locale: 'en',
    uiWorkspace: {
      openWorkspace: async (workspaceId, _beforeOpen, options) => {
        openedWorkspaces.push({ workspaceId, options });
      },
    },
  });
  const calls = [];
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async (url, options = {}) => {
    const method = options.method ?? 'GET';
    const bodyText = options.body ? String(options.body) : '';
    calls.push({ url: String(url), method });
    const handler = String(url).startsWith('bizsim/workspace/default') ? defaultWsHandler : settingsHandler;
    const req = bodyText
      ? Object.assign(Readable.from([bodyText]), { method, url: String(url).startsWith('/') ? String(url) : '/' + String(url) })
      : Object.assign(Readable.from([]), { method, url: String(url).startsWith('/') ? String(url) : '/' + String(url) });
    const out = { status: 0, body: '' };
    await handler(req, {
      writeHead: (status) => { out.status = status; },
      end: (chunk) => { out.body = chunk ?? ''; },
    });
    return {
      ok: out.status >= 200 && out.status < 300,
      status: out.status,
      json: async () => JSON.parse(out.body || '{}'),
    };
  };
  try {
    // 1. default-bsim-workspace reads/writes settings and syncs locale: 'en'
    const entryEl = b.entry.component({
      ...propsWithCwd(docsBsimWs),
      locale: () => 'en',
      label: 'Settings',
      title: 'Run settings',
      open: () => {},
    });
    const tabEl = b.tab.component({ ...propsWithCwd(docsBsimWs), locale: () => 'en' });
    const [entryTree, tabTree] = await settleAll(b.runtime, [
      { Component: entryEl.type, props: entryEl.props },
      { Component: tabEl.type, props: tabEl.props },
    ]);
    await flushSettings();
    assert.match(textOf(expand(entryTree)), /Settings · Auto/, 'default-bsim-workspace must load settings normally');
    assert.doesNotMatch(textOf(expand(tabTree)), /No workspace/, 'default-bsim-workspace must render the settings form');
    const persisted = JSON.parse(fs.readFileSync(path.join(docsBsimWs, 'runs', '_run-settings.json'), 'utf8'));
    assert.equal(persisted.locale, 'en', 'interface locale must persist into default-bsim-workspace/runs/_run-settings.json');

    // 2. generic default-workspace renders one-click switch button wired through registration.mjs
    const genericTabEl = b.tab.component({
      ...propsWithCwd(docsGenericWs),
      locale: () => 'en',
    });
    const [genericTree] = await settleAll(b.runtime, [
      { Component: genericTabEl.type, props: genericTabEl.props },
    ]);
    await flushSettings();
    const expanded = expand(genericTree);
    const switchBtn = nodes(expanded).find((node) => node.type === 'button' && /default-bsim-workspace/.test(textOf(node)));
    assert.ok(switchBtn, 'SettingsTab on generic default-workspace must offer one-click switch to default-bsim-workspace');
    await switchBtn.props.onClick();
    await flushSettings();
    assert.ok(calls.some((call) => call.url === 'bizsim/workspace/default' && call.method === 'POST'));
    assert.deepEqual(openedWorkspaces, [{ workspaceId: 'ws-bsim-1', options: { agentPreset: 'lead' } }]);
  } finally {
    globalThis.fetch = previousFetch;
    if (prevDocs === undefined) delete process.env.BSIM_DOCUMENTS_DIR; else process.env.BSIM_DOCUMENTS_DIR = prevDocs;
    b.runtime.dispose();
    fs.rmSync(tmpDocs, { recursive: true, force: true });
  }
});

test('SettingsTab renders profile-configured defaultWorkspaceName from GET /bizsim/workspace on its switch button', async () => {
  const tmpDocs = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-custom-name-'));
  const docsGenericWs = path.join(tmpDocs, 'Documents', 'deepseek-harness', 'default-workspace');
  fs.mkdirSync(docsGenericWs, { recursive: true });
  const routes = new Map();
  const openedWorkspaces = [];
  const registry = {
    list: () => [],
    resolveByPath: async () => undefined,
    create: async (target) => ({ id: 'ws-acme-1', path: fs.realpathSync(target), title: path.basename(target), sessionIds: [] }),
  };
  registerCockpitRoutes({
  connection: { requestRejection: () => undefined },
    get: (name) => (name === 'workspaceRegistry' ? registry : undefined),
    webServer: { register: (route) => { routes.set(route.path, route.handler); return () => {}; } },
  }, {
    defaultWorkspace: { directoryName: 'acme-bsim-workspace', documentsDir: path.join(tmpDocs, 'Documents') },
  });
  const b = boot({
    locale: 'en',
    uiWorkspace: {
      openWorkspace: async (workspaceId, _beforeOpen, options) => {
        openedWorkspaces.push({ workspaceId, options });
      },
    },
  });
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async (url, options = {}) => {
    const method = options.method ?? 'GET';
    const bodyText = options.body ? String(options.body) : '';
    const pathname = (String(url).startsWith('/') ? String(url) : '/' + String(url)).split('?')[0];
    const handler = routes.get(pathname);
    assert.ok(handler, `unhandled route: ${pathname}`);
    const req = bodyText
      ? Object.assign(Readable.from([bodyText]), { method, url: String(url).startsWith('/') ? String(url) : '/' + String(url) })
      : Object.assign(Readable.from([]), { method, url: String(url).startsWith('/') ? String(url) : '/' + String(url) });
    const out = { status: 0, body: '' };
    await handler(req, {
      writeHead: (status) => { out.status = status; },
      end: (chunk) => { out.body = chunk ?? ''; },
    });
    return {
      ok: out.status >= 200 && out.status < 300,
      status: out.status,
      json: async () => JSON.parse(out.body || '{}'),
    };
  };
  try {
    const tabEl = b.tab.component({ ...propsWithCwd(docsGenericWs), locale: () => 'en' });
    const [tree] = await settleAll(b.runtime, [{ Component: tabEl.type, props: tabEl.props }]);
    await flushSettings();
    const expanded = expand(tree);
    const btn = nodes(expanded).find((node) => node.type === 'button' && /Use acme-bsim-workspace/.test(textOf(node)));
    assert.ok(btn, `expected switch button with profile-configured name 'Use acme-bsim-workspace', got: ${textOf(expanded)}`);
    b.setLocale('zh');
    const [zhTree] = await settleAll(b.runtime, [{ Component: tabEl.type, props: tabEl.props }]);
    await flushSettings();
    const zhBtn = nodes(expand(zhTree)).find((node) => node.type === 'button' && /使用 acme-bsim-workspace/.test(textOf(node)));
    assert.ok(zhBtn, `expected zh switch button '使用 acme-bsim-workspace', got: ${textOf(expand(zhTree))}`);
    await btn.props.onClick();
    await flushSettings();
    assert.deepEqual(openedWorkspaces, [{ workspaceId: 'ws-acme-1', options: { agentPreset: 'lead' } }]);
  } finally {
    globalThis.fetch = previousFetch;
    b.runtime.dispose();
    fs.rmSync(tmpDocs, { recursive: true, force: true });
  }
});

test('useDefaultWorkspaceName does not poison cache on HTTP error, drops stale responses across reset, and skips fetch without switch handler', async () => {
  const docsGenericWs = '/tmp/Documents/deepseek-harness/default-workspace';
  const previousFetch = globalThis.fetch;

  // 1. No switch handler -> SettingsTab must not fetch /bizsim/workspace
  const bNoSwitch = boot({ locale: 'en', omitSwitchHandler: true });
  const noSwitchUrls = [];
  globalThis.fetch = async (url) => {
    noSwitchUrls.push(String(url));
    if (String(url).startsWith('bizsim/run-settings')) {
      return { ok: true, status: 200, json: async () => ({ settings: null, code: 'dsh-default-workspace' }) };
    }
    return { ok: true, status: 200, json: async () => ({ workspace: null, exists: false, defaultWorkspaceName: 'acme-bsim-workspace' }) };
  };
  try {
    const tabEl = bNoSwitch.tab.component({ ...propsWithCwd(docsGenericWs), locale: () => 'en' });
    await settleAll(bNoSwitch.runtime, [{ Component: tabEl.type, props: tabEl.props }]);
    await flushSettings();
    assert.equal(noSwitchUrls.filter((u) => u === 'bizsim/workspace').length, 0, 'SettingsTab without switch handler must not fetch /bizsim/workspace');
  } finally {
    bNoSwitch.runtime.dispose();
  }

  // 2. Non-OK /bizsim/workspace response must not poison the cache; next mount recovers
  let wsAttempts = 0;
  const makeSwitchBoot = () => boot({ locale: 'en', uiWorkspace: { openWorkspace: async () => {} } });
  const bRetry1 = makeSwitchBoot();
  globalThis.fetch = async (url) => {
    if (String(url).startsWith('bizsim/run-settings')) {
      return { ok: true, status: 200, json: async () => ({ settings: null, code: 'dsh-default-workspace' }) };
    }
    if (String(url) === 'bizsim/workspace') {
      wsAttempts += 1;
      return wsAttempts === 1
        ? { ok: false, status: 503, json: async () => ({ error: 'unavailable' }) }
        : { ok: true, status: 200, json: async () => ({ workspace: null, exists: false, defaultWorkspaceName: 'acme-bsim-workspace' }) };
    }
    return { ok: true, status: 200, json: async () => ({}) };
  };
  try {
    const tabEl1 = bRetry1.tab.component({ ...propsWithCwd(docsGenericWs), locale: () => 'en' });
    const [tree1] = await settleAll(bRetry1.runtime, [{ Component: tabEl1.type, props: tabEl1.props }]);
    await flushSettings();
    assert.equal(wsAttempts, 1);
    assert.match(textOf(expand(tree1)), /Use default-bsim-workspace/);
    // Unmount and re-mount within the same module instance (without resetSettings) must retry because 503 was not cached
    bRetry1.runtime.dispose();
    const tabEl2 = bRetry1.tab.component({ ...propsWithCwd(docsGenericWs), locale: () => 'en' });
    const RemountedRetry = (p) => tabEl2.type(p);
    const [tree2] = await settleAll(bRetry1.runtime, [{ Component: RemountedRetry, props: tabEl2.props }]);
    await flushSettings();
    assert.equal(wsAttempts, 2, 'subsequent mount retries after non-OK /bizsim/workspace');
    assert.match(textOf(expand(tree2)), /Use acme-bsim-workspace/);
  } finally {
    bRetry1.runtime.dispose();
  }

  // 3. In-flight /bizsim/workspace response resolving after fiber reset must be dropped on the same module instance
  let resolveStale;
  const stalePromise = new Promise((resolve) => { resolveStale = resolve; });
  let phase = 'stale';
  const bGen1 = makeSwitchBoot();
  globalThis.fetch = async (url) => {
    if (String(url).startsWith('bizsim/run-settings')) {
      return { ok: true, status: 200, json: async () => ({ settings: null, code: 'dsh-default-workspace' }) };
    }
    if (String(url) === 'bizsim/workspace') {
      if (phase === 'stale') return stalePromise;
      return { ok: true, status: 200, json: async () => ({ workspace: null, exists: false, defaultWorkspaceName: 'fresh-bsim-workspace' }) };
    }
    return { ok: true, status: 200, json: async () => ({}) };
  };
  try {
    const tabEl = bGen1.tab.component({ ...propsWithCwd(docsGenericWs), locale: () => 'en' });
    await settleAll(bGen1.runtime, [{ Component: tabEl.type, props: tabEl.props }]);
    // Reset plugin effects (invokes resetSettings -> resetDefaultWorkspaceName) while stale request is still in flight
    phase = 'fresh';
    bGen1.disposeEffects();
    bGen1.runtime.dispose();
    resolveStale({ ok: true, status: 200, json: async () => ({ workspace: null, exists: false, defaultWorkspaceName: 'stale-ws' }) });
    await flushSettings();
    const tabElFresh = bGen1.tab.component({ ...propsWithCwd(docsGenericWs), locale: () => 'en' });
    const RemountedFresh = (p) => tabElFresh.type(p);
    const [treeFresh] = await settleAll(bGen1.runtime, [{ Component: RemountedFresh, props: tabElFresh.props }]);
    await flushSettings();
    assert.match(textOf(expand(treeFresh)), /Use fresh-bsim-workspace/, 'stale in-flight /bizsim/workspace response must not poison post-reset cache');
  } finally {
    globalThis.fetch = previousFetch;
    bGen1.runtime.dispose();
  }
});

// BUG-434 regression
test('SettingsEntry pace menu flips to right-aligned placement when opened near right viewport edge', () => {
  resetSettings();
  const runtime = hooksRuntime();
  const origWindow = globalThis.window;
  const origFetch = globalThis.fetch;
  try {
    createClient(runtime.React, {
      Button: (props) => runtime.React.createElement('button', {
        type: 'button',
        className: props.className,
        'aria-label': props['aria-label'],
        'aria-expanded': props['aria-expanded'],
        onClick: props.onClick,
      }, props.children),
      MenuSurface: (props) => runtime.React.createElement('div', { className: props.className }, props.children),
    });
    const t = (key) => ZH[key] ?? key;
    globalThis.window = { innerWidth: 390 };
    globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({ settings: settings({ pace: 'auto' }) }) });

    const findToggle = (node) => {
      if (!node || typeof node !== 'object') return null;
      if (node.props && String(node.props.className || '').includes('bsim-pace-toggle')) return node;
      for (const child of node.kids ?? []) {
        const hit = findToggle(child);
        if (hit) return hit;
      }
      return null;
    };
    const findMenu = (node) => {
      if (!node || typeof node !== 'object') return null;
      if (node.props && String(node.props.className || '').includes('bsim-pace-menu')) return node;
      for (const child of node.kids ?? []) {
        const hit = findMenu(child);
        if (hit) return hit;
      }
      return null;
    };

    // Place container near right edge of 390px viewport (left: 253, right: 353 -> left+152=405 > 390)
    const tree0 = runtime.render(SettingsEntry, { t, session: { id: 's-edge', cwd: WORKSPACE }, open: () => {} });
    const expandTree = (el) => {
      if (!el || typeof el !== 'object') return el;
      if (typeof el.type === 'function') return expandTree(el.type({ ...el.props, children: el.kids }));
      return { ...el, kids: (el.kids ?? []).map(expandTree) };
    };
    const root0 = expandTree(tree0);
    // Attach mocked getBoundingClientRect onto the ref captured on root span
    assert.ok(root0.props.ref, 'SettingsEntry root must hold containerRef');
    root0.props.ref.current = { getBoundingClientRect: () => ({ left: 253, right: 353, top: 700, bottom: 728, width: 100 }) };
    const toggle = findToggle(root0);
    assert.ok(toggle);
    toggle.props.onClick();

    const treeOpen = expandTree(runtime.render(SettingsEntry, { t, session: { id: 's-edge', cwd: WORKSPACE }, open: () => {} }));
    const menu = findMenu(treeOpen);
    assert.ok(menu, 'pace menu must render when open');
    assert.match(String(menu.props.className), /\bbsim-pace-menu--end\b/, 'pace menu near right edge must flip to bsim-pace-menu--end');

    // Boundary: near left edge (left: 16, right: 116) stays default left-aligned without --end
    root0.props.ref.current = { getBoundingClientRect: () => ({ left: 16, right: 116, top: 700, bottom: 728, width: 100 }) };
    findToggle(treeOpen).props.onClick(); // close
    let closedTree = expandTree(runtime.render(SettingsEntry, { t, session: { id: 's-edge', cwd: WORKSPACE }, open: () => {} }));
    findToggle(closedTree).props.onClick(); // re-open at left edge
    const leftMenu = findMenu(expandTree(runtime.render(SettingsEntry, { t, session: { id: 's-edge', cwd: WORKSPACE }, open: () => {} })));
    assert.ok(leftMenu);
    assert.doesNotMatch(String(leftMenu.props.className), /\bbsim-pace-menu--end\b/);
  } finally {
    globalThis.window = origWindow;
    globalThis.fetch = origFetch;
    runtime.dispose();
    resetSettings();
  }
});

// BUG-460 regression
test('settingsEntryLabel falls back to persisted or auto pace while custom draft text is empty', () => {
  const tZh = (key) => ZH[key] ?? key;
  const tEn = (key) => EN[key] ?? key;
  // 1. Direct view object with empty custom draft -> falls back to auto (never claims "Custom" on disk)
  assert.equal(
    settingsEntryLabel(tEn, { settings: { pace: 'custom', pace_text: '' }, error: null, saveError: null, localeError: null }),
    'Settings · Auto',
  );
  // 2. When view.persisted carries previously saved 'fast', empty custom draft preserves 'Fast'
  assert.equal(
    settingsEntryLabel(tZh, {
      settings: { pace: 'custom', pace_text: '   ' },
      persisted: { pace: 'fast', pace_text: '' },
      error: null,
      saveError: null,
      localeError: null,
    }),
    '设置 · 快',
  );
  // 3. Boundary: non-empty custom pace_text shows Custom
  assert.equal(
    settingsEntryLabel(tEn, { settings: { pace: 'custom', pace_text: 'Prioritize churn' }, error: null, saveError: null, localeError: null }),
    'Settings · Custom',
  );
});

// BUG-470 regression
test('slash /pace command honors session.cwd fallback and rejects dsh-default-workspace before saving', async () => {
  resetSettings();
  const runtime = hooksRuntime();
  const origFetch = globalThis.fetch;
  try {
    createClient(runtime.React, null);
    let paceCmd = null;
    const fetchUrls = [];
    globalThis.fetch = async (url, init) => {
      fetchUrls.push({ url: String(url).startsWith('/') ? String(url) : '/' + String(url), method: init?.method || 'GET', body: init?.body || null });
      return { ok: true, status: 200, json: async () => ({ settings: settings({ pace: 'fast' }) }) };
    };
    const fakeCtx = {
      sessions: { list: { getSnapshot: () => ({ byId: {} }) } },
      inject: (deps, fn) => {
        if (deps.includes('commandUi')) {
          fn({
            get: (k) => (k === 'commandUi' ? { register: (def) => { if (def.name === 'pace') paceCmd = def; return () => {}; } } : null),
            effect: (cb) => cb(),
          });
        }
      },
    };
    mountEnhancements(fakeCtx, (key) => EN[key] ?? key);
    assert.ok(paceCmd, 'pace slash command must register');

    // 1. session.cwd fallback works even when sessions.list does not contain s-unlisted
    assert.equal(paceCmd.available({ sessionId: 's-unlisted', cwd: WORKSPACE }), true);
    await paceCmd.ui.onSelect({ id: 'fast' }, { sessionId: 's-unlisted', cwd: WORKSPACE });
    assert.equal(fetchUrls.filter((f) => f.method === 'POST').length, 1, 'valid project workspace /pace must save via POST');

    // 2. dsh-default-workspace fails closed before mutating cache or issuing POST /bizsim/run-settings
    fetchUrls.length = 0;
    const dshDefault = '/ext/Documents/deepseek-harness/default-workspace';
    await assert.rejects(
      () => Promise.resolve().then(() => paceCmd.ui.onSelect({ id: 'fast' }, { sessionId: 's-dsh', cwd: dshDefault })),
      /general space|dedicated BizSim space/i,
    );
    assert.equal(fetchUrls.length, 0, 'dsh-default-workspace /pace must not issue POST /bizsim/run-settings');
  } finally {
    globalThis.fetch = origFetch;
    runtime.dispose();
    resetSettings();
  }
});

test('pace slash command and SettingsEntry.choosePace send partial pace update before hydration without resetting evidence or output', async () => {
  const WORKSPACE = '/ws/unhydrated-pace';
  const runtime = hooksRuntime();
  resetSettings();
  const posted = [];
  const origFetch = globalThis.fetch;
  const pendingGets = [];
  globalThis.fetch = async (url, init) => {
    const body = init && init.body ? JSON.parse(init.body) : null;
    if (!body) {
      return new Promise((resolve) => {
        pendingGets.push(() => resolve({ ok: true, status: 200, json: async () => ({ settings: null }) }));
      });
    }
    posted.push(body);
    return {
      ok: true,
      status: 200,
      json: async () => ({
        settings: {
          v: 1,
          pace: (body && body.settings && body.settings.pace) || 'auto',
          pace_text: '',
          evidence: (body && body.settings && body.settings.evidence) || 'internal_data',
          evidence_text: '',
          output: (body && body.settings && body.settings.output) || 'board_memo',
          output_text: '',
          locale: null,
          updatedAt: null,
        },
      }),
    };
  };
  try {
    createClient(runtime.React, {
      Button: (props) => runtime.React.createElement('button', { type: 'button', className: props.className, onClick: props.onClick }, props.children),
      MenuSurface: (props) => runtime.React.createElement('div', { className: props.className }, props.children),
    });
    let paceCmd = null;
    mountEnhancements({
      sessions: { list: { getSnapshot: () => ({ byId: { s1: { sessionId: 's1', cwd: WORKSPACE } } }) } },
      inject: (deps, fn) => deps.includes('commandUi') && fn({
        get: (k) => (k === 'commandUi' ? { register: (def) => { if (def.name === 'pace') paceCmd = def; return () => {}; } } : null),
        effect: (cb) => cb(),
      }),
    }, (k) => EN[k] ?? k);
    await paceCmd.ui.onSelect({ id: 'fast' }, { sessionId: 's1', cwd: WORKSPACE });
    assert.equal(posted.length, 1);
    assert.equal(posted[0].settings.pace, 'fast');
    assert.equal('evidence' in posted[0].settings, false, 'unhydrated /pace must not send evidence: auto');
    assert.equal('output' in posted[0].settings, false, 'unhydrated /pace must not send output: auto');

    // SettingsEntry.choosePace before GET hydration also sends partial pace update
    const entryWs = '/ws/unhydrated-entry';
    const findByClass = (node, cls) => {
      if (!node || typeof node !== 'object') return null;
      if (Array.isArray(node)) {
        for (const item of node) {
          const hit = findByClass(item, cls);
          if (hit) return hit;
        }
        return null;
      }
      if (node.props && String(node.props.className || '').includes(cls)) return node;
      for (const child of node.kids ?? []) {
        const hit = findByClass(child, cls);
        if (hit) return hit;
      }
      return null;
    };
    const expandTree = (el) => {
      if (!el || typeof el !== 'object') return el;
      if (Array.isArray(el)) return el.map(expandTree);
      if (typeof el.type === 'function') return expandTree(el.type(el.kids?.length ? { ...el.props, children: el.kids } : el.props));
      return { ...el, kids: (el.kids ?? []).map(expandTree) };
    };
    const t = (key) => EN[key] ?? key;
    const useEntrySessions = (fn) => fn({ byId: { s2: { cwd: entryWs } } });
    const entryTree0 = expandTree(runtime.render(SettingsEntry, { t, sessionId: 's2', useSessions: useEntrySessions, open: () => {} }));
    findByClass(entryTree0, 'bsim-pace-toggle').props.onClick();
    const entryTreeOpen = expandTree(runtime.render(SettingsEntry, { t, sessionId: 's2', useSessions: useEntrySessions, open: () => {} }));
    const menu = findByClass(entryTreeOpen, 'bsim-pace-menu');
    assert.ok(menu, 'pace menu must render');
    const collectButtons = (node, out = []) => {
      if (!node || typeof node !== 'object') return out;
      if (Array.isArray(node)) { node.forEach((n) => collectButtons(n, out)); return out; }
      if (node.type === 'button') out.push(node);
      (node.kids ?? []).forEach((k) => collectButtons(k, out));
      return out;
    };
    const menuButtons = collectButtons(menu);
    assert.ok(menuButtons.length >= 4, 'pace menu must include pace option buttons');
    menuButtons[1].props.onClick(); // 'fast'
    await flushSettings();
    assert.equal(posted.length, 2);
    assert.equal(posted[1].settings.pace, 'fast');
    assert.equal('evidence' in posted[1].settings, false, 'unhydrated SettingsEntry.choosePace must not send evidence: auto');
    assert.equal('output' in posted[1].settings, false, 'unhydrated SettingsEntry.choosePace must not send output: auto');
  } finally {
    pendingGets.forEach((resolve) => resolve());
    globalThis.fetch = origFetch;
    runtime.dispose();
    resetSettings();
  }
});

test('BUG-550: settingsEntryLabel keeps persisted pace until POST succeeds and Enter commits non-empty custom draft', async () => {
  resetSettings();
  const tEn = (key) => EN[key] ?? key;
  assert.equal(
    settingsEntryLabel(tEn, {
      persisted: { pace: 'auto', pace_text: '' },
      settings: { pace: 'custom', pace_text: '3 days sprint' },
      error: null,
      saveError: null,
      localeError: null,
    }),
    'Settings · Auto',
    'uncommitted custom draft must not claim Custom in SettingsEntry before POST succeeds',
  );

  const runtime = hooksRuntime();
  const origFetch = globalThis.fetch;
  const posted = [];
  globalThis.fetch = async (url, init) => {
    if (String(url).includes('bizsim/run-settings') && init?.method === 'POST') {
      const body = JSON.parse(init.body);
      posted.push(body);
      return { ok: true, status: 200, json: async () => ({ settings: body.settings }) };
    }
    return { ok: true, status: 200, json: async () => ({ settings: settings({ pace: 'auto' }) }) };
  };
  try {
    createClient(runtime.React, { Input: (p) => runtime.React.createElement('input', p) });
    const expandTree = (el) => {
      if (!el || typeof el !== 'object') return el;
      if (Array.isArray(el)) return el.map(expandTree);
      if (typeof el.type === 'function') return expandTree(el.type(el.kids?.length ? { ...el.props, children: el.kids } : el.props));
      return { ...el, kids: (el.kids ?? []).map(expandTree) };
    };
    const findAllNodes = (node, pred, out = []) => {
      if (!node || typeof node !== 'object') return out;
      if (Array.isArray(node)) { node.forEach((n) => findAllNodes(n, pred, out)); return out; }
      if (pred(node)) out.push(node);
      (node.kids ?? []).forEach((k) => findAllNodes(k, pred, out));
      return out;
    };
    const useSess = (fn) => fn({ byId: { s550: { cwd: '/tmp/ws-550' } } });
    await settle(runtime, SettingsTab, { t: tEn, sessionId: 's550', useSessions: useSess });
    await flushSettings();
    const t0 = expandTree(await settle(runtime, SettingsTab, { t: tEn, sessionId: 's550', useSessions: useSess }));
    const customBtn = findAllNodes(t0, (n) => n.type === 'button' && n.props?.['data-field'] === 'pace' && n.props?.['data-value'] === 'custom')[0];
    customBtn.props.onClick();
    const t1 = expandTree(runtime.render(SettingsTab, { t: tEn, sessionId: 's550', useSessions: useSess }));
    const input = findAllNodes(t1, (n) => n.type === 'input')[0];
    input.props.onChange({ target: { value: 'Deep 3d' } });
    const t2 = expandTree(runtime.render(SettingsTab, { t: tEn, sessionId: 's550', useSessions: useSess }));
    const inputAfterType = findAllNodes(t2, (n) => n.type === 'input')[0];
    assert.equal(posted.length, 0, 'typing alone must not POST settings');
    assert.equal(typeof inputAfterType.props.onKeyDown, 'function', 'custom input must handle Enter key');
    inputAfterType.props.onKeyDown({ key: 'Enter', target: { value: 'Deep 3d' }, preventDefault: () => {} });
    await flushSettings();
    assert.equal(posted.length, 1, 'pressing Enter on non-empty custom text must POST settings');
    assert.equal(posted[0].settings.pace, 'custom');
    assert.equal(posted[0].settings.pace_text, 'Deep 3d');
  } finally {
    setDshPrimitives(null);
    globalThis.fetch = origFetch;
    runtime.dispose();
    resetSettings();
  }
});

test('BUG-558: SettingsTab custom DshInput omits bsim-input double padding and shell CSS scopes border to input.bsim-input', async () => {
  resetSettings();
  assert.doesNotMatch(SURFACE_CSS, /\.bsim-field input\s*,/, 'SURFACE_CSS must not style bare .bsim-field input inside native DshInput');
  assert.match(SURFACE_CSS, /\.bsim-field input\.bsim-input\s*,/, 'SURFACE_CSS must scope border/padding strictly to fallback input.bsim-input');

  const runtime = hooksRuntime();
  const origFetch = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({ settings: settings({ pace: 'custom', pace_text: 'x' }) }) });
  const inputPropsSeen = [];
  try {
    createClient(runtime.React, { Input: (p) => { inputPropsSeen.push(p); return runtime.React.createElement('span', { className: p.className }, runtime.React.createElement('input', { value: p.value })); } });
    const useSess = (fn) => fn({ byId: { s558: { cwd: '/tmp/ws-558' } } });
    const expandTree = (el) => {
      if (!el || typeof el !== 'object') return el;
      if (Array.isArray(el)) return el.map(expandTree);
      if (typeof el.type === 'function') return expandTree(el.type(el.kids?.length ? { ...el.props, children: el.kids } : el.props));
      return { ...el, kids: (el.kids ?? []).map(expandTree) };
    };
    await settle(runtime, SettingsTab, { t: (k) => k, sessionId: 's558', useSessions: useSess });
    await flushSettings();
    expandTree(await settle(runtime, SettingsTab, { t: (k) => k, sessionId: 's558', useSessions: useSess }));
    assert.ok(inputPropsSeen.length >= 1, 'custom DshInput must mount PRIMITIVES.Input');
    assert.doesNotMatch(String(inputPropsSeen[0].className || ''), /\bbsim-input\b/, 'host PRIMITIVES.Input must not receive duplicate bsim-input outer padding class');
  } finally {
    setDshPrimitives(null);
    globalThis.fetch = origFetch;
    runtime.dispose();
    resetSettings();
  }
});

test('BUG-571: SettingsTab rolls back failed POST selection and renders error banner and retry buttons on save/load failures', async () => {
  resetSettings();
  const runtime = hooksRuntime();
  const origFetch = globalThis.fetch;
  let failGet = false;
  let failPost = true;
  let postCount = 0;
  let getCount = 0;
  globalThis.fetch = async (url, init) => {
    if (String(url).includes('bizsim/run-settings') && init?.method === 'POST') {
      postCount += 1;
      if (failPost) return { ok: false, status: 500, json: async () => ({ error: 'disk readonly' }) };
      const body = JSON.parse(init.body);
      return { ok: true, status: 200, json: async () => ({ settings: body.settings }) };
    }
    getCount += 1;
    if (failGet) return { ok: false, status: 500, json: async () => ({ error: 'read err' }) };
    return { ok: true, status: 200, json: async () => ({ settings: settings({ pace: 'auto' }) }) };
  };
  const expandTree = (el) => {
    if (!el || typeof el !== 'object') return el;
    if (Array.isArray(el)) return el.map(expandTree);
    if (typeof el.type === 'function') return expandTree(el.type(el.kids?.length ? { ...el.props, children: el.kids } : el.props));
    return { ...el, kids: (el.kids ?? []).map(expandTree) };
  };
  const findAllNodes = (node, pred, out = []) => {
    if (!node || typeof node !== 'object') return out;
    if (Array.isArray(node)) { node.forEach((n) => findAllNodes(n, pred, out)); return out; }
    if (pred(node)) out.push(node);
    (node.kids ?? []).forEach((k) => findAllNodes(k, pred, out));
    return out;
  };
  const tEn = (k) => EN[k] ?? k;
  try {
    createClient(runtime.React, null);
    const useSess = (fn) => fn({ byId: { s571: { cwd: '/tmp/ws-571' } } });
    await settle(runtime, SettingsTab, { t: tEn, sessionId: 's571', useSessions: useSess });
    await flushSettings();
    const t0 = expandTree(await settle(runtime, SettingsTab, { t: tEn, sessionId: 's571', useSessions: useSess }));
    const slowBtn = findAllNodes(t0, (n) => n.type === 'button' && n.props?.['data-field'] === 'pace' && n.props?.['data-value'] === 'slow')[0];
    slowBtn.props.onClick();
    await flushSettings();
    const afterFail = expandTree(await settle(runtime, SettingsTab, { t: tEn, sessionId: 's571', useSessions: useSess }));
    const slowAfter = findAllNodes(afterFail, (n) => n.type === 'button' && n.props?.['data-field'] === 'pace' && n.props?.['data-value'] === 'slow')[0];
    const autoAfter = findAllNodes(afterFail, (n) => n.type === 'button' && n.props?.['data-field'] === 'pace' && n.props?.['data-value'] === 'auto')[0];
    assert.equal(slowAfter.props['aria-checked'], false, 'failed POST must roll back slow radio selection');
    assert.equal(autoAfter.props['aria-checked'], true, 'failed POST must restore persisted auto selection');
    const errBox = findAllNodes(afterFail, (n) => String(n.props?.className || '').includes('bsim-state--error'))[0];
    assert.ok(errBox, 'failed POST must render visible bsim-state--error banner');
    const retrySaveBtn = findAllNodes(errBox, (n) => n.type === 'button')[0];
    assert.ok(retrySaveBtn, 'failed POST error banner must include retry button');
    failPost = false;
    retrySaveBtn.props.onClick();
    await flushSettings();
    const afterRetry = expandTree(await settle(runtime, SettingsTab, { t: tEn, sessionId: 's571', useSessions: useSess }));
    const slowRecovered = findAllNodes(afterRetry, (n) => n.type === 'button' && n.props?.['data-field'] === 'pace' && n.props?.['data-value'] === 'slow')[0];
    assert.equal(postCount, 2);
    assert.equal(slowRecovered.props['aria-checked'], true, 'retrying failed POST applies slow selection cleanly');

    // GET failure path also provides manual retry button
    resetSettings();
    failGet = true;
    await settle(runtime, SettingsTab, { t: tEn, sessionId: 's571b', useSessions: (fn) => fn({ byId: { s571b: { cwd: '/tmp/ws-571b' } } }) });
    await flushSettings();
    const errLoadTree = expandTree(await settle(runtime, SettingsTab, { t: tEn, sessionId: 's571b', useSessions: (fn) => fn({ byId: { s571b: { cwd: '/tmp/ws-571b' } } }) }));
    const retryLoadBtn = findAllNodes(errLoadTree, (n) => n.type === 'button')[0];
    assert.ok(retryLoadBtn, 'failed GET SettingsTab must offer retry button');
    failGet = false;
    const beforeRetryGet = getCount;
    retryLoadBtn.props.onClick();
    await flushSettings();
    assert.ok(getCount > beforeRetryGet, 'GET retry button reloads settings');
  } finally {
    globalThis.fetch = origFetch;
    runtime.dispose();
    resetSettings();
  }
});

test('empty custom pace rolls the checked radio back to the persisted value', async () => {
  resetSettings();
  const runtime = hooksRuntime();
  const origFetch = globalThis.fetch;
  const posts = [];
  globalThis.fetch = async (_url, init) => {
    if (init?.method === 'POST') {
      posts.push(JSON.parse(init.body));
      return { ok: true, status: 200, json: async () => ({ settings: JSON.parse(init.body).settings }) };
    }
    return { ok: true, status: 200, json: async () => ({ settings: settings({ pace: 'fast' }) }) };
  };
  const expandTree = (el) => {
    if (!el || typeof el !== 'object') return el;
    if (Array.isArray(el)) return el.map(expandTree);
    if (typeof el.type === 'function') return expandTree(el.type(el.kids?.length ? { ...el.props, children: el.kids } : el.props));
    return { ...el, kids: (el.kids ?? []).map(expandTree) };
  };
  const findAll = (node, pred, out = []) => {
    if (!node || typeof node !== 'object') return out;
    if (Array.isArray(node)) { node.forEach((n) => findAll(n, pred, out)); return out; }
    if (pred(node)) out.push(node);
    (node.kids ?? []).forEach((k) => findAll(k, pred, out));
    return out;
  };
  const tEn = (k) => EN[k] ?? k;
  const props = { t: tEn, sessionId: 's580', useSessions: (fn) => fn({ byId: { s580: { cwd: '/tmp/ws-580' } } }) };
  try {
    createClient(runtime.React, null);
    await settle(runtime, SettingsTab, props);
    await flushSettings();
    const initial = expandTree(await settle(runtime, SettingsTab, props));
    const customRadio = findAll(initial, (n) => n.type === 'button' && n.props?.['data-field'] === 'pace' && n.props?.['data-value'] === 'custom')[0];
    customRadio.props.onClick();
    const editing = expandTree(await settle(runtime, SettingsTab, props));
    const input = findAll(editing, (n) => n.type === 'input' && n.props?.type === 'text')[0];
    assert.ok(input, 'selecting custom opens the text input');
    input.props.onBlur();
    await flushSettings();
    const blurred = expandTree(await settle(runtime, SettingsTab, props));
    const customAfter = findAll(blurred, (n) => n.type === 'button' && n.props?.['data-field'] === 'pace' && n.props?.['data-value'] === 'custom')[0];
    const fastAfter = findAll(blurred, (n) => n.type === 'button' && n.props?.['data-field'] === 'pace' && n.props?.['data-value'] === 'fast')[0];
    assert.equal(posts.length, 0, 'blurring an empty custom saves nothing');
    assert.equal(customAfter.props['aria-checked'], false, 'empty custom radio must uncheck on blur');
    assert.equal(fastAfter.props['aria-checked'], true, 'blurring empty custom must roll back checked radio to persisted fast');
  } finally {
    globalThis.fetch = origFetch;
    runtime.dispose();
    resetSettings();
  }
});

test("BUG-584: a stale tab save cannot revert another tab's persisted field", async () => {
  const { readRunSettingsResult, writeRunSettings } = await import('../../packages/bizsim-pack/src/lib/run-settings.mjs');
  resetSettings();
  const runtime = hooksRuntime();
  const origFetch = globalThis.fetch;
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-584-'));
  writeRunSettings(ws, { pace: 'auto', evidence: 'auto', output: 'auto', locale: 'en' });
  globalThis.fetch = async (url, init) => {
    if (String(url).includes('bizsim/run-settings') && init?.method === 'POST') {
      const body = JSON.parse(init.body);
      return { ok: true, status: 200, json: async () => ({ settings: writeRunSettings(body.workspace, body.settings) }) };
    }
    if (String(url).includes('bizsim/run-settings')) {
      return { ok: true, status: 200, json: async () => ({ settings: readRunSettingsResult(ws).settings }) };
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };
  const expandTree = (el) => {
    if (!el || typeof el !== 'object') return el;
    if (Array.isArray(el)) return el.map(expandTree);
    if (typeof el.type === 'function') return expandTree(el.type(el.kids?.length ? { ...el.props, children: el.kids } : el.props));
    return { ...el, kids: (el.kids ?? []).map(expandTree) };
  };
  const findAll = (node, pred, out = []) => {
    if (!node || typeof node !== 'object') return out;
    if (Array.isArray(node)) { node.forEach((n) => findAll(n, pred, out)); return out; }
    if (pred(node)) out.push(node);
    (node.kids ?? []).forEach((k) => findAll(k, pred, out));
    return out;
  };
  const tEn = (k) => EN[k] ?? k;
  const props = { t: tEn, sessionId: 's584', useSessions: (fn) => fn({ byId: { s584: { cwd: ws } } }) };
  try {
    createClient(runtime.React, null);
    await settle(runtime, SettingsTab, props);
    await flushSettings();
    const tabBInitial = expandTree(await settle(runtime, SettingsTab, props));

    // Another tab saves pace=fast to disk while Tab B keeps its stale auto cache.
    writeRunSettings(ws, { pace: 'fast' });

    // User in Tab B changes evidence -> internal_data.
    const internalBtn = findAll(tabBInitial, (n) => n.type === 'button' && n.props?.['data-field'] === 'evidence' && n.props?.['data-value'] === 'internal_data')[0];
    internalBtn.props.onClick();
    await flushSettings();
    const tabBAfter = expandTree(await settle(runtime, SettingsTab, props));

    const onDisk = readRunSettingsResult(ws).settings;
    assert.equal(onDisk.evidence, 'internal_data', 'Tab B change must persist');
    assert.equal(onDisk.pace, 'fast', 'stale Tab B save must not overwrite Tab A persisted pace=fast back to auto');
    const fastRadio = findAll(tabBAfter, (n) => n.type === 'button' && n.props?.['data-field'] === 'pace' && n.props?.['data-value'] === 'fast')[0];
    assert.equal(fastRadio.props['aria-checked'], true, 'Tab B reflects the merged persisted pace=fast');
  } finally {
    globalThis.fetch = origFetch;
    runtime.dispose();
    resetSettings();
    fs.rmSync(ws, { recursive: true, force: true });
  }
});

test('BUG-580/584 boundaries: whitespace/event.target blur rollback, failedPatch cross-tab retry, overlapping writeChain rollback, hydrated choosePace, and cross-tab listeners', async () => {
  const { readRunSettingsResult, writeRunSettings } = await import('../../packages/bizsim-pack/src/lib/run-settings.mjs');
  const { updateSettings } = await import('../../packages/bizsim-pack/src/client/settings.mjs');
  resetSettings();
  const origFetch = globalThis.fetch;
  const origWindow = globalThis.window;
  const origDocument = globalThis.document;
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-580-584-edge-'));
  writeRunSettings(ws, { pace: 'custom', pace_text: '3 days', evidence: 'auto', output: 'auto', locale: 'zh' });

  const expandTree = (el) => {
    if (!el || typeof el !== 'object') return el;
    if (Array.isArray(el)) return el.map(expandTree);
    if (typeof el.type === 'function') return expandTree(el.type(el.kids?.length ? { ...el.props, children: el.kids } : el.props));
    return { ...el, kids: (el.kids ?? []).map(expandTree) };
  };
  const findAll = (node, pred, out = []) => {
    if (!node || typeof node !== 'object') return out;
    if (Array.isArray(node)) { node.forEach((n) => findAll(n, pred, out)); return out; }
    if (pred(node)) out.push(node);
    (node.kids ?? []).forEach((k) => findAll(k, pred, out));
    return out;
  };
  const tEn = (k) => EN[k] ?? k;

  // 1. Whitespace blur & cleared prior-custom restoration + live event.target.value read
  const rt1 = hooksRuntime();
  try {
    let posts = 0;
    globalThis.fetch = async (url, init) => {
      if (String(url).includes('bizsim/run-settings') && init?.method === 'POST') {
        posts += 1;
        const body = JSON.parse(init.body);
        return { ok: true, status: 200, json: async () => ({ settings: writeRunSettings(body.workspace, body.settings) }) };
      }
      return { ok: true, status: 200, json: async () => ({ settings: readRunSettingsResult(ws).settings }) };
    };
    createClient(rt1.React, null);
    const props = { t: tEn, sessionId: 's-blur', useSessions: (fn) => fn({ byId: { 's-blur': { cwd: ws } } }) };
    await settle(rt1, SettingsTab, props);
    await flushSettings();
    let tree = expandTree(await settle(rt1, SettingsTab, props));
    // Whitespace via live event.target.value before React re-render restores persisted custom '3 days'
    let paceInput = findAll(tree, (n) => n.type === 'input' && n.props?.type === 'text')[0];
    paceInput.props.onBlur({ target: { value: '   ' } });
    await flushSettings();
    tree = expandTree(await settle(rt1, SettingsTab, props));
    paceInput = findAll(tree, (n) => n.type === 'input' && n.props?.type === 'text')[0];
    assert.equal(paceInput.props.value, '3 days', 'whitespace blur restores previously persisted custom text');
    assert.equal(posts, 0);

    // Non-empty event.target.value on blur saves even before React re-render commits change
    paceInput.props.onBlur({ target: { value: '5 days' } });
    await flushSettings();
    assert.equal(readRunSettingsResult(ws).settings.pace_text, '5 days');

    // Evidence custom empty blur rolls back to persisted auto
    const evCustom = findAll(expandTree(await settle(rt1, SettingsTab, props)), (n) => n.type === 'button' && n.props?.['data-field'] === 'evidence' && n.props?.['data-value'] === 'custom')[0];
    evCustom.props.onClick();
    tree = expandTree(await settle(rt1, SettingsTab, props));
    const evInputs = findAll(tree, (n) => n.type === 'input' && n.props?.type === 'text');
    evInputs[evInputs.length - 1].props.onBlur({ target: { value: '' } });
    await flushSettings();
    tree = expandTree(await settle(rt1, SettingsTab, props));
    const evAuto = findAll(tree, (n) => n.type === 'button' && n.props?.['data-field'] === 'evidence' && n.props?.['data-value'] === 'auto')[0];
    assert.equal(evAuto.props['aria-checked'], true, 'empty custom blur on evidence rolls back to auto');
  } finally {
    rt1.dispose();
    resetSettings();
  }

  // 2. failedPatch Retry merges over another tab's write + updateSettings clears stale failedPatch/saveError + overlapping writeChain #1 win / #2 fail
  const rt2 = hooksRuntime();
  try {
    let failPostCount = 0;
    let releaseFirst = null;
    let holdFirst = false;
    globalThis.fetch = async (url, init) => {
      if (String(url).includes('bizsim/run-settings') && init?.method === 'POST') {
        const body = JSON.parse(init.body);
        if (holdFirst && body.settings.output === 'brief') {
          holdFirst = false;
          await new Promise((r) => { releaseFirst = r; });
          return { ok: true, status: 200, json: async () => ({ settings: writeRunSettings(body.workspace, body.settings) }) };
        }
        if (failPostCount > 0) {
          failPostCount -= 1;
          return { ok: false, status: 500, json: async () => ({ error: 'boom' }) };
        }
        return { ok: true, status: 200, json: async () => ({ settings: writeRunSettings(body.workspace, body.settings) }) };
      }
      return { ok: true, status: 200, json: async () => ({ settings: readRunSettingsResult(ws).settings }) };
    };
    createClient(rt2.React, null);
    const props = { t: tEn, sessionId: 's-retry', useSessions: (fn) => fn({ byId: { 's-retry': { cwd: ws } } }) };
    await settle(rt2, SettingsTab, props);
    await flushSettings();

    // Fail saving output=one_pager, another tab updates pace=fast, then click Retry -> both pace=fast and output=one_pager persist
    failPostCount = 1;
    let tree = expandTree(await settle(rt2, SettingsTab, props));
    findAll(tree, (n) => n.type === 'button' && n.props?.['data-field'] === 'output' && n.props?.['data-value'] === 'one_pager')[0].props.onClick();
    await flushSettings();
    tree = expandTree(await settle(rt2, SettingsTab, props));
    writeRunSettings(ws, { pace: 'fast' });
    const retryBtn = findAll(tree, (n) => n.type === 'button' && n.kids?.some((k) => String(k).includes('Retry')))[0];
    assert.ok(retryBtn, 'failed save renders retry button');
    retryBtn.props.onClick();
    await flushSettings();
    const afterRetry = readRunSettingsResult(ws).settings;
    assert.equal(afterRetry.pace, 'fast', 'cross-tab pace=fast survives failedPatch retry');
    assert.equal(afterRetry.output, 'one_pager', 'retried failedPatch applies');

    // Overlapping writeChain: write #1 (output=brief) succeeds while #2 (output=board_memo) is queued & fails -> rolls back to #1 ('brief'), not 'one_pager'
    holdFirst = true;
    tree = expandTree(await settle(rt2, SettingsTab, props));
    findAll(tree, (n) => n.type === 'button' && n.props?.['data-field'] === 'output' && n.props?.['data-value'] === 'brief')[0].props.onClick();
    failPostCount = 1;
    findAll(tree, (n) => n.type === 'button' && n.props?.['data-field'] === 'output' && n.props?.['data-value'] === 'board_memo')[0].props.onClick();
    await flushSettings();
    if (releaseFirst) releaseFirst();
    await flushSettings();
    tree = expandTree(await settle(rt2, SettingsTab, props));
    const briefAfterOverlap = findAll(tree, (n) => n.type === 'button' && n.props?.['data-field'] === 'output' && n.props?.['data-value'] === 'brief')[0];
    assert.equal(briefAfterOverlap.props['aria-checked'], true, 'failed queued write #2 rolls back to succeeded write #1 instead of pre-#1 persisted state');

    // Subsequent updateSettings clears saveError & failedPatch
    let snapshot;
    const { subscribeSettings } = await import('../../packages/bizsim-pack/src/client/settings.mjs');
    const unsub = subscribeSettings(ws, (next) => { snapshot = next; });
    assert.ok(snapshot.saveError && snapshot.failedPatch);
    updateSettings(ws, { ...snapshot.persisted });
    assert.equal(snapshot.saveError, null);
    assert.equal(snapshot.failedPatch, null);
    unsub();
  } finally {
    rt2.dispose();
    resetSettings();
  }

  // 3. Cross-tab sync listeners (focus/storage/visibilitychange), suppression during custom draft, and cleanup + hydrated choosePace
  writeRunSettings(ws, { pace: 'auto', pace_text: '' });
  const listeners = { win: {}, doc: {} };
  const storageWrites = [];
  globalThis.window = {
    innerWidth: 800,
    localStorage: { setItem: (k, v) => storageWrites.push([k, v]) },
    addEventListener: (ev, fn) => { (listeners.win[ev] = listeners.win[ev] || []).push(fn); },
    removeEventListener: (ev, fn) => { listeners.win[ev] = (listeners.win[ev] || []).filter((f) => f !== fn); },
  };
  globalThis.document = {
    hidden: false,
    addEventListener: (ev, fn) => { (listeners.doc[ev] = listeners.doc[ev] || []).push(fn); },
    removeEventListener: (ev, fn) => { listeners.doc[ev] = (listeners.doc[ev] || []).filter((f) => f !== fn); },
  };
  const rt3 = hooksRuntime();
  try {
    let gets = 0;
    globalThis.fetch = async (url, init) => {
      if (String(url).includes('bizsim/run-settings') && init?.method === 'POST') {
        const body = JSON.parse(init.body);
        return { ok: true, status: 200, json: async () => ({ settings: writeRunSettings(body.workspace, body.settings) }) };
      }
      gets += 1;
      return { ok: true, status: 200, json: async () => ({ settings: readRunSettingsResult(ws).settings }) };
    };
    createClient(rt3.React, null);
    const props = { t: tEn, sessionId: 's-sync', useSessions: (fn) => fn({ byId: { 's-sync': { cwd: ws } } }) };
    await settle(rt3, SettingsTab, props);
    await flushSettings();
    assert.ok((listeners.win.focus || []).length === 1 && (listeners.win.storage || []).length === 1);

    // Other tab changes evidence=public_research; storage event triggers refresh
    writeRunSettings(ws, { evidence: 'public_research' });
    const getsBefore = gets;
    listeners.win.storage[0]({ key: 'bizsim:run-settings:' + ws });
    await flushSettings();
    assert.equal(gets, getsBefore + 1, 'storage event refreshes clean cache');
    let syncedTree = expandTree(await settle(rt3, SettingsTab, props));
    assert.equal(findAll(syncedTree, (n) => n.type === 'button' && n.props?.['data-field'] === 'evidence' && n.props?.['data-value'] === 'public_research')[0].props['aria-checked'], true);

    // Suppress refresh while editing an empty custom draft
    findAll(syncedTree, (n) => n.type === 'button' && n.props?.['data-field'] === 'pace' && n.props?.['data-value'] === 'custom')[0].props.onClick();
    await settle(rt3, SettingsTab, props);
    listeners.win.focus[0]();
    await flushSettings();
    assert.equal(gets, getsBefore + 1, 'focus refresh suppressed while empty custom draft is active');

    // Blur back to clean state, save emits storage notification, and unmount cleans listeners
    const inp = findAll(expandTree(await settle(rt3, SettingsTab, props)), (n) => n.type === 'input' && n.props?.type === 'text')[0];
    inp.props.onBlur({ target: { value: '' } });
    await flushSettings();
    findAll(expandTree(await settle(rt3, SettingsTab, props)), (n) => n.type === 'button' && n.props?.['data-field'] === 'pace' && n.props?.['data-value'] === 'slow')[0].props.onClick();
    await flushSettings();
    assert.ok(storageWrites.some(([k]) => k === 'bizsim:run-settings:' + ws), 'save broadcasts cross-tab storage ping');

    // Hydrated SettingsEntry.choosePace preserves another tab's evidence change
    writeRunSettings(ws, { evidence: 'named_human' });
    const entryEl = expandTree(await settle(rt3, SettingsEntry, { ...props, locale: () => 'en', open: () => {} }));
    findAll(entryEl, (n) => n.type === 'button' && String(n.props?.className || '').includes('bsim-pace-toggle'))[0].props.onClick();
    const menuTree = expandTree(await settle(rt3, SettingsEntry, { ...props, locale: () => 'en', open: () => {} }));
    const mediumItem = findAll(menuTree, (n) => n.type === 'button' && n.kids?.some((k) => String(k).includes('Standard')))[0];
    mediumItem.props.onClick();
    await flushSettings();
    assert.equal(readRunSettingsResult(ws).settings.evidence, 'named_human', 'hydrated choosePace preserves sibling evidence');
    assert.equal(readRunSettingsResult(ws).settings.pace, 'medium');

    rt3.dispose();
    resetSettings();
    assert.equal(listeners.win.focus.length, 0, 'unmount/reset removes cross-tab listeners');
    assert.equal(listeners.win.storage.length, 0);
    assert.equal(listeners.doc.visibilitychange.length, 0);
  } finally {
    rt3.dispose();
    resetSettings();
    globalThis.fetch = origFetch;
    globalThis.window = origWindow;
    globalThis.document = origDocument;
    fs.rmSync(ws, { recursive: true, force: true });
  }
});

test('headless locale sync writes _run-settings.json without SettingsEntry mounted while SettingsEntry hides on blank sessions', async () => {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-headless-locale-'));
  const routes = new Map();
  registerCockpitRoutes({
    connection: { requestRejection: () => undefined },
    get: () => undefined,
    webServer: { register: (route) => { routes.set(route.path, route.handler); return () => {}; } },
  });
  const settingsHandler = routes.get('/bizsim/run-settings');
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, options = {}) => {
    const method = options.method ?? 'GET';
    const bodyText = options.body ? String(options.body) : '';
    const req = bodyText
      ? Object.assign(Readable.from([bodyText]), { method, url: String(url).startsWith('/') ? String(url) : '/' + String(url) })
      : Object.assign(Readable.from([]), { method, url: String(url).startsWith('/') ? String(url) : '/' + String(url) });
    const out = { status: 0, body: '' };
    await settingsHandler(req, {
      writeHead: (status) => { out.status = status; },
      end: (chunk) => { out.body = chunk ?? ''; },
    });
    return {
      ok: out.status >= 200 && out.status < 300,
      status: out.status,
      json: async () => JSON.parse(out.body || '{}'),
    };
  };
  const rt = hooksRuntime();
  try {
    createClient(rt.React, null);
    let activeLocale = 'en';
    const localeListeners = [];
    const sessListeners = [];
    const disposers = [];
    const ctx = {
      effect: (fn) => {
        const d = fn();
        if (typeof d === 'function') disposers.push(d);
        return d;
      },
      locale: {
        bind: () => (k) => k,
        register: () => () => {},
        getLocale: () => ({ active: activeLocale }),
        subscribe: (fn) => { localeListeners.push(fn); return () => {}; },
      },
      sessions: {
        list: {
          getSnapshot: () => ({ byId: { 's-blank': { id: 's-blank', sessionId: 's-blank', cwd: ws, blank: true } } }),
          subscribe: (fn) => { sessListeners.push(fn); return () => {}; },
        },
      },
      workspaces: {
        list: {
          getSnapshot: () => ({ items: [{ path: ws }] }),
          subscribe: () => () => {},
        },
      },
      slots: { inject: (_n, cb) => cb(), register: () => () => {} },
      sidebarRightTabs: { register: () => () => {} },
      sidebarRight: { openTab: () => {} },
      get: () => undefined,
    };
    const { apply } = await import('../../packages/bizsim-pack/src/client/registration.mjs');
    apply(ctx);
    // Live locale change syncs headlessly without SettingsEntry mounted
    localeListeners.slice().forEach((fn) => fn());
    await flushSettings();
    let persisted = JSON.parse(fs.readFileSync(path.join(ws, 'runs', '_run-settings.json'), 'utf8'));
    assert.equal(persisted.locale, 'en', 'initial locale update must sync headlessly without SettingsEntry mounted');

    activeLocale = 'zh';
    localeListeners.slice().forEach((fn) => fn());
    await flushSettings();
    persisted = JSON.parse(fs.readFileSync(path.join(ws, 'runs', '_run-settings.json'), 'utf8'));
    assert.equal(persisted.locale, 'zh', 'live locale switch must sync headlessly without SettingsEntry mounted');

    // SettingsEntry hides on blank === true sessions, renders on active non-blank sessions
    const blankEntry = rt.render(SettingsEntry, {
      t: (k) => EN[k] ?? k,
      sessionId: 's-blank',
      session: { id: 's-blank', blank: true, cwd: ws },
      locale: () => 'en',
      open: () => {},
    });
    assert.equal(blankEntry, null, 'SettingsEntry must stay hidden on blank sessions');

    const activeEntry = expand(await settle(rt, SettingsEntry, {
      t: (k) => EN[k] ?? k,
      sessionId: 's-active',
      session: { id: 's-active', blank: false, cwd: ws },
      locale: () => 'en',
      open: () => {},
    }));
    assert.ok(activeEntry, 'SettingsEntry must remain visible on pre-H0 active sessions without a bound case');

    // Once a session binds an active BizSim case, SettingsEntry hides because run-settings only affect future H0 runs
    resetStore();
    const bound = storeEntry('session:s-bound-case');
    bound.started = true;
    bound.data = { run: { id: 'case-live', path: `${ws}/runs/case-live` }, readiness: { state: 'not_ready' } };
    const boundEntry = rt.render(SettingsEntry, {
      t: (k) => EN[k] ?? k,
      sessionId: 's-bound-case',
      session: { id: 's-bound-case', blank: false, cwd: ws },
      locale: () => 'en',
      open: () => {},
    });
    assert.equal(boundEntry, null, 'SettingsEntry must hide on case-bound active sessions');
    resetStore();

    // Fault/degrade guard + clean dispose: missing sessions/workspaces or throwing getter never throws
    for (const d of disposers.splice(0)) d();
    resetSettings();
    assert.doesNotThrow(() => mountEnhancements({
      effect: (fn) => {
        const d = fn();
        if (typeof d === 'function') d();
      },
      locale: {
        getLocale: () => { throw new Error('locale getter fail'); },
        subscribe: () => { throw new Error('subscribe fail'); },
      },
      get: () => { throw new Error('service lookup fail'); },
    }, (k) => k));
  } finally {
    rt.dispose();
    resetSettings();
    globalThis.fetch = origFetch;
    fs.rmSync(ws, { recursive: true, force: true });
  }
});

// BUG-618 regression
test('settingsLocalePatch maps DSH 0.2.2 non-Chinese locales (ja/es/fr/de/ru/pt) to en instead of zh', () => {
  const persistedEn = settings({ locale: 'en', pace: 'fast' });
  const persistedZh = settings({ locale: 'zh', pace: 'fast' });

  for (const locale of ['en', 'en-US', 'ja', 'es', 'fr', 'de', 'ru', 'pt']) {
    assert.equal(
      settingsLocalePatch(persistedEn, locale),
      null,
      `locale=${locale} must keep persisted en without overwriting to zh`,
    );
    const patched = settingsLocalePatch(persistedZh, locale);
    assert.equal(patched && patched.locale, 'en', `locale=${locale} must patch zh -> en to match DSH 0.2.2 fallback`);
  }

  for (const zhLocale of ['zh', 'zh-CN', 'zh-TW', '', null, undefined]) {
    assert.equal(
      settingsLocalePatch(persistedZh, zhLocale),
      null,
      `locale=${String(zhLocale)} must stay zh`,
    );
    const patched = settingsLocalePatch(persistedEn, zhLocale);
    assert.equal(patched && patched.locale, 'zh', `locale=${String(zhLocale)} must patch en -> zh`);
  }
});

// BUG-619 regression
test('/pace and SettingsEntry cold-cache quick switch clear stale pace_text and fail loud on error', async () => {
  resetSettings();
  const rt = hooksRuntime();
  const origFetch = globalThis.fetch;
  let disk = settings({ pace: 'custom', pace_text: 'Finish in 2 hours', evidence: 'public_research', output: 'board_memo', locale: 'en' });
  let failNextPost = false;

  globalThis.fetch = async (url, options = {}) => {
    const method = options.method || 'GET';
    const body = options.body ? JSON.parse(options.body) : null;
    if (method === 'GET' && String(url).includes('bizsim/run-settings')) {
      return { ok: true, status: 200, json: async () => ({ settings: { ...disk } }) };
    }
    if (method === 'POST' && String(url).includes('bizsim/run-settings')) {
      if (failNextPost) {
        failNextPost = false;
        return { ok: false, status: 500, json: async () => ({ error: 'disk write failed' }) };
      }
      // Mimic real host writeRunSettings merge semantics: `{ ...recordedSettings, ...input }`.
      disk = settings({ ...disk, ...(body.settings || {}) });
      return { ok: true, status: 200, json: async () => ({ settings: { ...disk } }) };
    }
    return { ok: true, status: 200, json: async () => ({}) };
  };

  try {
    createClient(rt.React, {
      Button: (p) => rt.React.createElement('button', { type: 'button', className: p.className, onClick: p.onClick }, p.children),
      MenuSurface: (p) => rt.React.createElement('div', { className: p.className }, p.children),
    });

    const registered = [];
    const ctx = {
      effect: (fn) => { fn(); },
      inject: (deps, cb) => {
        if (deps.includes('commandUi')) {
          cb({
            effect: (fn) => fn(),
            get: (name) => (name === 'commandUi' ? { register: (cmd) => { registered.push(cmd); return () => {}; } } : null),
          });
        }
      },
      sessions: { list: { getSnapshot: () => ({ byId: { s1: { cwd: WORKSPACE } } }) } },
      get: () => null,
    };
    mountEnhancements(ctx, (k) => EN[k] ?? k);
    const paceCmd = registered.find((c) => c.name === 'pace');
    assert.ok(paceCmd, '/pace command must register');

    resetSettings();
    await paceCmd.ui.onSelect({ id: 'fast' }, { sessionId: 's1', cwd: WORKSPACE });
    await flushSettings();
    assert.equal(disk.pace, 'fast');
    assert.equal(disk.pace_text, '', '/pace on cold cache must clear stale custom pace_text');
    assert.equal(disk.evidence, 'public_research', '/pace on cold cache must preserve evidence');
    assert.equal(disk.output, 'board_memo', '/pace on cold cache must preserve output');
    assert.equal(disk.locale, 'en', '/pace on cold cache must preserve locale');

    failNextPost = true;
    await assert.rejects(
      () => paceCmd.ui.onSelect({ id: 'slow' }, { sessionId: 's1', cwd: WORKSPACE }),
      /disk write failed|save|error|无法|失败/i,
      '/pace must reject when POST /bizsim/run-settings fails',
    );

    resetSettings();
    disk = settings({ pace: 'custom', pace_text: 'Old custom rule', evidence: 'public_research', output: 'board_memo', locale: 'en' });
    let resolveInitialGet;
    const initialGetGate = new Promise((resolve) => { resolveInitialGet = resolve; });
    let getCount = 0;
    const prevFetch = globalThis.fetch;
    globalThis.fetch = async (url, options = {}) => {
      const method = options.method || 'GET';
      if (method === 'GET' && String(url).includes('bizsim/run-settings')) {
        getCount += 1;
        if (getCount === 1) {
          await initialGetGate;
          return { ok: true, status: 200, json: async () => ({ settings: { ...disk } }) };
        }
      }
      return prevFetch(url, options);
    };
    const entryProps = {
      t: (k) => EN[k] ?? k,
      sessionId: 's-cold',
      session: { id: 's-cold', blank: false, cwd: WORKSPACE },
      useSessions: (sel) => sel({ byId: { 's-cold': { cwd: WORKSPACE, blank: false } } }),
      locale: () => 'en',
      open: () => {},
    };
    let tree = expand(rt.render(SettingsEntry, entryProps));
    const toggle = nodes(tree).find((n) => n.type === 'button' && String(n.props?.className || '').includes('bsim-pace-toggle'));
    assert.ok(toggle, 'SettingsEntry pace toggle must render');
    toggle.props.onClick();
    tree = expand(rt.render(SettingsEntry, entryProps));
    const mediumBtn = nodes(tree).find((n) => n.type === 'button' && textOf(n).trim() === EN['settings.pace.medium']);
    assert.ok(mediumBtn, 'medium pace menu item must render');
    mediumBtn.props.onClick();
    resolveInitialGet();
    await flushSettings();
    assert.equal(disk.pace, 'medium');
    assert.equal(disk.pace_text, '', 'SettingsEntry cold-cache switch must clear stale custom pace_text');
    assert.equal(disk.evidence, 'public_research', 'SettingsEntry cold-cache switch must preserve evidence');
    assert.equal(disk.output, 'board_memo', 'SettingsEntry cold-cache switch must preserve output');
    assert.equal(disk.locale, 'en', 'SettingsEntry cold-cache switch must preserve locale');
  } finally {
    rt.dispose();
    resetSettings();
    globalThis.fetch = origFetch;
  }
});

// BUG-620 regression
test('settingsEntryLabel and heroPaceLabel render bare settings entry on no-workspace instead of unread error', () => {
  const tZh = (k) => ZH[k] ?? k;
  const tEn = (k) => EN[k] ?? k;
  const noWs = { loading: false, settings: null, error: 'no-workspace', unavailable: null, saveError: null, localeError: null };

  assert.equal(settingsEntryLabel(tZh, noWs), ZH['settings.entry'], 'settingsEntryLabel must show bare Settings on no-workspace (zh)');
  assert.equal(settingsEntryLabel(tEn, noWs), EN['settings.entry'], 'settingsEntryLabel must show bare Settings on no-workspace (en)');
  assert.equal(heroPaceLabel(tZh, noWs), ZH['settings.entry'], 'heroPaceLabel must show bare Settings on no-workspace (zh)');
  assert.equal(heroPaceLabel(tEn, noWs), EN['settings.entry'], 'heroPaceLabel must show bare Settings on no-workspace (en)');

  const realErr = { loading: false, settings: null, error: 'HTTP 500', unavailable: null, saveError: null, localeError: null };
  assert.equal(settingsEntryLabel(tZh, realErr), ZH['settings.entryUnread']);
  assert.equal(heroPaceLabel(tZh, realErr), ZH['settings.entryUnread']);

  const unavail = { loading: false, settings: null, error: null, unavailable: 'dsh-default-workspace', saveError: null, localeError: null };
  assert.equal(settingsEntryLabel(tZh, unavail), ZH['settings.entry']);
  assert.equal(heroPaceLabel(tZh, unavail), ZH['settings.entry']);
});

