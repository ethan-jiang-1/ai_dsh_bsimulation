import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const PACKAGE = path.resolve('packages/bizsim-pack/package.json');
const BUNDLE = path.resolve('packages/bizsim-pack/src/client/client.js');

function loadBundle() {
  const source = fs.readFileSync(BUNDLE, 'utf8');
  let exported;
  const fakeWindow = {
    __ModuleLoader__: {
      load: ({ factory }) => {
        exported = factory((id) => {
          assert.equal(id, 'react');
          return {};
        });
      },
    },
  };
  // eslint-disable-next-line no-new-func -- evaluate the browser loader wrapper with a fake global
  new Function('window', source)(fakeWindow);
  return exported;
}

test('the pack declares the client bundle and its package edges', () => {
  const pkg = JSON.parse(fs.readFileSync(PACKAGE, 'utf8'));
  assert.equal(pkg.exports['./client'], './src/client/client.js');
  assert.equal(pkg.dsh.client.platform, 'web');
  assert.ok(pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-sidebar-right'));
  assert.ok(pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-renderer'));
  assert.ok(pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-session'));
  assert.ok(pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-conversation'));
});

test('the client bundle registers the sidebar tab and the Decision view', () => {
  const exported = loadBundle();
  assert.deepEqual(exported.inject, ['slots', 'sessions', 'sidebarRightTabs', 'locale']);
  const source = fs.readFileSync(BUNDLE, 'utf8');
  assert.doesNotMatch(source, /Open full case|uiConversation|activate\(/, 'the sidebar must not promise a view selection it cannot perform');
  const types = [];
  const registrations = [];
  let dictionaries = null;
  const ctx = {
    effect: (fn) => fn(),
    locale: {
      bind: () => (key) => (dictionaries && dictionaries.zh ? dictionaries.zh[key] : key),
      register: (_namespace, registered) => { dictionaries = registered; return () => {}; },
    },
    sessions: {
      list: { getSnapshot: () => ({ byId: { 'session-1': { cwd: '/tmp/case' } } }) },
    },
    sidebarRightTabs: { register: (definition) => { types.push(definition); return () => {}; } },
    slots: {
      inject: (_name, callback) => callback(),
      register: (options) => { registrations.push(options); return () => {}; },
    },
  };
  exported.apply(ctx);
  assert.equal(types.length, 1);
  assert.equal(types[0].id, 'dsh-bizsim-pack');
  assert.equal(types[0].kind, 'bizsim-cockpit');
  assert.equal(types[0].title(''), 'BizSim');
  assert.equal(types[0].guide[0].title(), 'BizSim Cockpit');
  assert.equal(types[0].guide[0].description(), '决策简报');
  assert.equal(dictionaries.zh['view.decision'], '决策');
  assert.equal(dictionaries.en['view.decision'], 'Decision');
  assert.deepEqual(Object.keys(dictionaries.zh).sort(), Object.keys(dictionaries.en).sort());
  assert.equal(dictionaries.zh['brief.final'], 'FINAL');
  assert.equal(dictionaries.zh['view.evidence'], '证据');
  assert.equal(dictionaries.zh['view.recorded'], '已记录');
  assert.equal(dictionaries.en['brief.final'], 'FINAL');
  assert.deepEqual(registrations.map((entry) => entry.name), [
    'sidebar.brand.mark',
    'sidebar.brand.name',
    'sidebar.right.pane.tab',
    'sidebar.right.pane.tab.title',
    'conversation.view',
  ]);
  assert.match(source, /currentColor/);
  assert.doesNotMatch(source, /document\.title/);
  const view = registrations.find((entry) => entry.name === 'conversation.view');
  assert.equal(view.id, 'bizsim-decision');
  assert.equal(view.order, 20);
  assert.equal(view.locale, 'bizsim');
  assert.equal(view.label(), '决策');
  const injected = view.inject('session-1');
  assert.equal(injected.cwd, '/tmp/case');
  assert.equal(typeof injected.t, 'function');
});

test('the bundle has one store, a 2s poll, no hex, no root scan, and no answer path', () => {
  const source = fs.readFileSync(BUNDLE, 'utf8');
  assert.match(source, /POLL_MS = 2000/);
  assert.match(source, /var store = \{\}/);
  assert.doesNotMatch(source, /#[0-9a-f]{3,8}\b/i, 'the client must use ui-primitives tokens, not hex');
  assert.doesNotMatch(source, /\bruns\//, 'the client must not scan a runs root');
  assert.doesNotMatch(source, /method:\s*['"]POST/, 'the client must not write');
  assert.doesNotMatch(source, /ask_user_question/, 'the client must not answer HITL');
  assert.match(source, /name: 'conversation\.view'/);
  assert.match(source, /id: VIEW_ID/);
  assert.doesNotMatch(source, /Open full case|uiConversation|activate\(/);
});
