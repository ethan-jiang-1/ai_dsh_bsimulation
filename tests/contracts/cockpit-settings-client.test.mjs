import test from 'node:test';
import assert from 'node:assert/strict';
import { hooksRuntime, loadBundle, settle, settleAll, stubFetch } from '../helpers/client-hooks.mjs';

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
function boot({ locale = 'zh' } = {}) {
  const runtime = hooksRuntime();
  const exported = loadBundle(runtime.React);
  const registrations = [];
  let dictionaries = null;
  const ctx = {
    effect: (fn) => fn(),
    locale: {
      bind: () => (key) => (dictionaries && dictionaries[locale] ? dictionaries[locale][key] : key),
      register: (_namespace, registered) => {
        dictionaries = registered;
        return () => {};
      },
      getLocale: () => ({ id: locale }),
      subscribe: () => () => {},
    },
    sessions: {
      list: { getSnapshot: () => ({ byId: {} }) },
      create: () => Promise.resolve(SESSION),
    },
    workspaces: {
      list: { getSnapshot: () => ({ items: [], phase: 'ready', state: 'idle', error: null }), subscribe: () => () => {} },
    },
    get: () => undefined,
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
  const tab = registrations.find((registration) => registration.name === 'sidebar.right.pane.tab' && registration.key === 'bizsim-settings');
  return { runtime, exported, entry, tab, dictionaries: () => dictionaries };
}

function sessionProps() {
  return {
    sessionId: SESSION,
    useSessions: (selector) => selector({ byId: { [SESSION]: { cwd: WORKSPACE } } }),
    locale: () => 'zh',
    localeSubscribe: () => () => {},
  };
}

function expand(node) {
  if (node === null || node === undefined || typeof node !== 'object') return node;
  if (Array.isArray(node)) return node.map(expand);
  if (typeof node.type === 'function') return expand(node.type(node.props));
  return { ...node, kids: (node.kids ?? []).map(expand) };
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

function textOf(node) {
  if (node === null || node === undefined) return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  return (node.kids ?? []).map(textOf).join('');
}

function radios(tree, field) {
  return nodes(tree).filter((node) => node.type === 'input' && node.props.name === field);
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

    radios(expand(tree), 'pace')[4].props.onChange();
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
    radios(expand(tree), 'pace')[4].props.onChange();
    tree = await settle(b.runtime, element.type, element.props);
    assert.equal(calls.filter((call) => call.method === 'POST').length, 0);

    // Change evidence while the pace draft is still an empty custom.
    radios(expand(tree), 'evidence')[1].props.onChange();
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
    evidence[4].props.onChange();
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

    radios(expand(tabTree), 'pace')[1].props.onChange();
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
