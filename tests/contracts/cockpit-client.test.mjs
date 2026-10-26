import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const PACKAGE = path.resolve('packages/bizsim-pack/package.json');
const BUNDLE = path.resolve('packages/bizsim-pack/src/client/client.js');

function textOf(node) {
  if (node === null || node === undefined) return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  return (node.kids ?? []).map(textOf).join('');
}

function loadBundle() {
  const source = fs.readFileSync(BUNDLE, 'utf8');
  let exported;
  const fakeWindow = {
    __ModuleLoader__: {
      load: ({ factory }) => {
        exported = factory((id) => {
          assert.equal(id, 'react');
          return { createElement: (type, props, ...kids) => ({ type, props: props ?? {}, kids }) };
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
  assert.ok(pkg.dsh.client.inject.includes('@deepseek-ai/dsh-api-workspace-controller'));
  assert.ok(pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-workspace'));
});

test('the client bundle registers the sidebar tab and the Decision view', () => {
  const exported = loadBundle();
  assert.deepEqual(exported.inject, ['slots', 'sessions', 'sidebarRightTabs', 'locale', 'workspaces']);
  const source = fs.readFileSync(BUNDLE, 'utf8');
  assert.doesNotMatch(source, /Open full case|uiConversation|activate\(/, 'the sidebar must not promise a view selection it cannot perform');
  const types = [];
  const registrations = [];
  let dictionaries = null;
  let active = 'zh';
  const ctx = {
    effect: (fn) => fn(),
    locale: {
      bind: () => (key) => (dictionaries && dictionaries[active] ? dictionaries[active][key] : key),
      register: (_namespace, registered) => { dictionaries = registered; return () => {}; },
    },
    sessions: {
      list: { getSnapshot: () => ({ byId: { 'session-1': { cwd: '/tmp/case' } } }) },
      create: () => Promise.resolve('session-1'),
    },
    workspaces: {
      list: {
        getSnapshot: () => ({ items: [], phase: 'ready', state: 'idle', error: null }),
        subscribe: () => () => {},
      },
    },
    get: (name) => name === 'uiWorkspace' ? { openSession: () => {} } : undefined,
    sidebarRightTabs: { register: (definition) => { types.push(definition); return () => {}; } },
    slots: {
      inject: (_name, callback) => callback(),
      register: (options, component) => { registrations.push({ ...options, component }); return () => {}; },
    },
  };
  exported.apply(ctx);
  assert.equal(types.length, 3);
  assert.equal(types[0].id, 'dsh-bizsim-pack');
  assert.equal(types[0].kind, 'bizsim-cockpit');
  assert.equal(types[0].title(''), 'BizSim', 'the product tab keeps the product name in zh');
  assert.equal(types[0].guide[0].title(), 'BizSim Cockpit');
  assert.equal(types[0].guide[0].description(), '决策简报');
  assert.equal(types[1].id, 'dsh-bizsim-cases');
  assert.equal(types[1].kind, 'bizsim-cases');
  assert.equal(types[1].title(''), '案件', 'the Cases tab title must be localized in zh');
  assert.equal(types[1].guide[0].title(), '案件', 'the Cases guide title must be localized in zh');
  assert.equal(types[1].guide[0].description(), '选择案件');
  assert.equal(types[2].id, 'dsh-bizsim-process');
  assert.equal(types[2].kind, 'bizsim-process');
  assert.equal(types[2].title(''), '过程');
  assert.equal(types[2].guide[0].order, 42);
  assert.equal(types[2].guide[0].title(), '推演过程');
  assert.equal(types[2].guide[0].description(), '看这个结论怎么被生产出来');
  assert.equal(dictionaries.zh['view.decision'], '决策');
  assert.equal(dictionaries.en['view.decision'], 'Decision');
  assert.deepEqual(Object.keys(dictionaries.zh).sort(), Object.keys(dictionaries.en).sort());
  assert.equal(dictionaries.zh['brief.final'], 'FINAL');
  assert.equal(dictionaries.zh['view.evidence'], '证据');
  assert.equal(dictionaries.zh['view.recorded'], '已记录');
  assert.equal(dictionaries.en['brief.final'], 'FINAL');
  assert.equal(dictionaries.zh['cases.open'], '打开');
  assert.equal(dictionaries.en['cases.open'], 'Open');
  assert.equal(dictionaries.zh['cases.title'], '案件');
  assert.equal(dictionaries.en['cases.title'], 'Cases');
  assert.equal(dictionaries.zh['phase.intake'], '立项');
  assert.equal(dictionaries.en['phase.intake'], 'Intake');
  assert.deepEqual(registrations.map((entry) => entry.name), [
    'sidebar.brand.mark',
    'sidebar.brand.name',
    'sidebar.right.pane.tab',
    'sidebar.right.pane.tab.title',
    'sidebar.right.pane.tab',
    'sidebar.right.pane.tab.title',
    'sidebar.right.pane.tab',
    'sidebar.right.pane.tab.title',
    'conversation.view',
  ]);
  // npm release hosts register their official brand at priority 0; a same-priority
  // registration is rejected as a duplicate single slot. Shadow it explicitly.
  assert.deepEqual(
    registrations
      .filter((entry) => entry.name === 'sidebar.brand.mark' || entry.name === 'sidebar.brand.name')
      .map((entry) => entry.priority),
    [-1, -1],
  );
  assert.deepEqual(
    registrations.filter((entry) => entry.name === 'sidebar.right.pane.tab').map((entry) => entry.key),
    ['dsh-bizsim-pack', 'dsh-bizsim-cases', 'dsh-bizsim-process'],
  );
  const chipTitles = registrations.filter((entry) => entry.name === 'sidebar.right.pane.tab.title');
  assert.deepEqual(chipTitles.map((entry) => entry.key), ['dsh-bizsim-pack', 'dsh-bizsim-cases', 'dsh-bizsim-process']);
  assert.equal(textOf(chipTitles[0].component()), 'BizSim');
  assert.equal(textOf(chipTitles[1].component()), '案件', 'the live chip title must be localized in zh');
  assert.equal(textOf(chipTitles[2].component()), '过程');
  assert.doesNotMatch(source, /'BizSim Cases'/, 'the Cases title must come from the dictionary, not a literal');
  assert.match(source, /t\('cases\.title'\)/);
  assert.match(source, /t\('tab\.title'\)/);
  assert.match(source, /t\('tab\.guide'\)/);
  assert.match(source, /detail=process/);
  const processHook = source.slice(source.indexOf('function useProcess'), source.indexOf('function useCases'));
  assert.ok(processHook.length > 0, 'the bundle must keep a useProcess hook');
  assert.doesNotMatch(processHook, /POLL_MS|setTimeout|schedule\(/, 'the process detail must not ride the 2s poll');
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
  assert.equal(dictionaries.zh['cases.title'], '案件');
  assert.equal(dictionaries.en['cases.title'], 'Cases');
  // The same registrations under en: the locale is a live function, not a literal.
  types.length = 0;
  registrations.length = 0;
  active = 'en';
  exported.apply(ctx);
  assert.equal(types[1].title(''), 'Cases');
  assert.equal(types[1].guide[0].title(), 'Cases');
  assert.equal(types[0].title(''), 'BizSim');
  assert.equal(types[0].guide[0].title(), 'BizSim Cockpit');
  assert.equal(
    textOf(registrations.find((entry) => entry.name === 'sidebar.right.pane.tab.title' && entry.key === 'dsh-bizsim-cases').component()),
    'Cases',
  );
  assert.equal(
    textOf(registrations.find((entry) => entry.name === 'sidebar.right.pane.tab.title' && entry.key === 'dsh-bizsim-process').component()),
    'Process',
  );
});

test('the cases page opens a lead session through the public services', async () => {
  const exported = loadBundle();
  assert.equal(typeof exported.openCase, 'function');
  const calls = [];
  const opened = [];
  const ctx = {
    sessions: {
      create: (options) => {
        calls.push(options);
        return Promise.resolve('session-new');
      },
    },
    get: (name) => name === 'uiWorkspace' ? { openSession: (sessionId) => { opened.push(sessionId); } } : undefined,
  };
  const sessionId = await exported.openCase(ctx, 'workspace-1');
  assert.equal(sessionId, 'session-new');
  assert.deepEqual(calls, [{ workspaceId: 'workspace-1', agentPreset: 'lead' }]);
  assert.deepEqual(opened, ['session-new']);

  const rejected = [];
  await assert.rejects(
    exported.openCase({
      sessions: { create: () => Promise.reject(new Error('workspace refused')) },
      get: () => ({ openSession: (id) => { rejected.push(id); } }),
    }, 'workspace-2'),
    /workspace refused/,
  );
  assert.deepEqual(rejected, [], 'a refused creation must not open a session');
});

test('the cases page posts only bounded workspace paths and never scans a runs root', () => {
  const source = fs.readFileSync(BUNDLE, 'utf8');
  assert.match(source, /MAX_CASE_PATHS = 50/);
  const fetches = [...source.matchAll(/fetch\('([^']+)'/g)].map((match) => match[1]);
  assert.deepEqual([...new Set(fetches)].sort(), ['/bizsim/cases', '/bizsim/projection?run=']);
  assert.equal((source.match(/method:\s*['"]POST['"]/g) ?? []).length, 1);
  assert.doesNotMatch(source, /method:\s*['"](?:PUT|PATCH|DELETE)['"]/);
  assert.ok(source.includes("body: JSON.stringify({ paths: paths })"));
  assert.match(source, /openSession\(sessionId\)/);
});

test('the bundle has one store, a 2s poll, no hex, no root scan, and no answer path', () => {
  const source = fs.readFileSync(BUNDLE, 'utf8');
  assert.match(source, /POLL_MS = 2000/);
  assert.match(source, /var store = \{\}/);
  assert.doesNotMatch(source, /#[0-9a-f]{3,8}\b/i, 'the client must use ui-primitives tokens, not hex');
  assert.doesNotMatch(source, /\bruns\//, 'the client must not scan a runs root');
  assert.doesNotMatch(source, /ask_user_question/, 'the client must not answer HITL');
  assert.match(source, /name: 'conversation\.view'/);
  assert.match(source, /id: VIEW_ID/);
  assert.doesNotMatch(source, /Open full case|uiConversation|activate\(/);
});
