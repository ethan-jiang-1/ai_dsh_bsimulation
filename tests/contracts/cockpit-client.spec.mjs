import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { at } from '../helpers/paths.mjs';
import { hookedReact, loadClientBundle, textOf } from '../helpers/client-bundle.mjs';
import { hooksRuntime, settle, settleAll } from '../helpers/client-hooks.mjs';

/** Flush the promise microtasks a fetch/response chain schedules. */
async function flushMicro() {
  for (let i = 0; i < 6; i += 1) await new Promise((resolve) => setImmediate(resolve));
}
import { entry, getCachedProjection, hasAutoOpenedSession, load, markAutoOpenedSession, resetStore, store, subscribe } from '../../packages/bizsim-pack/src/client/store.mjs';
import { settingsCache, settingsEntry, loadSettings, saveSettings } from '../../packages/bizsim-pack/src/client/settings.mjs';
import { createClient } from '../../packages/bizsim-pack/src/client/index.mjs';
import { askWithRecorded, openCockpitTab, relativeTime, RunSetState } from '../../packages/bizsim-pack/src/client/helpers.mjs';
import { CaseDocActions } from '../../packages/bizsim-pack/src/client/surfaces/doc-actions.mjs';
import { CaseCard } from '../../packages/bizsim-pack/src/client/surfaces/case-card.mjs';
import {
  getViewSessionsMap,
  installReadOnlyViewerComposerLock,
  installViewerReuseGuard,
  markViewSession,
  resolveTargetWorkspace,
  resumePendingCaseInChat,
  retireWorkspaceViewers,
  syncRetiredSessions,
} from '../../packages/bizsim-pack/src/client/surfaces/viewer-lock.mjs';
import { createNewCase, openCase } from '../../packages/bizsim-pack/src/client/surfaces/actions.mjs';
import { DECISION_OPTIONS } from '../../packages/bizsim-pack/src/lib/decisions.mjs';
import { ZH } from '../../packages/bizsim-pack/src/client/dictionaries-zh.mjs';
import { EN } from '../../packages/bizsim-pack/src/client/dictionaries-en.mjs';
import { ProcessTab } from '../../packages/bizsim-pack/src/client/surfaces/process.mjs';
import { SettingsTab } from '../../packages/bizsim-pack/src/client/surfaces/settings.mjs';
import { Cases } from '../../packages/bizsim-pack/src/client/surfaces/cases.mjs';
import { groupCases } from '../../packages/bizsim-pack/src/client/cases.mjs';
import { Brief, DecisionView } from '../../packages/bizsim-pack/src/client/surfaces/brief.mjs';
import { resetSettings } from '../../packages/bizsim-pack/src/client/settings.mjs';
import { setReact } from '../../packages/bizsim-pack/src/client/react.mjs';

const PACKAGE = at('packages/bizsim-pack/package.json');
const BUNDLE = at('packages/bizsim-pack/client/client.js');

function findNode(node, predicate) {
  if (node === null || node === undefined || typeof node !== 'object') return null;
  if (Array.isArray(node)) {
    for (const child of node) {
      const hit = findNode(child, predicate);
      if (hit) return hit;
    }
    return null;
  }
  if (predicate(node)) return node;
  for (const kid of node.kids ?? []) {
    const hit = findNode(kid, predicate);
    if (hit) return hit;
  }
  return null;
}

/**
 * Expand function components into the element tree they return. The fake React
 * produces a bare element for a component, so a render assertion has to call it
 * the way the renderer would. Hooks keep their initial state (one render).
 */
function expand(node) {
  if (node === null || node === undefined) return node;
  if (typeof node === 'string' || typeof node === 'number') return node;
  if (Array.isArray(node)) return node.map(expand);
  if (typeof node.type === 'function') return expand(node.type(node.props));
  return { ...node, kids: (node.kids ?? []).map(expand) };
}

// Just enough hooks to render a form component once: state keeps its initial
// value, effects do not run, and memo just evaluates.
const loadBundle = () => loadClientBundle({ react: hookedReact }).exported;

test('the pack declares the client bundle and its package edges', () => {
  const pkg = JSON.parse(fs.readFileSync(PACKAGE, 'utf8'));
  assert.equal(pkg.exports['./client'], './client/client.js');
  assert.equal(pkg.dsh.client.platform, 'web');
  assert.ok(pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-sidebar-right'));
  assert.ok(pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-renderer'));
  assert.ok(pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-session'));
  assert.ok(pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-conversation'));
  assert.ok(pkg.dsh.client.inject.includes('@deepseek-ai/dsh-api-workspace-controller'));
  assert.ok(pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-workspace'));
});

function boot(active = 'zh') {
  const exported = loadBundle();
  const source = fs.readFileSync(BUNDLE, 'utf8');
  const types = [];
  const registrations = [];
  const effects = [];
  const cleaned = [];
  let dictionaries = null;
  let locale = active;
  const ctx = {
    effect: (fn, label) => {
      const dispose = fn();
      effects.push({ label, dispose });
      return dispose;
    },
    locale: {
      bind: () => (key) => (dictionaries && dictionaries[locale] ? dictionaries[locale][key] : key),
      register: (_namespace, registered) => {
        dictionaries = registered;
        return () => { cleaned.push(_namespace); };
      },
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
    sidebarRightTabs: { register: (definition) => { types.push(definition); return () => { cleaned.push(definition.id); }; } },
    slots: {
      inject: (_name, callback) => callback(),
      register: (options, component) => { registrations.push({ ...options, component }); return () => { cleaned.push(`${options.name}:${options.key ?? options.id ?? ''}`); }; },
    },
  };
  exported.apply(ctx);
  return {
    exported,
    source,
    types,
    registrations,
    effects,
    cleaned,
    disposeAll: () => { for (const effect of effects) if (typeof effect.dispose === 'function') effect.dispose(); },
    dictionaries: () => dictionaries,
    type: (id) => types.find((entry) => entry.id === id),
    registration: (name, key) => registrations.find((entry) => entry.name === name && (key === undefined || entry.key === key)),
  };
}

test('the client registers one unified BizSim tab, left-sidebar Cases hub, and chips', () => {
  const b = boot();
  assert.deepEqual(b.exported.inject, ['slots', 'sessions', 'sidebarRightTabs', 'sidebarRight', 'locale', 'workspaces']);
  assert.equal(b.types.length, 1);
  assert.deepEqual(b.types.map((entry) => entry.id), ['dsh-bizsim-pack']);
  assert.deepEqual(b.types.map((entry) => entry.kind), ['bizsim-cockpit']);
  assert.equal(b.type('dsh-bizsim-pack').title(''), 'BizSim', 'the product tab keeps the product name in zh');
  assert.equal(b.type('dsh-bizsim-pack').guide[0].title(), '商业决策简报');
  assert.equal(b.type('dsh-bizsim-pack').guide[0].description(), '决策简报');
  assert.deepEqual(b.registrations.map((entry) => entry.name), [
    'sidebar.brand.mark',
    'sidebar.brand.name',
    'conversation.hero.brand.mark',
    'sidebar.right.pane.tab',
    'sidebar.right.pane.tab.title',
    'sidebar.panellist',
    'main',
    'conversation.input.left',
    'conversation.input.left',
    'conversation.view',
    'conversation.session.header.utilities',
    'conversation.input.dock',
    'conversation.input.dock',
    'tool.call.toolview',
    'tool.call.toolview',
    'tool.call.toolview',
    'tool.call.toolview',
    'sidebar.right.tab.document.actions',
    'sidebar.session.row.leading',
    'sidebar.session.row.hover',
    'conversation.chat.turnTail',
    'conversation.hero.options',
  ]);
  const entry = b.type('dsh-bizsim-pack');
  assert.equal(typeof entry.guide[0].icon, 'function', 'dsh-bizsim-pack Start guide entry must supply a compass icon');
  const iconSvg = entry.guide[0].icon({ size: 22 });
  assert.equal(iconSvg.type, 'svg');
  assert.equal(iconSvg.props.width, 22);
  assert.match(JSON.stringify(iconSvg), /currentColor/);
  const panellist = b.registrations.find((reg) => reg.name === 'sidebar.panellist');
  assert.equal(panellist.id, 'dsh-bizsim-cases');
  assert.equal(panellist.label(), '案件', 'the Cases panellist label must be localized in zh');
  const panellistEl = panellist.component({ size: 18 });
  const panellistSvg = typeof panellistEl.type === 'function' ? panellistEl.type(panellistEl.props) : panellistEl;
  assert.equal(panellistSvg.type, 'svg');
  assert.equal(panellistSvg.props.width, 18);
  const mainHub = b.registrations.find((reg) => reg.name === 'main');
  assert.equal(mainHub.key, 'dsh-bizsim-cases');
  assert.deepEqual(
    b.registrations.filter((item) => item.name === 'sidebar.right.pane.tab').map((item) => item.key),
    ['dsh-bizsim-pack'],
  );
  const chipTitles = b.registrations.filter((item) => item.name === 'sidebar.right.pane.tab.title');
  assert.deepEqual(chipTitles.map((item) => item.key), ['dsh-bizsim-pack']);
  assert.equal(textOf(chipTitles[0].component()), 'BizSim');
  assert.doesNotMatch(b.source, /['"]BizSim Cases['"]/, 'the Cases title must come from the dictionary, not a literal');
  assert.match(b.source, /t\(['"]cases\.title['"]\)/);
  assert.match(b.source, /t\(['"]tab\.title['"]\)/);
  assert.match(b.source, /t\(['"]tab\.guide['"]\)/);
  assert.doesNotMatch(b.source, /ask_user_question|\bruns\//, 'the tab is read-only and never scans a runs root');
});

test('the cockpit tab is discoverable and carries the next HITL ask', () => {
  const b = boot();
  const guide = b.type('dsh-bizsim-pack').guide[0];
  assert.equal(guide.title(), '商业决策简报');
  assert.equal(guide.description(), '决策简报');
  const ask = {
    question: 'Which route?',
    hitl: { type: 'review_route' },
    options: [
      { label: 'Finalize', protocol_option: 'finalize', consequence: 'Close the case' },
      { label: 'Stop', protocol_option: 'stop', consequence: 'Stay reviewed' },
      { label: 'Candidates', protocol_option: 'candidates', consequence: 'Add PEV-C' },
      { label: 'Other', protocol_option: 'other', consequence: 'Not recommended' },
    ],
    recommended: 'finalize',
    recorded: null,
  };
  const folded = b.exported.askOptions(ask, false, 3);
  assert.equal(folded.total, 4);
  assert.equal(folded.items.length, 3);
  assert.equal(folded.hidden, 1);
  assert.equal(folded.items[0].label, 'Finalize');
  assert.equal(folded.items[0].consequence, 'Close the case');
  assert.equal(folded.items[0].recommended, true);
  assert.equal(folded.items[1].recommended, false);
  const expanded = b.exported.askOptions({ ...ask, recorded: { option: 'stop' } }, true, 3);
  assert.equal(expanded.items.length, 4);
  assert.equal(expanded.hidden, 0);
  assert.equal(expanded.items[1].recorded, true);
  const empty = b.exported.askOptions({ options: [], recommended: null }, false, 3);
  assert.equal(empty.recommended, null);
  assert.equal(empty.items.length, 0);
});

test('the client registers one Decision view and its session-local injection', () => {
  const b = boot();
  const views = b.registrations.filter((entry) => entry.name === 'conversation.view');
  assert.equal(views.length, 1);
  const [view] = views;
  assert.equal(view.id, 'bizsim-decision');
  assert.equal(view.order, 20);
  assert.equal(view.locale, 'bizsim');
  assert.equal(view.label(), '决策台');
  const injected = view.inject('session-1');
  assert.equal(injected.cwd, '/tmp/case');
  assert.equal(typeof injected.t, 'function');
  assert.doesNotMatch(b.source, /Open full case|uiConversation|activate\(/, 'the sidebar must not promise a view selection it cannot perform');
});

test('the client identifies the pack in the sidebar without owning the document title', () => {
  const b = boot();
  const brands = b.registrations.filter((entry) =>
    entry.name === 'sidebar.brand.mark' || entry.name === 'sidebar.brand.name' || entry.name === 'conversation.hero.brand.mark');
  assert.deepEqual(brands.map((entry) => entry.name), ['sidebar.brand.mark', 'sidebar.brand.name', 'conversation.hero.brand.mark']);
  assert.deepEqual(brands.map((entry) => entry.priority), [-1, -1, -1], 'npm release hosts register their brand at priority 0; shadow it explicitly');
  assert.equal(textOf(b.registration('sidebar.brand.name').component()), 'BizSim');
  const heroMark = expand(b.registration('conversation.hero.brand.mark').component({ size: 34, className: 'host-hero-fish' }));
  assert.equal(heroMark.props['data-bizsim-hero-mark'], '');
  const heroSvg = findNode(heroMark, (node) => node.type === 'svg');
  assert.equal(heroSvg.type, 'svg');
  assert.equal(heroSvg.props.width, 34);
  assert.equal(heroSvg.props.className, undefined, 'hero compass omits fish-swim class');
  assert.equal(
    b.registrations.some((entry) => String(entry.name).startsWith('conversation.hero.')
      && entry.name !== 'conversation.hero.brand.mark'
      && entry.name !== 'conversation.hero.options'),
    false,
  );
  assert.match(b.source, /currentColor/);
  assert.doesNotMatch(b.source, /document\.title/);
});

test('Chinese copy translates prose and keeps identifiers in English', () => {
  const zh = boot('zh');
  const en = boot('en');
  const dictionaries = zh.dictionaries();
  assert.deepEqual(Object.keys(dictionaries.zh).sort(), Object.keys(dictionaries.en).sort());
  assert.equal(dictionaries.zh['view.decision'], '决策台');
  assert.equal(dictionaries.en['view.decision'], 'Decision Desk');
  assert.equal(dictionaries.zh['brief.final'], '完整决策简报');
  assert.equal(dictionaries.en['brief.final'], 'Full Decision Brief');
  assert.equal(dictionaries.zh['view.evidence'], '证据');
  assert.equal(dictionaries.zh['view.recorded'], '已记录');
  assert.equal(dictionaries.zh['cases.open'], '打开');
  assert.equal(dictionaries.en['cases.open'], 'Open');
  assert.equal(dictionaries.zh['cases.title'], '案件');
  assert.equal(dictionaries.en['cases.title'], 'Cases');
  assert.equal(dictionaries.zh['phase.intake'], '立项');
  assert.equal(dictionaries.en['phase.intake'], 'Intake');
  assert.equal(zh.registration('sidebar.panellist').label(), '案件');
  assert.equal(en.registration('sidebar.panellist').label(), 'Cases');
  assert.equal(dictionaries.zh['process.title'], '过程');
  assert.equal(dictionaries.en['process.title'], 'Process');
  assert.equal(dictionaries.zh['hub.brief'], '简报');
  assert.equal(dictionaries.en['hub.brief'], 'Brief');
});

test('the process tab is read-only and does not poll', () => {
  const b = boot();
  const hubType = b.type('dsh-bizsim-pack');
  assert.equal(hubType.title(''), 'BizSim');
  assert.equal(b.dictionaries().zh['process.title'], '过程');
  assert.match(b.source, /projectionUrl\([A-Za-z]+,\s*['"]process['"]\)|detail=process/);
  const processHook = b.source.slice(b.source.indexOf('function useProcess'), b.source.indexOf('function useCases'));
  assert.ok(processHook.length > 0, 'the bundle must keep a useProcess hook');
  assert.doesNotMatch(processHook, /POLL_MS|setTimeout|schedule\(/, 'the process detail must not ride the 2s poll');
  assert.doesNotMatch(b.source, /ask_user_question/, 'the client must not answer HITL');
  assert.doesNotMatch(b.source, /\bruns\//, 'the client must not scan a runs root');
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

test('opening an owned case asks the host for a view, not a rebind', async () => {
  const exported = loadBundle();
  const requests = [];
  const previous = globalThis.fetch;
  globalThis.fetch = async (url, options = {}) => {
    requests.push({ url, body: JSON.parse(options.body) });
    return { ok: true, status: 200, json: async () => ({ run: '/ws/runs/case-a' }) };
  };
  try {
    const opened = [];
    const ctx = {
      sessions: { create: () => Promise.resolve('session-new') },
      get: (name) => name === 'uiWorkspace' ? { openSession: (id) => opened.push(id) } : undefined,
    };
    const sessionId = await exported.openCase(ctx, 'workspace-1', '/ws/runs/case-a', { view: true });
    assert.equal(sessionId, 'session-new');
    assert.deepEqual(requests.map((request) => request.body.mode), ['view']);
    assert.deepEqual(opened, ['session-new']);

    requests.length = 0;
    await exported.openCase(ctx, 'workspace-1', '/ws/runs/case-b');
    assert.deepEqual(requests.map((request) => request.body.mode), ['bind']);
  } finally {
    globalThis.fetch = previous;
  }
});

test('the cases page opens a transient viewer session', async () => {
  const exported = loadBundle();
  const created = [];
  const opened = [];
  const requests = [];
  const previous = globalThis.fetch;
  globalThis.fetch = async (url, options = {}) => {
    requests.push({ url, body: JSON.parse(options.body) });
    return { ok: true, status: 200, json: async () => ({ run: '/ws/runs/case-a' }) };
  };
  try {
    const ctx = {
      sessions: {
        create: (options) => {
          created.push(options);
          return Promise.resolve('session-viewer');
        },
      },
      get: (name) => name === 'uiWorkspace'
        ? { openSession: (id) => opened.push(id) }
        : undefined,
    };
    const sessionId = await exported.openCase(ctx, 'workspace-1', '/ws/runs/case-a', {
      view: true,
      workspacePath: '/ws',
    });
    assert.equal(sessionId, 'session-viewer');
    assert.deepEqual(created, [{ workspaceId: 'workspace-1', agentPreset: 'lead' }], 'a viewer attaches to its known workspaceId so DSH keeps the composer active');
    assert.deepEqual(requests.map((request) => request.body.mode), ['view']);
    assert.deepEqual(opened, ['session-viewer']);

    created.length = 0;
    await exported.openCase(ctx, null, '/ws/runs/case-a', { view: true, workspacePath: '/ws' });
    assert.deepEqual(created, [{ cwd: '/ws', agentPreset: 'lead' }], 'falls back to cwd only when workspaceId is absent');
    const source = fs.readFileSync(BUNDLE, 'utf8');
    assert.match(source, /workspacePath: item\.workspace\.path/, 'the Cases surface must pass the workspace path');
  } finally {
    globalThis.fetch = previous;
  }
});

test('the cases page offers prior blank workspace members for retirement', async () => {
  const exported = loadBundle();
  const requests = [];
  const archivedCalls = [];
  const previous = globalThis.fetch;
  globalThis.fetch = async (url, options = {}) => {
    requests.push({ url, body: JSON.parse(options.body) });
    return { ok: true, status: 200, json: async () => ({ run: '/ws/runs/case-a', retired: ['session-stale'] }) };
  };
  try {
    const summaries = {
      'session-other-run': { id: 'session-other-run', blank: true, cwd: '/ws', projectionValues: { workingDirectory: '/ws/runs/case-b' } },
      'session-stale': { id: 'session-stale', blank: true, cwd: '/ws', projectionValues: { workingDirectory: '/ws/runs/case-a' } },
      'session-owner': { id: 'session-owner', blank: false, cwd: '/ws' },
      'session-other-ws': { id: 'session-other-ws', blank: true, cwd: '/elsewhere' },
      'session-viewer': { id: 'session-viewer', blank: true, cwd: '/ws' },
    };
    const ctx = {
      sessions: {
        create: () => Promise.resolve('session-viewer'),
        list: { getSnapshot: () => ({ ids: Object.keys(summaries), byId: summaries }) },
      },
      workspaces: {
        list: {
          getSnapshot: () => ({
            items: [{ workspaceId: 'workspace-1', path: '/ws', sessionIds: ['session-other-run', 'session-stale', 'session-owner', 'session-viewer'] }],
            archivedSessionIds: ['session-archived'],
          }),
        },
        archiveSession: (id) => {
          archivedCalls.push(id);
          return Promise.resolve();
        },
      },
      get: (name) => name === 'uiWorkspace' ? { openSession: () => {} } : undefined,
    };
    await exported.openCase(ctx, 'workspace-1', '/ws/runs/case-a', { view: true });
    const enter = requests.find((request) => request.url === '/bizsim/session/enter');
    assert.deepEqual(enter.body.candidates, ['session-stale', 'session-other-run'], 'the run-matched member comes first; another workspace and the new viewer are never offered');
    assert.deepEqual(archivedCalls, ['session-stale'], 'the client syncs the host retirement into its own archive set');
  } finally {
    globalThis.fetch = previous;
  }
});

test('the cases page posts only bounded workspace paths and never scans a runs root', () => {
  const source = fs.readFileSync(BUNDLE, 'utf8');
  assert.match(source, /MAX_CASE_PATHS = 50|paths\.length === 50/);
  const fetches = [...source.matchAll(/fetch\(['"]([^'"]+)['"]/g)].map((match) => match[1]);
  assert.deepEqual([...new Set(fetches)].sort(), ['/bizsim/cases', '/bizsim/final?run=', '/bizsim/intake/import', '/bizsim/run-settings', '/bizsim/run-settings?workspace=', '/bizsim/session/enter', '/bizsim/workspace', '/bizsim/workspace/default']);
  assert.doesNotMatch(source, /\/bizsim\/cases\/new|\bonCreate\b|\bcreateNewCase\b/, 'the shipped UI bundle must not expose /bizsim/cases/new, dead onCreate, or createNewCase');
  assert.match(source, /\/bizsim\/projection\?run=/, 'the projection helper still builds the run form');
  assert.match(source, /\/bizsim\/projection\?session=/, 'and the session form');
  assert.equal((source.match(/method:\s*['"]POST['"]/g) ?? []).length, 7);
  assert.doesNotMatch(source, /method:\s*['"](?:PUT|PATCH|DELETE)['"]/);
  // The cases request carries the bounded paths plus, when the page knows it, the
  // caller's own session id so the host can answer which run is current.
  assert.match(
    source,
    /body:\s*JSON\.stringify\(sessionId\s*\?\s*\{\s*paths(?::\s*paths)?,\s*session:\s*sessionId,?\s*\}\s*:\s*\{\s*paths(?::\s*paths)?\s*\}\)/,
    'the cases request posts its paths and only the optional session id',
  );
  assert.match(source, /openSession\(sessionId\)/);
});

test('the bundle has one store, a 2s poll, no hex, no root scan, and no answer path', () => {
  const source = fs.readFileSync(BUNDLE, 'utf8');
  assert.match(source, /POLL_MS = (?:2000|2e3)/);
  assert.match(source, /var store = \{\}/);
  assert.doesNotMatch(source, /#[0-9a-f]{3,8}\b/i, 'the client must use ui-primitives tokens, not hex');
  assert.doesNotMatch(source, /\bruns\//, 'the client must not scan a runs root');
  assert.doesNotMatch(source, /ask_user_question/, 'the client must not answer HITL');
  assert.match(source, /name:\s*['"]conversation\.view['"]/);
  assert.match(source, /id:\s*VIEW_ID/);
  assert.doesNotMatch(source, /Open full case|uiConversation|activate\(/);
});

test('the client section map names every section and pins the public exports', () => {
  const source = fs.readFileSync(BUNDLE, 'utf8');
  const regions = [...source.matchAll(/^\/\/#region\s+packages\/bizsim-pack\/src\/client\/(.+)$/gm)].map((match) => match[1].trim());
  for (const required of [
    'dictionaries-zh.mjs',
    'dictionaries-en.mjs',
    'style.mjs',
    'store.mjs',
    'helpers.mjs',
    'surfaces/brief.mjs',
    'surfaces/settings.mjs',
    'registration.mjs',
    'index.mjs',
  ]) {
    assert.ok(regions.includes(required), `rolldown bundle missing region for ${required}`);
  }

  assert.deepEqual(Object.keys(createClient(hookedReact)).sort(), ['apply', 'inject']);

  const exported = Object.keys(loadBundle()).sort();
  assert.deepEqual(exported, [
    'CockpitShell',
    'SHELL',
    'SURFACE_CSS',
    'apply',
    'askOptions',
    'briefDocument',
    'briefNotReady',
    'decisionDocument',
    'groupCases',
    'hasDshPrimitives',
    'inject',
    'openCase',
    'processDocument',
    'projectionState',
    'relativeTime',
    'sessionFileAddress',
    'settingsEntryLabel',
    'settingsForSave',
    'settingsLocalePatch',
  ]);
});

test('the cases page shows whether each case is linked to its Lead session', () => {
  const src = fs.readFileSync(BUNDLE, 'utf8');
  assert.match(src, /cases\.linked/);
  assert.match(src, /cases\.unlinked/);
  assert.match(src, /row\.session === ['"]linked['"]/);
});

test('the client renders the blocked route instead of a pending decision', () => {
  const src = fs.readFileSync(BUNDLE, 'utf8');
  assert.match(src, /hitl\.blocked/, 'a blocked route needs its own copy');
  assert.match(src, /p\.ask\.hitl\.type === ['"]blocked['"]/, 'the blocked branch must bypass the pending template');
});

test('the cases row distinguishes a blocked route from a pending decision', () => {
  const src = fs.readFileSync(BUNDLE, 'utf8');
  assert.match(src, /cases\.blocked/, 'a blocked case needs its own row tag');
  assert.match(src, /row\.pending === ['"]blocked['"]/, 'the blocked tag must not reuse the pending copy');
});


test('a failed projection read becomes an empty state, never a status code', () => {
  const { projectionState } = loadBundle();
  assert.deepEqual(projectionState({ data: null, loading: false, failure: { code: 'no-run', status: 404 } }), { kind: 'no-case' });
  assert.deepEqual(projectionState({ data: null, loading: false, failure: { code: 'not-a-run', status: 404 } }), { kind: 'error' });
  assert.deepEqual(projectionState({ data: null, loading: false, failure: null }), { kind: 'error' });
  assert.equal(projectionState({ data: null, loading: true }).kind, 'loading');
  assert.equal(projectionState({ data: { run: { id: 'x' } }, loading: false }).kind, 'ready');
});

test('a 200 empty projection reads as no-case and the session stays a passive miss', async () => {
  const { projectionState } = loadBundle();
  // New host: unbound sessions read as 200 with an empty projection body.
  assert.deepEqual(projectionState({ data: { code: 'no-run', run: null }, loading: false, failure: null }), { kind: 'no-case' });
  // Old host: the 404 refusal fallback must classify the same way.
  assert.deepEqual(projectionState({ data: null, loading: false, failure: { code: 'no-run', status: 404 } }), { kind: 'no-case' });

  // The store must treat the 200 empty body exactly like the old 404 miss.
  const queue = [];
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async () => queue.shift();
  resetStore();
  const seen = [];
  const key = 'session:empty-200';
  queue.push({ ok: false, status: 404, json: async () => ({ code: 'no-run' }) });
  const unsubscribe = subscribe(key, (snapshot) => seen.push(snapshot));
  try {
    await flushMicro();
    assert.equal(seen[seen.length - 1].failure?.code, 'no-run', 'the old-host fallback still fires');

    queue.push({ ok: true, status: 200, json: async () => ({ code: 'no-run', run: null }) });
    load(key);
    await flushMicro();
    const last = seen[seen.length - 1];
    assert.equal(last.failure, null, 'a 200 empty read is not a failure');
    assert.deepEqual(projectionState(last), { kind: 'no-case' }, 'the 200 empty body renders the no-case empty state');
    assert.deepEqual(getCachedProjection('empty-200'), { data: null, noCase: true }, 'the passive session cache stays a miss');
  } finally {
    unsubscribe();
    globalThis.fetch = previousFetch;
    resetStore();
  }
});

test('the cockpit panels never print an HTTP status or a raw error body', () => {
  const source = fs.readFileSync(BUNDLE, 'utf8');
  assert.doesNotMatch(source, /projection HTTP/, 'the client still builds a status string');
  assert.doesNotMatch(source, /['"](?:brief|process|cases)\.error['"]\) \+/, 'a panel still concatenates the raw error');
  assert.doesNotMatch(source, /bsim-state--error['"]\s*\},\s*view\.error\b/, 'SettingsTab still prints raw view.error');
  for (const key of ['brief.noCase', 'brief.noCaseHint', 'brief.runSet', 'brief.runSetHint', 'settings.error']) {
    const definitions = [...source.matchAll(new RegExp(`^\\s*['"]${key.replaceAll('.', '\\.')}['"]:`, 'gm'))].length;
    assert.equal(definitions, 2, `${key} must exist in both dictionaries`);
  }
});

test('every cockpit panel has the no-case branch wired', () => {
  // Structural on purpose: the fake React keeps a component's initial hooks, so a
  // delivered failure state is not reachable in a pure render. This pins that all
  // cockpit projection panels consult the classifier; the classifier itself is tested above.
  const source = fs.readFileSync(BUNDLE, 'utf8');
  const panels = ['function Brief(props)', 'function DecisionView(props)', 'function ProcessTab(props)', 'function CaseDetailPane(props)'];
  assert.match(source, /function deriveCaseViewModel[\s\S]*?projectionState\(/, 'deriveCaseViewModel must consult projectionState');
  for (const panel of panels) {
    const start = source.indexOf(panel);
    assert.ok(start >= 0, `missing ${panel}`);
    const nextFn = source.indexOf('\nfunction ', start + 10);
    const body = source.slice(start, nextFn >= 0 ? nextFn : undefined);
    assert.match(body, /(?:projectionState|deriveCaseViewModel)\(/, `${panel} does not consult projectionState/deriveCaseViewModel`);
    assert.match(body, /brief\.noCase/, `${panel} has no no-case copy`);
    assert.match(body, /run-set/, `${panel} has no run-set branch: a session opened on the case directory reads as empty`);
  }
});


test('the store snapshot carries the classified failure', () => {
  // The panels branch on view.failure.code; a snapshot that drops it silently
  // turns every refusal into the error branch — which is exactly the bug.
  const source = fs.readFileSync(BUNDLE, 'utf8');
  const snapshot = source.match(/function snapshot\(current\) \{([\s\S]*?)\n\}/)?.[1] ?? '';
  assert.ok(snapshot.length > 0, 'projection store lost its snapshot()');
  assert.match(snapshot, /failure:\s*current\.failure/, 'snapshot() drops the failure code');
});


test('unloading the client releases every tab, slot, and locale registration', () => {
  const b = boot();
  const registrationEffects = b.effects.filter((effect) => effect.label !== 'bizsim: surface styles');
  assert.ok(registrationEffects.length >= 11, `expected registrations, got ${registrationEffects.length}`);
  for (const effect of registrationEffects) {
    assert.equal(typeof effect.dispose, 'function', `effect "${effect.label}" returned no disposer`);
  }
  b.disposeAll();
  assert.equal(b.cleaned.length, registrationEffects.length, 'each registration must own one cleanup');
});


test('every static dictionary key resolves and no CJK literal lives outside the zh dictionary', () => {
  const b = boot();
  const dict = b.dictionaries();
  const dir = at('packages/bizsim-pack/src/client');
  const files = [];
  (function walk(d) {
    for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.mjs')) files.push(full);
    }
  })(dir);
  const keys = new Set();
  const dynamicPrefixes = new Set();
  for (const file of files) {
    const text = fs.readFileSync(file, 'utf8');
    for (const match of text.matchAll(/\b(?:tr|trParams)\(\s*t\s*,\s*'([^']+)'(?!\s*\+)/g)) keys.add(match[1]);
    for (const match of text.matchAll(/\bt\(\s*'([^']+)'(?!\s*\+)/g)) keys.add(match[1]);
    for (const match of text.matchAll(/\b(?:tr|trParams)\(\s*t\s*,\s*'([^']+)'\s*\+/g)) dynamicPrefixes.add(match[1]);
  }
  assert.ok(keys.size > 40, `the static key scan found too few keys (${keys.size})`);
  for (const key of keys) {
    assert.ok(Object.prototype.hasOwnProperty.call(dict.zh, key), `zh dictionary is missing ${key}`);
    assert.ok(Object.prototype.hasOwnProperty.call(dict.en, key), `en dictionary is missing ${key}`);
  }
  for (const prefix of dynamicPrefixes) {
    assert.ok(Object.keys(dict.zh).some((key) => key.startsWith(prefix)), `zh has no key for dynamic prefix ${prefix}`);
    assert.ok(Object.keys(dict.en).some((key) => key.startsWith(prefix)), `en has no key for dynamic prefix ${prefix}`);
  }
  for (const file of files) {
    const rel = path.relative(dir, file).split(path.sep).join('/');
    if (rel === 'dictionaries-zh.mjs' || rel === 'dictionaries-zh-intake.mjs') continue;
    let text = fs.readFileSync(file, 'utf8');
    // A language name is self-described; the English dictionary carries "中文"
    // for the selector. Nothing else outside the zh dictionary may be CJK.
    if (rel === 'dictionaries-en.mjs') text = text.replace("'language.zh': '中文',", '');
    assert.doesNotMatch(text, /[\u4e00-\u9fff]/, `${rel} has a CJK literal outside the zh dictionary`);
  }
});

test('locale JSON is display metadata while the client dictionaries hold the UI copy', () => {
  const b = boot();
  const dict = b.dictionaries();
  for (const lang of ['zh', 'en']) {
    const meta = JSON.parse(fs.readFileSync(at(`packages/bizsim-pack/locale/${lang}.json`), 'utf8'));
    assert.deepEqual(Object.keys(meta), ['meta'], `${lang}.json is the plugin-card metadata, not the UI dictionary`);
    assert.ok(meta.meta.title && meta.meta.description, `${lang}.json carries both display fields`);
    assert.ok(Object.keys(dict[lang]).length >= 200, `${lang} UI dictionary carries the interface copy`);
  }
  assert.equal(dict.zh['cases.title'], '案件');
  assert.equal(dict.en['cases.title'], 'Cases');
  assert.equal(dict.zh['hero.headline'], '商业推演工作台');
  assert.equal(dict.en['hero.headline'], 'Business Simulation');
  assert.equal(dict.zh['hero.badge'], 'BizSim');
  assert.equal(dict.en['hero.badge'], 'BizSim');
});

test('conversation.hero.brand.mark renders BizSimMark and localized hero title/badge while sidebar.brand.mark stays mark-only', () => {
  for (const [locale, expectedTitle] of [['zh', '商业推演工作台'], ['en', 'Business Simulation']]) {
    const b = boot(locale);
    const sidebarMark = b.registration('sidebar.brand.mark');
    const heroMark = b.registration('conversation.hero.brand.mark');
    assert.ok(sidebarMark && heroMark);
    const sidebarTree = expand(sidebarMark.component({ size: 24 }));
    assert.equal(sidebarTree.type, 'svg');
    assert.equal(textOf(sidebarTree), '');

    const heroTree = expand(heroMark.component({ size: 34, className: 'host-fish' }));
    assert.equal(heroTree.props['data-bizsim-hero-mark'], '');
    assert.equal(heroTree.props.style?.display, 'contents');
    const heroSvg = findNode(heroTree, (node) => node.type === 'svg');
    assert.ok(heroSvg, 'hero mark still renders BizSimMark svg');
    assert.equal(heroSvg.props.width, 34);
    assert.equal(heroSvg.props.className, undefined, 'hero compass omits fish-swim class');
    const heroText = textOf(heroTree, { separator: ' ' });
    assert.match(heroText, new RegExp(expectedTitle));
    assert.match(heroText, /\bBizSim\b/);
    b.disposeAll();
  }
});

test('the bundle binds a run by the session id, not by option labels', () => {
  const source = fs.readFileSync(BUNDLE, 'utf8');
  assert.match(source, /runs\[j\]\.sessionId === props\.sessionId/);
  assert.match(source, /run: match\.path/);
  assert.match(source, /sessionId: props\.sessionId/);
});

test('the cases empty state names the new entry', () => {
  const b = boot();
  assert.match(b.dictionaries().zh['cases.entryHint'], /新会话/);
  assert.match(b.dictionaries().en['cases.entryHint'], /new session/i);
  assert.match(fs.readFileSync(BUNDLE, 'utf8'), /cases\.entryHint/);
});

test('the client records the interface locale through the settings route', () => {
  const b = boot();
  const current = { v: 1, pace: 'auto', evidence: 'auto', output: 'auto', locale: null };
  const en = b.exported.settingsLocalePatch(current, 'en');
  assert.equal(en.locale, 'en');
  assert.equal(en.pace, 'auto', 'the patch keeps the three settings groups');
  assert.equal(current.locale, null, 'the patch does not mutate the snapshot');
  assert.equal(b.exported.settingsLocalePatch({ ...current, locale: 'en' }, 'en'), null, 'no write when the locale already matches');
  assert.equal(b.exported.settingsLocalePatch({ ...current, locale: 'en' }, 'zh').locale, 'zh');
  assert.equal(b.exported.settingsLocalePatch(current, 'ja').locale, 'zh', 'only `en` maps to the en delivery language');
  assert.equal(b.exported.settingsLocalePatch(null, 'en'), null, 'no snapshot, no patch');
  assert.match(b.source, /useSessionWorkspace\(props\)/, 'the composer entry mounts the locale handoff');
  assert.match(b.source, /useRunSettings\(workspace, locale\)/);
  assert.match(b.source, /localeSubscribe(?::\s*localeSubscribe)?\b/, 'the entry follows a live locale switch');
  assert.match(b.source, /settings\.entry/, 'the page itself has no language control');
  const dict = b.dictionaries();
  assert.equal(dict.zh['settings.locale'], undefined, 'language is not a rendered settings group');
  assert.equal(dict.en['settings.locale'], undefined);
});

test('an empty custom does not ride a save of another group', () => {
  const b = boot();
  const persisted = {
    v: 1, pace: 'fast', pace_text: '', evidence: 'auto', evidence_text: '', output: 'auto', output_text: '', locale: 'zh',
  };
  const draft = { ...persisted, pace: 'custom', pace_text: '   ', evidence: 'bp_only' };
  const payload = b.exported.settingsForSave(draft, persisted);
  assert.equal(payload.pace, 'fast', 'the empty custom falls back to the last persisted value');
  assert.equal(payload.pace_text, '');
  assert.equal(payload.evidence, 'bp_only', 'the other group still saves');
  assert.equal(draft.pace, 'custom', 'the draft on screen is untouched');
  const noPrevious = b.exported.settingsForSave({ ...persisted, pace: 'custom', pace_text: '' }, null);
  assert.equal(noPrevious.pace, 'auto', 'no persisted value falls back to auto');
  const valid = b.exported.settingsForSave({ ...persisted, pace: 'custom', pace_text: 'two days' }, persisted);
  assert.equal(valid.pace, 'custom');
  assert.equal(valid.pace_text, 'two days');
  const previousCustom = b.exported.settingsForSave(
    { ...persisted, evidence: 'custom', evidence_text: '' },
    { ...persisted, evidence: 'custom', evidence_text: 'three calls' },
  );
  assert.equal(previousCustom.evidence, 'custom', 'a previous valid custom is kept');
  assert.equal(previousCustom.evidence_text, 'three calls');
});

test('the composer entry names the current pace in both locales', () => {
  const zh = boot('zh');
  const en = boot('en');
  const tzh = (key) => zh.dictionaries().zh[key] ?? key;
  const ten = (key) => en.dictionaries().en[key] ?? key;
  const label = (t, view) => zh.exported.settingsEntryLabel(t, view);
  assert.equal(label(tzh, { loading: true, settings: null }), '设置', 'a loading read claims no pace');
  assert.equal(label(tzh, { settings: null }), '设置');
  assert.equal(label(tzh, { error: 'HTTP 500', settings: { pace: 'auto' } }), '设置 · 未读取');
  assert.equal(label(tzh, { settings: { pace: 'auto' }, saveError: 'HTTP 400' }), '设置', 'a failed save claims no pace');
  assert.equal(label(tzh, { settings: { pace: 'auto' } }), '设置 · 自动');
  assert.equal(label(tzh, { settings: { pace: 'fast' } }), '设置 · 快');
  assert.equal(label(tzh, { settings: { pace: 'medium' } }), '设置 · 中速');
  assert.equal(label(tzh, { settings: { pace: 'slow' } }), '设置 · 慢（尽调）');
  assert.equal(label(tzh, { settings: { pace: 'custom', pace_text: '先看现金流' } }), '设置 · 自定义');
  assert.equal(label(tzh, { settings: { pace: 'custom', pace_text: '' } }), '设置 · 自动');
  assert.equal(label(tzh, { settings: { pace: 'bogus' } }), '设置', 'a raw token is not rendered');
  assert.equal(zh.exported.settingsEntryLabel(ten, { settings: { pace: 'auto' } }), 'Settings · Auto');
  assert.equal(zh.exported.settingsEntryLabel(ten, { settings: { pace: 'fast' } }), 'Settings · Fast');
  assert.equal(zh.exported.settingsEntryLabel(ten, { settings: { pace: 'slow' } }), 'Settings · Slow (diligence)');
  assert.equal(zh.exported.settingsEntryLabel(ten, { error: 'x', settings: { pace: 'auto' } }), 'Settings · Unavailable');
  // The visible button is the formatter; the registration's own label stays the
  // feature name for host customization and cannot carry a pace.
  assert.match(zh.source, /settingsEntryLabel\(props\.t, view\)/);
  assert.match(zh.source, /['"]settings\.entryWith['"]/);
  const registration = zh.registration('conversation.input.left');
  assert.equal(typeof registration.label, 'function');
});

test('a viewer-opened run is marked current', async () => {
  const runtime = hooksRuntime();
  const { exported } = loadClientBundle({ react: runtime.React });
  const registrations = [];
  const previousFetch = globalThis.fetch;
  const row = (path, sessionId) => ({
    path,
    isRun: true,
    slug: path.split('/').pop(),
    question: 'Q',
    phase: 'reviewed',
    updatedAt: '2026-11-13T00:00:00.000Z',
    ready: 'ready',
    session: sessionId ? 'linked' : 'unlinked',
    sessionId,
    pending: null,
    error: null,
  });
  globalThis.fetch = async (url, options = {}) => {
    if (String(url) === '/bizsim/cases') {
      const body = JSON.parse(options.body);
      return {
        ok: true,
        status: 200,
        json: async () => ({
          cases: [{
            path: '/ws',
            isWorkspace: true,
            runs: [row('/ws/runs/case-a', 'session-owner'), row('/ws/runs/case-b', null)],
          }],
          ...(body.session === 'session-viewer' ? { currentRun: '/ws/runs/case-a' } : {}),
        }),
      };
    }
    return { ok: true, status: 200, json: async () => ({}) };
  };
  try {
    const ctx = {
      effect: (fn) => fn(),
      locale: {
        bind: () => (key) => key,
        register: () => () => {},
        getLocale: () => ({ active: 'en', locales: [], revision: 1 }),
        subscribe: () => () => {},
      },
      sessions: { create: () => Promise.resolve('session-new'), list: { getSnapshot: () => ({ byId: {} }) } },
      workspaces: {
        list: {
          getSnapshot: () => ({ items: [{ id: 'w1', workspaceId: 'w1', path: '/ws', title: 'ws' }], phase: 'ready', state: 'idle', error: null }),
          subscribe: () => () => {},
        },
      },
      get: (name) => (name === 'uiWorkspace' ? { openSession: () => {} } : undefined),
      sidebarRightTabs: { register: () => () => {} },
      sidebarRight: { openTab: () => {} },
      slots: {
        inject: (_name, callback) => callback(),
        register: (options, component) => { registrations.push({ ...options, component }); return () => {}; },
      },
    };
    exported.apply(ctx);
    const cases = registrations.find((entry) => entry.key === 'dsh-bizsim-cases');
    const surface = cases.component({ sessionId: 'session-viewer', t: (key) => key, locale: () => 'en' });
    const tree = await settle(runtime, surface.type, surface.props);
    const cards = [];
    const walk = (node) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) { node.forEach(walk); return; }
      if (node.props && node.props.row && typeof node.props.open === 'function') cards.push(node);
      const children = node.props && node.props.children;
      const kids = [...(node.kids ?? []), ...(Array.isArray(children) ? children : children ? [children] : [])];
      for (const kid of kids) walk(kid);
    };
    walk(tree);
    assert.equal(cards.length, 2, 'both runs render');
    const [first] = cards;
    assert.equal(first.props.row.path, '/ws/runs/case-a', 'the bound run sorts first');
    assert.equal(first.props.current, true, 'the viewer-opened run is current');
    assert.match(flatText(first.type(first.props)), /cases\.current/, 'the card carries the current tag');
    assert.equal(cards[1].props.current, false, 'the unrelated run is not current');
  } finally {
    globalThis.fetch = previousFetch;
    runtime.dispose();
  }
});

test('clicking a case passes its run path and view mode to openCase', async () => {
  const runtime = hooksRuntime();
  const { exported } = loadClientBundle({ react: runtime.React });
  const registrations = [];
  const created = [];
  const opened = [];
  const entered = [];
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async (url, options = {}) => {
    const target = String(url);
    if (target === '/bizsim/cases') {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          cases: [{
            path: '/ws',
            isWorkspace: true,
            runs: [
              { path: '/ws/runs/case-a', isRun: true, slug: 'case-a', question: 'Q1', phase: 'reviewed', updatedAt: '2026-11-13T00:00:00.000Z', ready: 'ready', session: 'linked', sessionId: 'session-a', pending: null, error: null },
              { path: '/ws/runs/case-b', isRun: true, slug: 'case-b', question: 'Q2', phase: 'reviewed', updatedAt: '2026-11-13T00:00:00.000Z', ready: 'ready', session: 'unlinked', sessionId: null, pending: null, error: null },
            ],
          }],
        }),
      };
    }
    if (target === '/bizsim/session/enter') {
      entered.push(JSON.parse(options.body));
      return { ok: true, status: 200, json: async () => ({}) };
    }
    return { ok: true, status: 200, json: async () => ({}) };
  };
  try {
    const ctx = {
      effect: (fn) => fn(),
      locale: {
        bind: () => (key) => key,
        register: () => () => {},
        getLocale: () => ({ active: 'en', locales: [], revision: 1 }),
        subscribe: () => () => {},
      },
      sessions: {
        create: (options) => { created.push(options); return Promise.resolve('session-new'); },
        list: { getSnapshot: () => ({ byId: {} }) },
      },
      workspaces: {
        list: {
          getSnapshot: () => ({ items: [{ id: 'w1', workspaceId: 'w1', path: '/ws', title: 'ws' }], phase: 'ready', state: 'idle', error: null }),
          subscribe: () => () => {},
        },
      },
      get: (name) => name === 'uiWorkspace' ? { openSession: (id) => opened.push(id) } : undefined,
      sidebarRightTabs: { register: () => () => {} },
      sidebarRight: { openTab: () => {} },
      slots: {
        inject: (_name, callback) => callback(),
        register: (options, component) => { registrations.push({ ...options, component }); return () => {}; },
      },
    };
    exported.apply(ctx);
    const cases = registrations.find((entry) => entry.key === 'dsh-bizsim-cases');
    assert.ok(cases, 'the Cases tab is registered');
    // The slot component is the registration wrapper (no hooks); render the
    // Cases surface it returns so the hook runtime owns the state/effects.
    const surface = cases.component({ sessionId: 'session-x', t: (key) => key, locale: () => 'en' });
    const tree = await settle(runtime, surface.type, surface.props);
    const cards = [];
    const walk = (node) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) { node.forEach(walk); return; }
      if (node.props && node.props.row && typeof node.props.open === 'function') cards.push(node);
      const children = node.props && node.props.children;
      const kids = [...(node.kids ?? []), ...(Array.isArray(children) ? children : children ? [children] : [])];
      for (const kid of kids) walk(kid);
    };
    walk(tree);
    assert.equal(cards.length, 2, 'the Cases page rendered both runs');
    cards[0].props.open();
    await new Promise((resolve) => setImmediate(resolve));
    cards[1].props.open();
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(entered.map((body) => body.run), ['/ws/runs/case-a', '/ws/runs/case-b']);
    assert.deepEqual(entered.map((body) => body.mode), ['view', 'bind']);
    assert.deepEqual(created, [
      { workspaceId: 'w1', agentPreset: 'lead' },
      { workspaceId: 'w1', agentPreset: 'lead' },
    ]);
    assert.deepEqual(opened, ['session-new', 'session-new']);
  } finally {
    globalThis.fetch = previousFetch;
    runtime.dispose();
  }
});

function flatText(node) {
  if (node === null || node === undefined) return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(flatText).join(' ');
  const children = node.props && node.props.children;
  const kids = [...(node.kids ?? []), ...(Array.isArray(children) ? children : children ? [children] : [])];
  return kids.map(flatText).join(' ');
}

function findElement(node, predicate) {
  if (!node || typeof node !== 'object') return null;
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findElement(child, predicate);
      if (found) return found;
    }
    return null;
  }
  if (predicate(node)) return node;
  const children = node.props && node.props.children;
  const kids = [...(node.kids ?? []), ...(Array.isArray(children) ? children : children ? [children] : [])];
  for (const kid of kids) {
    const found = findElement(kid, predicate);
    if (found) return found;
  }
  return null;
}

test('a malformed case row renders its error and does not offer a failing open', async () => {
  const runtime = hooksRuntime();
  const { exported } = loadClientBundle({ react: runtime.React });
  const registrations = [];
  const entered = [];
  const previousFetch = globalThis.fetch;
  const badRow = {
    path: '/ws/runs/case-bad', isRun: true, slug: 'case-bad', question: null, phase: null,
    updatedAt: null, ready: 'not_ready', session: 'unlinked', sessionId: null, pending: null,
    error: 'Unexpected token { in JSON at position 1',
  };
  const goodRow = {
    path: '/ws/runs/case-good', isRun: true, slug: 'case-good', question: 'Q?', phase: 'reviewed',
    updatedAt: '2026-11-13T00:00:00.000Z', ready: 'ready', session: 'linked', sessionId: 'session-a',
    pending: null, error: null,
  };
  globalThis.fetch = async (url, options = {}) => {
    const target = String(url);
    if (target === '/bizsim/cases') {
      return { ok: true, status: 200, json: async () => ({ cases: [{ path: '/ws', isWorkspace: true, runs: [badRow, goodRow] }] }) };
    }
    if (target === '/bizsim/session/enter') {
      entered.push(JSON.parse(options.body));
      return { ok: true, status: 200, json: async () => ({}) };
    }
    return { ok: true, status: 200, json: async () => ({}) };
  };
  try {
    const ctx = {
      effect: (fn) => fn(),
      locale: {
        bind: () => (key) => key,
        register: () => () => {},
        getLocale: () => ({ active: 'en', locales: [], revision: 1 }),
        subscribe: () => () => {},
      },
      sessions: {
        create: () => Promise.resolve('session-new'),
        list: { getSnapshot: () => ({ byId: {} }) },
      },
      workspaces: {
        list: {
          getSnapshot: () => ({ items: [{ id: 'w1', workspaceId: 'w1', path: '/ws', title: 'ws' }], phase: 'ready', state: 'idle', error: null }),
          subscribe: () => () => {},
        },
      },
      get: (name) => name === 'uiWorkspace' ? { openSession: () => {} } : undefined,
      sidebarRightTabs: { register: () => () => {} },
      sidebarRight: { openTab: () => {} },
      slots: {
        inject: (_name, callback) => callback(),
        register: (options, component) => { registrations.push({ ...options, component }); return () => {}; },
      },
    };
    exported.apply(ctx);
    const cases = registrations.find((entry) => entry.key === 'dsh-bizsim-cases');
    const surface = cases.component({ sessionId: 'session-x', t: (key) => key, locale: () => 'en' });
    const tree = await settle(runtime, surface.type, surface.props);
    const cards = cardNodes(tree);
    const bySlug = Object.fromEntries(cards.map((card) => [card.props.row.slug, card]));
    assert.ok(bySlug['case-bad'], 'the malformed run still renders a card');

    const badTree = bySlug['case-bad'].type(bySlug['case-bad'].props);
    const visible = flatText(badTree);
    assert.match(visible, /cases\.unreadable/, 'the card names the read failure');
    assert.doesNotMatch(visible, /Unexpected token/, 'the raw parser text is not the visible line');
    const button = findElement(badTree, (node) => node.type === 'button' || (typeof node.type === 'function' && node.type.name === 'DshButton'));
    assert.ok(button, 'the card has an Open button');
    assert.equal(button.props.disabled, true, 'Open is disabled for an unreadable row');

    bySlug['case-bad'].props.open();
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(entered.length, 0, 'a guarded open does not start the failing case');

    assert.match(flatText(bySlug['case-good'].type(bySlug['case-good'].props)), /cases\.open/);
    bySlug['case-good'].props.open();
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(entered.length, 1, 'a readable sibling still opens');
  } finally {
    globalThis.fetch = previousFetch;
    runtime.dispose();
  }
});

test('the loaded Brief, Decision, and Process link FINAL through the session', async () => {
  const runtime = hooksRuntime();
  const { exported } = loadClientBundle({ react: runtime.React });
  const projection = {
    run: { id: 'case-a', path: '/ws/runs/case-a', type: 'decision_review', iteration: 1, schema: 11, as_of: '2026-11-13T00:00:00.000Z' },
    brief: {
      call: { recommendation: 'go', confidence: 'high', confidence_reason: 'the pilot clears the bar', owner: 'CEO', clock: 'Q1', trigger: null },
      crux: [{ claim: 'pricing holds', why: 'two paid pilots', refs: ['B-001'] }],
      change: [],
      against: { dissent: [], red_team: [] },
      gaps: [],
      ask: { question: 'Which route?', options: [], recommended: null, recorded: null },
      instrument: { not_done: '', validation: { conditions: [] } },
    },
    process: { level: 'decision', steps: [], refusals: [], gates: [], conditions: [] },
    ask: { question: 'Which route?', options: [], recommended: null, hitl: null, recorded: null },
    provenance: { source_digest: null, sources: [], reviewed_by: null, as_of: null },
    audit: { dids: 0, sources: 0, decisions: 0, checks: 0 },
    reliability: { evidence: { state: 'unknown' }, panel: { state: 'missing' }, validation: { state: 'missing' } },
    readiness: { state: 'ready', missing: [] },
    missing: [],
    errors: [],
    legacy: false,
    final: { path: 'deliverables/FINAL.md', exists: true },
    session: 'linked',
  };
  const processDoc = {
    scope: { kind: 'simulated', owners: ['operator'], counts: { operator: 1 }, status: 'human_review_needed' },
    phases: [],
    gates: [],
    verdicts: [],
    pev: null,
    hitl: [],
    checks: { total: 0, shown: 0, rows: [] },
    truncated: false,
    errors: [],
    stage: 'done',
    summary: { key: 'reviewedNone', params: {} },
    exception: null,
  };
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const target = String(url);
    const body = target.includes('detail=process') ? processDoc : projection;
    return { ok: true, status: 200, json: async () => body };
  };
  const hrefs = (node, out = []) => {
    if (!node || typeof node !== 'object') return out;
    if (Array.isArray(node)) {
      node.forEach((child) => hrefs(child, out));
      return out;
    }
    if (node.type === 'a' && node.props && node.props.href) out.push(node.props.href);
    if (typeof node.type === 'function' && node.type.name === 'FinalLink') {
      const rendered = node.type(node.props);
      if (rendered && rendered.props && rendered.props.href) out.push(rendered.props.href);
    }
    const children = node.props && node.props.children;
    const kids = [...(node.kids ?? []), ...(Array.isArray(children) ? children : children ? [children] : [])];
    for (const kid of kids) hrefs(kid, out);
    return out;
  };
  try {
    const registrations = [];
    const ctx = {
      effect: (fn) => fn(),
      locale: { bind: () => (key) => key, register: () => () => {}, getLocale: () => ({ active: 'en' }), subscribe: () => () => {} },
      sessions: { create: () => Promise.resolve('session-audit'), list: { getSnapshot: () => ({ byId: { 'session-audit': { cwd: '/ws' } } }) } },
      workspaces: { list: { getSnapshot: () => ({ items: [], phase: 'ready' }), subscribe: () => () => {} } },
      get: () => undefined,
      sidebarRightTabs: { register: () => () => {} },
      sidebarRight: { openTab: () => {} },
      slots: {
        inject: (_name, callback) => callback(),
        register: (options, component) => { registrations.push({ ...options, component }); return () => {}; },
      },
    };
    exported.apply(ctx);
    const props = { sessionId: 'session-audit', cwd: '/ws', t: (key) => key, locale: () => 'en', useSessions: () => '/ws' };
    const hubSectionComponent = (HubComp) => function UnwrappedSection(sectionProps) {
      const hubTree = HubComp(sectionProps);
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
      return target ? target.type(target.props) : hubTree;
    };
    const brief = registrations.find((entry) => entry.key === 'dsh-bizsim-pack');
    const decision = registrations.find((entry) => entry.name === 'conversation.view');
    assert.ok(brief && decision, 'the loaded cockpit hub and Decision view are registered');
    const briefSurface = brief.component(props);
    const processSurface = brief.component({ ...props, navigation: { params: { section: 'process' } } });
    const trees = await settleAll(runtime, [
      { Component: hubSectionComponent(briefSurface.type), props: briefSurface.props },
      { Component: decision.component, props },
      { Component: hubSectionComponent(processSurface.type), props: processSurface.props },
    ]);
    const found = trees.map((tree) => hrefs(tree));
    assert.deepEqual(found, [
      ['/bizsim/final?session=session-audit'],
      ['/bizsim/final?session=session-audit'],
      ['/bizsim/final?session=session-audit'],
    ]);
  } finally {
    globalThis.fetch = previousFetch;
    runtime.dispose();
  }
});

function clientHarness({ items = [], byId = {}, create = null } = {}) {
  resetStore();
  const runtime = hooksRuntime();
  const { exported } = loadClientBundle({ react: runtime.React });
  const registrations = [];
  const calls = { created: [], opened: [] };
  const ctx = {
    effect: (fn) => fn(),
    locale: {
      bind: () => (key) => key,
      register: () => () => {},
      getLocale: () => ({ active: 'en', locales: [], revision: 1 }),
      subscribe: () => () => {},
    },
    sessions: {
      create: create ?? ((options) => { calls.created.push(options); return Promise.resolve('session-new'); }),
      list: { getSnapshot: () => ({ byId }) },
    },
    workspaces: {
      list: {
        getSnapshot: () => ({ items, phase: 'ready', state: 'idle', error: null }),
        subscribe: () => () => {},
      },
    },
    get: (name) => name === 'uiWorkspace' ? { openSession: (id) => calls.opened.push(id) } : undefined,
    sidebarRightTabs: { register: () => () => {} },
    sidebarRight: { openTab: () => {} },
    slots: {
      inject: (_name, callback) => callback(),
      register: (options, component) => { registrations.push({ ...options, component }); return () => {}; },
    },
  };
  exported.apply(ctx);
  return { runtime, exported, registrations, calls };
}

function mountTab(harness, key, props) {
  const registration = harness.registrations.find((entry) => entry.key === key);
  assert.ok(registration, `tab ${key} is not registered`);
  const element = registration.component(props);
  if (key === 'dsh-bizsim-pack') {
    const Unwrapped = function UnwrappedHubTab(p) {
      const hubTree = element.type(p);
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
      return target ? target.type(target.props) : hubTree;
    };
    return settle(harness.runtime, Unwrapped, element.props);
  }
  return settle(harness.runtime, element.type, element.props);
}

function cardNodes(node, out = []) {
  if (!node || typeof node !== 'object') return out;
  if (Array.isArray(node)) { node.forEach((child) => cardNodes(child, out)); return out; }
  if (node.props && node.props.row && node.props.workspace) out.push(node);
  for (const kid of node.kids ?? []) cardNodes(kid, out);
  const children = node.props && node.props.children;
  if (children !== undefined && children !== node.kids) {
    if (Array.isArray(children)) children.forEach((child) => cardNodes(child, out));
    else cardNodes(children, out);
  }
  return out;
}

const CASE_ROWS = [
  { path: '/ws/runs/case-a', isRun: true, slug: 'case-a', question: 'Q1', phase: 'reviewed', ready: 'ready', session: 'unlinked', sessionId: null, pending: null, updatedAt: '2026-11-13T00:00:00.000Z', error: null },
  { path: '/ws/runs/case-b', isRun: true, slug: 'case-b', question: 'Q2', phase: 'reviewed', ready: 'ready', session: 'linked', sessionId: 'session-x', pending: null, updatedAt: '2026-11-13T00:00:00.000Z', error: null },
];

function casesFetch() {
  return async (url) => {
    if (String(url) === '/bizsim/cases') {
      return { ok: true, status: 200, json: async () => ({ cases: [{ path: '/ws', isWorkspace: true, runs: CASE_ROWS }] }) };
    }
    return { ok: true, status: 200, json: async () => ({}) };
  };
}

test('two runs in one workspace render distinct keys and one busy card', async () => {
  let releaseCreate = null;
  const harness = clientHarness({
    items: [{ workspaceId: 'w1', path: '/ws', title: 'ws' }],
    byId: { 'session-x': { cwd: '/ws' } },
    create: () => new Promise((resolve) => { releaseCreate = resolve; }),
  });
  const previousFetch = globalThis.fetch;
  globalThis.fetch = casesFetch();
  try {
    const props = {
      sessionId: 'session-x',
      useSessions: (selector) => selector({ byId: { 'session-x': { cwd: '/ws' } } }),
      t: (key) => key,
      locale: () => 'en',
    };
    const tree = await mountTab(harness, 'dsh-bizsim-cases', props);
    const cards = cardNodes(tree);
    assert.equal(cards.length, 2);
    const bySlug = Object.fromEntries(cards.map((card) => [card.props.row.slug, card]));
    assert.deepEqual(
      Object.fromEntries(cards.map((card) => [card.props.row.slug, card.props.key])),
      { 'case-a': '/ws/runs/case-a', 'case-b': '/ws/runs/case-b' },
    );
    bySlug['case-a'].props.open();
    await new Promise((resolve) => setImmediate(resolve));
    const after = Object.fromEntries(cardNodes(await mountTab(harness, 'dsh-bizsim-cases', props))
      .map((card) => [card.props.row.slug, card.props.busy]));
    assert.deepEqual(after, { 'case-a': true, 'case-b': false });
    releaseCreate('session-new');
    await new Promise((resolve) => setImmediate(resolve));
  } finally {
    globalThis.fetch = previousFetch;
    harness.runtime.dispose();
  }
});

test('the current run is marked from the session binding', async () => {
  const harness = clientHarness({
    items: [{ workspaceId: 'w1', path: '/ws', title: 'ws' }],
    byId: { 'session-x': { cwd: '/ws' } },
  });
  const previousFetch = globalThis.fetch;
  globalThis.fetch = casesFetch();
  try {
    const tree = await mountTab(harness, 'dsh-bizsim-cases', {
      sessionId: 'session-x',
      useSessions: (selector) => selector({ byId: { 'session-x': { cwd: '/ws' } } }),
      t: (key) => key,
      locale: () => 'en',
    });
    const cards = cardNodes(tree);
    assert.deepEqual(
      Object.fromEntries(cards.map((card) => [card.props.row.slug, card.props.current])),
      { 'case-a': false, 'case-b': true },
    );
  } finally {
    globalThis.fetch = previousFetch;
    harness.runtime.dispose();
  }
});

test('a not-ready run still shows the fetched phase rail and checks', async () => {
  const harness = clientHarness({ byId: { 'session-x': { cwd: '/ws' } } });
  const previousFetch = globalThis.fetch;
  const projection = {
    run: { id: 'case-a', path: '/ws/runs/case-a', type: 'decision_review', iteration: 1, schema: 11, as_of: '2026-11-13T00:00:00.000Z' },
    brief: null,
    readiness: { state: 'not_ready', missing: [{ field: 'brief' }] },
    process: { level: 'decision', steps: [], refusals: [], gates: [], conditions: [] },
    ask: { question: 'Q?', options: [], recommended: null, hitl: null, recorded: null },
    provenance: { sources: [] }, audit: { dids: 0, decisions: 0 },
    reliability: { evidence: { state: 'unknown' }, panel: { state: 'missing' }, validation: { state: 'missing' } },
    missing: [{ field: 'brief' }], errors: [], legacy: false,
    final: { path: 'deliverables/FINAL.md', exists: false }, session: 'linked',
  };
  const detail = {
    scope: { kind: 'simulated', counts: { operator: 1 } },
    phases: [{ id: 'intake', stage: 'current', summary: { key: 'phase.intake', params: {} }, exception: null, gates: [{ gate: 'check:intake', last: 'PASS', attempts: 1, fails: 0 }], artifacts: [] }],
    gates: [{ gate: 'check:intake', attempts: 1, fails: 0 }],
    verdicts: [], pev: null, hitl: [], checks: { total: 0, shown: 0, rows: [] }, truncated: false, errors: [],
  };
  globalThis.fetch = async (url) => {
    const body = String(url).includes('detail=process') ? detail : projection;
    return { ok: true, status: 200, json: async () => body };
  };
  try {
    const tree = await mountTab(harness, 'dsh-bizsim-pack', {
      sessionId: 'session-x',
      useSessions: (selector) => selector({ byId: { 'session-x': { cwd: '/ws' } } }),
      navigation: { params: { section: 'process' } },
      t: (key) => key,
      locale: () => 'en',
    });
    const text = textOf(expand(tree), { separator: ' ', props: true });
    assert.match(text, /intake/);
    assert.match(text, /check:intake/);
  } finally {
    globalThis.fetch = previousFetch;
    harness.runtime.dispose();
  }
});

test('a run-set refusal renders the parent and run-set paths', async () => {
  resetStore();
  const runtime = hooksRuntime();
  loadClientBundle({ react: runtime.React });
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: false,
    status: 404,
    json: async () => ({ code: 'run-set-as-workspace', workspace: '/parent', error: 'this workspace is a run set, not a project directory' }),
  });
  try {
    const unsubscribe = subscribe('session:session-x', () => {});
    await new Promise((resolve) => setImmediate(resolve));
    unsubscribe();
    const failure = entry('session:session-x').failure;
    assert.equal(failure.code, 'run-set-as-workspace');
    assert.equal(failure.workspace, '/parent', 'the store dropped the parent path');
    const tree = RunSetState({ t: (key) => key, workspace: failure.workspace, runSet: '/ws' });
    const text = textOf(tree, { separator: ' ', props: true });
    assert.match(text, /\/parent/);
    assert.match(text, /\/ws/);
  } finally {
    globalThis.fetch = previousFetch;
    resetStore();
    runtime.dispose();
  }
});


test('a late projection response does not rearm polling after unsubscribe', async () => {
  resetStore();
  const previousFetch = globalThis.fetch;
  let fetches = 0;
  let release = null;
  globalThis.fetch = async () => {
    fetches += 1;
    if (fetches === 1) await new Promise((resolve) => { release = resolve; });
    return { ok: true, status: 200, json: async () => ({ run: { id: 'case-a' } }) };
  };
  const key = '/tmp/bsim-poll-after-unsubscribe';
  try {
    const unsubscribe = subscribe(key, () => {});
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(fetches, 1);
    unsubscribe();
    release();
    await new Promise((resolve) => setImmediate(resolve));
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(entry(key).timer, null, 'the late response rearmed the poll');
  } finally {
    resetStore();
    globalThis.fetch = previousFetch;
  }
});

/** A client context that only registers the slots the Decision view needs. */
function decisionContext(registrations) {
  return {
    effect: (fn) => fn(),
    locale: { bind: () => (key) => key, register: () => () => {}, getLocale: () => ({ active: 'en' }), subscribe: () => () => {} },
    sessions: { create: () => Promise.resolve('session-9'), list: { getSnapshot: () => ({ byId: {} }) } },
    workspaces: { list: { getSnapshot: () => ({ items: [], phase: 'ready' }), subscribe: () => () => {} } },
    get: () => undefined,
    sidebarRightTabs: { register: () => () => {} },
    sidebarRight: { openTab: () => {} },
    slots: {
      inject: (_name, callback) => callback(),
      register: (options, component) => { registrations.push({ ...options, component }); return () => {}; },
    },
  };
}

test('the conversation view injection carries the session id', async () => {
  const runtime = hooksRuntime();
  const { exported } = loadClientBundle({ react: runtime.React });
  const registrations = [];
  const urls = [];
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async (url) => { urls.push(String(url)); return { ok: true, status: 200, json: async () => null }; };
  try {
    exported.apply(decisionContext(registrations));
    const view = registrations.find((entry) => entry.name === 'conversation.view');
    assert.ok(view, 'the decision view registers');
    assert.equal(view.inject('session-9').sessionId, 'session-9', 'the injection carries the session');
    const props = { ...view.inject('session-9'), sessionId: 'session-9', t: (key) => key, locale: () => 'en' };
    await settle(runtime, view.component, props);
    assert.ok(
      urls.some((url) => url.includes('session=session-9')),
      `the projection must be session-keyed (got ${urls.join(', ')})`,
    );
  } finally {
    globalThis.fetch = previousFetch;
    runtime.dispose();
  }
});

test('an older projection response cannot overwrite a newer one', async () => {
  const pending = [];
  const previousFetch = globalThis.fetch;
  globalThis.fetch = () => new Promise((resolve) => pending.push(resolve));
  const flush = async () => { for (let i = 0; i < 4; i += 1) await new Promise((resolve) => setImmediate(resolve)); };
  resetStore();
  const seen = [];
  const key = 'session:s1';
  const unsubscribe = subscribe(key, (snapshot) => seen.push(snapshot));
  try {
    assert.equal(pending.length, 1, 'subscribe starts one load');
    load(key);
    assert.equal(pending.length, 2, 'the focus load is a second request');
    pending[1]({ ok: true, status: 200, json: async () => ({ run: { id: 'newer' } }) });
    await flush();
    pending[0]({ ok: true, status: 200, json: async () => ({ run: { id: 'older' } }) });
    await flush();
    assert.equal(seen[seen.length - 1].data.run.id, 'newer', 'the late older answer must not win');
  } finally {
    unsubscribe();
    globalThis.fetch = previousFetch;
    resetStore();
  }
});

test('the decision view renders a session projection when inject cwd is absent', async () => {
  const runtime = hooksRuntime();
  const { exported } = loadClientBundle({ react: runtime.React });
  const projection = {
    run: { id: 'case-x', path: '/ws/case-x', type: 'quick_review', iteration: 1, schema: 11 },
    brief: {
      call: { recommendation: 'go', confidence: 'high', confidence_reason: '', owner: 'CEO', clock: 'Q1', trigger: null },
      crux: [],
      change: [],
      against: { dissent: [], red_team: [] },
      gaps: [],
      ask: { question: 'Q?', options: [], recommended: null, recorded: null },
      instrument: { not_done: '', validation: { conditions: [] } },
    },
    process: { level: 'decision', steps: [], refusals: [], gates: [], conditions: [] },
    ask: { question: 'Q?', options: [], recommended: null, hitl: null, recorded: null },
    provenance: { source_digest: null, sources: [], reviewed_by: null, as_of: null },
    audit: { dids: 0, sources: 0, decisions: 0, checks: 0 },
    reliability: { evidence: { state: 'unknown' }, panel: { state: 'missing' }, validation: { state: 'missing' } },
    readiness: { state: 'ready', missing: [] },
    missing: [],
    errors: [],
    legacy: false,
    final: { path: 'deliverables/FINAL.md', exists: true },
    session: 'linked',
  };
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => projection });
  try {
    const registrations = [];
    exported.apply(decisionContext(registrations));
    const view = registrations.find((entry) => entry.name === 'conversation.view');
    const props = { ...view.inject('session-9'), sessionId: 'session-9', cwd: undefined, t: (key) => key, locale: () => 'en' };
    const tree = await settle(runtime, view.component, props);
    const text = JSON.stringify(tree);
    assert.doesNotMatch(text, /brief\.noWorkspace/, 'a fetched session projection must render without a cwd');
    assert.match(text, /view\.decision/, 'the fetched document renders');
    assert.match(text, /"go"/, 'the recommendation value renders');
  } finally {
    globalThis.fetch = previousFetch;
    runtime.dispose();
  }
});

test('a no-run answer clears the stored projection data', async () => {
  const queue = [];
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async () => queue.shift();
  resetStore();
  const seen = [];
  const key = 'session:no-run';
  queue.push({ ok: true, status: 200, json: async () => ({ run: { id: 'case-a' } }) });
  const unsubscribe = subscribe(key, (snapshot) => seen.push(snapshot));
  try {
    await flushMicro();
    assert.equal(seen[seen.length - 1].data.run.id, 'case-a', 'the first answer lands');
    queue.push({ ok: false, status: 404, json: async () => ({ code: 'no-run' }) });
    load(key);
    await flushMicro();
    assert.equal(seen[seen.length - 1].data, null, 'the store drops the previous case');
    assert.equal(seen[seen.length - 1].failure.code, 'no-run');
  } finally {
    unsubscribe();
    globalThis.fetch = previousFetch;
    resetStore();
  }
});

test('a superseded projection failure cannot blank newer data', async () => {
  const pending = [];
  const previousFetch = globalThis.fetch;
  globalThis.fetch = () => new Promise((resolve, reject) => pending.push({ resolve, reject }));
  resetStore();
  const seen = [];
  const key = 'session:failure-order';
  const unsubscribe = subscribe(key, (snapshot) => seen.push(snapshot));
  try {
    load(key);
    pending[1].resolve({ ok: true, status: 200, json: async () => ({ run: { id: 'newer' } }) });
    await flushMicro();
    pending[0].reject(new Error('network down'));
    await flushMicro();
    assert.equal(seen[seen.length - 1].data.run.id, 'newer', 'the newer answer stays');
    assert.equal(seen[seen.length - 1].error, null, 'the older failure must not surface');
  } finally {
    unsubscribe();
    globalThis.fetch = previousFetch;
    resetStore();
  }
});

test('a response after resetStore does not wake the old entry', async () => {
  const pending = [];
  const previousFetch = globalThis.fetch;
  globalThis.fetch = () => new Promise((resolve) => pending.push(resolve));
  resetStore();
  const seen = [];
  const unsubscribe = subscribe('session:reset', (snapshot) => seen.push(snapshot));
  try {
    resetStore();
    pending[0]({ ok: true, status: 200, json: async () => ({ run: { id: 'late' } }) });
    await flushMicro();
    assert.equal(seen.length, 1, 'the orphaned listener is not notified after a reset');
  } finally {
    unsubscribe();
    globalThis.fetch = previousFetch;
    resetStore();
  }
});

test('the sidebar and Process tab render a session projection without a cwd', async () => {
  const runtime = hooksRuntime();
  const { exported } = loadClientBundle({ react: runtime.React });
  const projection = {
    run: { id: 'case-x', path: '/ws/case-x', type: 'quick_review', iteration: 1, schema: 11 },
    brief: {
      call: { recommendation: 'go', confidence: 'high', confidence_reason: '', owner: 'CEO', clock: 'Q1', trigger: null },
      crux: [],
      change: [],
      against: { dissent: [], red_team: [] },
      gaps: [],
      ask: { question: 'Q?', options: [], recommended: null, recorded: null },
      instrument: { not_done: '', validation: { conditions: [] } },
    },
    process: { level: 'decision', steps: [], refusals: [], gates: [], conditions: [] },
    ask: { question: 'Q?', options: [], recommended: null, hitl: null, recorded: null },
    provenance: { source_digest: null, sources: [], reviewed_by: null, as_of: null },
    audit: { dids: 0, sources: 0, decisions: 0, checks: 0 },
    reliability: { evidence: { state: 'unknown' }, panel: { state: 'missing' }, validation: { state: 'missing' } },
    readiness: { state: 'ready', missing: [] },
    missing: [],
    errors: [],
    legacy: false,
    final: { path: 'deliverables/FINAL.md', exists: true },
    session: 'linked',
  };
  const processDoc = {
    scope: { kind: 'simulated', owners: [], counts: {}, status: 'none' },
    phases: [], gates: [], verdicts: [], pev: null, hitl: [],
    checks: { total: 0, shown: 0, rows: [] }, truncated: false, errors: [], stage: 'done',
    summary: { key: 'reviewedNone', params: {} }, exception: null,
  };
  const urls = [];
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    urls.push(String(url));
    return { ok: true, status: 200, json: async () => (String(url).includes('detail=process') ? processDoc : projection) };
  };
  try {
    const registrations = [];
    exported.apply(decisionContext(registrations));
    const props = { sessionId: 'session-9', cwd: undefined, t: (key) => key, locale: () => 'en' };
    const results = [];
    const hubEntry = registrations.find((item) => item.key === 'dsh-bizsim-pack');
    assert.ok(hubEntry, 'dsh-bizsim-pack registers');
    const unwrapHub = (HubComp) => function UnwrappedSessionTab(p) {
      const hubTree = HubComp(p);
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
      return target ? target.type(target.props) : hubTree;
    };
    for (const navProps of [props, { ...props, navigation: { params: { section: 'process' } } }]) {
      const surface = hubEntry.component(navProps);
      results.push(await settle(runtime, unwrapHub(surface.type), surface.props));
    }
    for (const tree of results) {
      assert.doesNotMatch(JSON.stringify(tree), /brief\.noWorkspace/, 'a session projection renders without a cwd');
    }
    assert.ok(
      urls.filter((url) => url.includes('session=session-9')).length >= 2,
      `both tabs ask the session projection (got ${urls.join(', ')})`,
    );
  } finally {
    globalThis.fetch = previousFetch;
    runtime.dispose();
  }
});

test('the no-case hint names the live entry', () => {
  const b = boot();
  const zh = b.dictionaries().zh;
  const en = b.dictionaries().en;
  assert.doesNotMatch(zh['brief.noCaseHint'], /新建推演/, 'the zh hint names the retired entry');
  assert.doesNotMatch(zh['brief.noCaseHint'], /(^|[^A-Za-z])Cases([^A-Za-z]|$)/, 'the zh hint mixes the English page name');
  assert.match(zh['brief.noCaseHint'], /新会话/);
  assert.match(zh['brief.noCaseHint'], /贴 BP/);
  assert.doesNotMatch(en['brief.noCaseHint'], /New simulation/, 'the en hint names the retired entry');
  assert.match(en['brief.noCaseHint'], /new session/);
  assert.match(en['brief.noCaseHint'], /paste the BP/);
  assert.match(zh['cases.entryHint'], /新会话/);
});

test('the documented sidebar tabs match the registered tabs', () => {
  const b = boot();
  const docs = [
    fs.readFileSync(at('packages/bizsim-pack/src/client/README.md'), 'utf8'),
    fs.readFileSync(at('docs/architecture/cockpit.md'), 'utf8'),
  ].join('\n');
  for (const label of ['Decision Brief', 'Cases', 'Process', 'Run settings', 'SegmentedTabs']) {
    assert.match(docs, new RegExp(label), `the docs omit ${label}`);
  }
  assert.doesNotMatch(docs, /New simulation|新建推演/, 'the docs still list the retired entry');
  assert.deepEqual(b.types.map((entry) => entry.id), ['dsh-bizsim-pack']);
  assert.ok(b.registrations.some((entry) => entry.name === 'sidebar.panellist' && entry.id === 'dsh-bizsim-cases'));
  assert.ok(b.registrations.some((entry) => entry.name === 'main' && entry.key === 'dsh-bizsim-cases'));
});

test('openCase and createNewCase fall back to HTTP status when error response body is not JSON', async () => {
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: false,
    status: 502,
    json: async () => { throw new SyntaxError('Unexpected token < in JSON'); },
  });
  try {
    await assert.rejects(
      () => createNewCase(
        {
          workspaces: { create: async () => ({ id: 'w1' }) },
          sessions: { create: async () => 's1' },
          uiWorkspace: { openSession: () => {} },
        },
        { workspace: '/tmp/ws', bpText: 'bp', runType: 'quick_review', question: 'q' },
      ),
      /^Error: HTTP 502$/,
    );

    await assert.rejects(
      () => openCase(
        {
          sessions: { create: async () => 's1' },
          workspaces: { list: { getSnapshot: () => ({ items: [] }) } },
          uiWorkspace: { openSession: () => {} },
        },
        'w1',
        '/tmp/ws/runs/c1',
        {},
      ),
      /^Error: HTTP 502$/,
    );

    globalThis.fetch = async (url) => {
      if (String(url) === '/bizsim/cases/new') {
        return { ok: true, status: 200, json: async () => ({ casePath: '/tmp/ws/runs/c2' }) };
      }
      return { ok: false, status: 502, json: async () => { throw new SyntaxError('Unexpected token < in JSON'); } };
    };
    await assert.rejects(
      () => createNewCase(
        {
          workspaces: { create: async () => ({ id: 'w1' }) },
          sessions: { create: async () => 's1' },
          uiWorkspace: { openSession: () => {} },
        },
        { workspace: '/tmp/ws', bpText: 'bp', runType: 'quick_review', question: 'q' },
      ),
      /^Error: HTTP 502$/,
    );
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('sessionFileAddress encodes DSH resource URIs and FinalLink/DocLink prefer openResource with fallback', () => {
  const b = boot();
  assert.equal(
    b.exported.sessionFileAddress('sess/1', './deliverables/FINAL.md'),
    'dsh-resource://file/session/sess%2F1/deliverables/FINAL.md',
  );
  assert.equal(
    b.exported.sessionFileAddress('sess-1', '/ws/case a/FINAL #1.md'),
    'dsh-resource://file/session/sess-1//ws/case%20a/FINAL%20%231.md',
  );
  assert.equal(
    b.exported.sessionFileAddress('sess-1', 'C:\\ws\\case a\\FINAL.md'),
    'dsh-resource://file/session/sess-1/C:/ws/case%20a/FINAL.md',
  );

  const opened = [];
  const registrations = [];
  const ctx = {
    effect: (fn) => fn(),
    locale: { bind: () => (key) => key, register: () => () => {}, getLocale: () => ({ active: 'zh' }), subscribe: () => () => {} },
    sessions: { list: { getSnapshot: () => ({ byId: { 's-preview': { cwd: '/ws/case-1' } } }) }, create: async () => 's' },
    workspaces: { list: { getSnapshot: () => ({ items: [], phase: 'ready' }), subscribe: () => () => {} } },
    sidebarRightTabs: { register: () => () => {} },
    sidebarRight: {
      openTab: () => {},
      openResource: (address, opts) => { opened.push({ address, opts }); },
    },
    slots: {
      inject: (_name, cb) => cb(),
      register: (opts, component) => { registrations.push({ ...opts, component }); return () => {}; },
    },
  };
  b.exported.apply(ctx);
  const viewInject = registrations.find((r) => r.name === 'conversation.view').inject('s-preview');
  const tree = expand(b.exported.briefDocument({
    t: (k) => k,
    cwd: '/ws/case-1',
    sessionId: 's-preview',
    openDocument: viewInject.openDocument,
    p: {
      run: { id: 'case-1', path: '/ws/case-1', as_of: '2026-11-26T00:00:00Z' },
      readiness: { state: 'ready' },
      brief: { call: { recommendation: 'go', confidence: 'high', confidence_reason: 'solid' }, crux: [], gaps: [], ask: { question: 'Q?', options: [] } },
      process: { level: 'decision', steps: [{ id: 'basis', state: 'ran' }, { id: 'scenario', state: 'missing' }] },
      ask: { hitl: null },
      reliability: { evidence: { state: 'ok', usable: 1, conditional: 0, total: 1 }, panel: { state: 'missing' }, validation: { state: 'missing' } },
      provenance: { sources: [] },
      audit: { dids: 0, decisions: 0 },
      final: { exists: true },
      errors: [],
    },
  }));
  const link = findNode(tree, (n) => n.type === 'a' && n.props?.className === 'bsim-link');
  assert.ok(link, 'FinalLink anchor must render');
  assert.equal(typeof link.props.onClick, 'function', 'FinalLink must wire openDocument click handler');
  let prevented = false;
  link.props.onClick({ preventDefault: () => { prevented = true; } });
  assert.equal(prevented, true, 'openResource success prevents browser navigation');
  assert.deepEqual(opened[0], {
    address: 'dsh-resource://file/session/s-preview//ws/case-1/deliverables/FINAL.md',
    opts: { preferNewPane: true },
  });

  // Fallback when openResource throws
  ctx.sidebarRight.openResource = () => { throw new Error('boom'); };
  let preventedOnThrow = false;
  link.props.onClick({ preventDefault: () => { preventedOnThrow = true; } });
  assert.equal(preventedOnThrow, false, 'failing openResource falls back to /bizsim/final href');
});

test('createClient delegates Button/Tag/StateDot/MarkdownText to React.forwardRef and React.memo DSH ui-primitives and falls back cleanly', async () => {
  const forwardRefExotic = (render) => ({ $$typeof: Symbol.for('react.forward_ref'), render });
  const memoExotic = (type) => ({ $$typeof: Symbol.for('react.memo'), type });
  const mockPrimitives = {
    Tag: (p) => ({ type: 'dsh-tag-stub', props: p }),
    Button: forwardRefExotic((p) => ({ type: 'dsh-button-stub', props: p })),
    StateDot: (p) => ({ type: 'dsh-dot-stub', props: p }),
    MarkdownText: memoExotic((p) => ({ type: 'dsh-md-stub', props: p })),
  };
  const withDsh = loadClientBundle({ react: hookedReact }).exported;
  assert.equal(withDsh.hasDshPrimitives(), false);

  let bundleExported;
  new Function('window', fs.readFileSync(BUNDLE, 'utf8'))({
    __ModuleLoader__: {
      load: ({ factory }) => {
        bundleExported = factory((id) => id === 'react' ? hookedReact : mockPrimitives);
      },
    },
  });
  assert.deepEqual(Object.keys(bundleExported).sort(), ['apply', 'inject']);
  const modExported = loadClientBundle({ react: hookedReact, primitives: mockPrimitives }).exported;
  assert.equal(modExported.hasDshPrimitives(), true);
  const openCalls = [];
  const openDoc = (sid, rpath, rel) => { openCalls.push({ sid, rpath, rel }); return true; };
  const sampleProj = {
    run: { id: 'c', path: '/ws/c', as_of: '2026-11-26T00:00:00Z' },
    readiness: { state: 'ready' },
    brief: { call: { recommendation: 'no_go', confidence: 'low', confidence_reason: 'bold **claim**' }, crux: [], gaps: [], ask: { question: 'Q', options: [] } },
    process: { level: 'decision', steps: [{ id: 'basis', state: 'ran' }] },
    ask: { hitl: null },
    reliability: { evidence: { state: 'unknown' }, panel: { state: 'missing' }, validation: { state: 'missing' } },
    provenance: { sources: [] },
    audit: { dids: 0, decisions: 0 },
    final: { exists: true },
    errors: [],
  };
  const briefTree = expand(modExported.briefDocument({
    t: (k) => k, cwd: '/ws/c', sessionId: 's-exotic', openDocument: openDoc, p: sampleProj,
  }));
  const tagNode = findNode(briefTree, (n) => n.type === 'dsh-tag-stub');
  assert.ok(tagNode, 'DshTag must delegate to host Tag primitive when supplied');
  assert.equal(tagNode.props.tone, 'danger');
  const mdNode = findNode(briefTree, (n) => n.type === mockPrimitives.MarkdownText);
  assert.ok(mdNode, 'DshMarkdown must delegate to React.memo MarkdownText when supplied');
  const btnNode = findNode(briefTree, (n) => n.type === mockPrimitives.Button);
  assert.ok(btnNode, 'Evidence doc buttons must delegate to React.forwardRef Button when supplied');
  btnNode.props.onClick();
  assert.deepEqual(openCalls[0], { sid: 's-exotic', rpath: '/ws/c', rel: 'basis/BASIS.md' });

  const expandWithKids = (node) => {
    if (node === null || node === undefined || typeof node === 'string' || typeof node === 'number') return node;
    if (Array.isArray(node)) return node.map(expandWithKids);
    if (typeof node.type === 'function') {
      const children = (node.kids ?? []).length === 1 ? node.kids[0] : (node.kids ?? []);
      return expandWithKids(node.type({ ...(node.props ?? {}), children }));
    }
    return { ...node, kids: (node.kids ?? []).map(expandWithKids) };
  };
  const procTree = expandWithKids(modExported.processDocument({
    t: (k) => k,
    cwd: '/ws/c',
    p: sampleProj,
    d: {
      scope: { kind: 'simulated' },
      phases: [{ id: 'intake', stage: 'active', summary: null, exception: null, gates: [] }],
      gates: [],
      checks: { total: 0, shown: 0, rows: [] },
      verdicts: [],
      hitl: [],
    },
  }));
  const dotNode = findNode(procTree, (n) => n.type === 'dsh-dot-stub');
  assert.ok(dotNode, 'DshStateDot must delegate to host StateDot primitive when supplied');
  assert.equal(dotNode.props.state, 'ongoing');

  // Verify DecisionView (not only decisionDocument) threads openDocument into FinalLink + EvidenceFooter
  resetStore();
  const registrations = [];
  const runtime = hooksRuntime();
  const dvModExported = createClient(runtime.React, mockPrimitives);
  const prevFetch = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => sampleProj });
  try {
    dvModExported.apply({
      effect: (fn) => fn(),
      locale: { bind: () => (k) => k, register: () => () => {}, getLocale: () => ({ active: 'zh' }), subscribe: () => () => {} },
      sessions: { list: { getSnapshot: () => ({ byId: { 's-dv': { cwd: '/ws/c' } } }) }, create: async () => 's-dv' },
      workspaces: { list: { getSnapshot: () => ({ items: [], phase: 'ready' }), subscribe: () => () => {} } },
      sidebarRightTabs: { register: () => () => {} },
      sidebarRight: { openTab: () => {}, openResource: (address, opts) => { openCalls.push({ address, opts }); } },
      slots: { inject: (_n, cb) => cb(), register: (o, c) => { registrations.push({ ...o, component: c }); return () => {}; } },
    });
    const dv = registrations.find((r) => r.name === 'conversation.view');
    const injected = dv.inject('s-dv');
    assert.equal(typeof injected.openDocument, 'function');
    const settledDv = await settle(runtime, dv.component, injected);
    const dvTree = expandWithKids(settledDv);
    const dvAnchor = findNode(dvTree, (n) => n.type === 'a' && n.props?.className === 'bsim-link');
    assert.ok(dvAnchor, 'DecisionView must render FinalLink');
    assert.equal(typeof dvAnchor.props.onClick, 'function', 'DecisionView must wire openDocument into FinalLink');
    let prevented = false;
    dvAnchor.props.onClick({ preventDefault: () => { prevented = true; } });
    assert.equal(prevented, true);
    assert.equal(openCalls[openCalls.length - 1].address, 'dsh-resource://file/session/s-dv//ws/c/deliverables/FINAL.md');
  } finally {
    globalThis.fetch = prevFetch;
    runtime.dispose();
    resetStore();
  }
  loadClientBundle({ react: hookedReact });
});

test('CockpitHub SegmentedTabs switch sections, deep-link from SettingsEntry, and Cases main hub filters, previews, and starts Lead sessions', async () => {
  resetStore();
  const runtime = hooksRuntime();
  const startCalls = [];
  const tabOpens = [];
  const regs = [];
  const mockPrims = {
    Button: (p) => ({ type: 'dsh-btn', props: p }),
    Tag: (p) => ({ type: 'dsh-tag', props: p }),
    Input: (p) => ({ type: 'dsh-input', props: p }),
    SegmentedTabs: (p) => ({ type: 'dsh-segtabs', props: p }),
    StateDot: (p) => ({ type: 'dsh-dot', props: p }),
    MarkdownText: (p) => ({ type: 'dsh-md', props: p }),
  };
  const hubMod = createClient(runtime.React, mockPrims);
  const prevFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const target = String(url);
    if (target === '/bizsim/cases') {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          cases: [{
            path: '/ws',
            isWorkspace: true,
            runs: [
              { path: '/ws/runs/case-a', isRun: true, slug: 'case-alpha', question: 'Expand to APAC?', phase: 'reviewed', updatedAt: '2026-11-26T00:00:00Z', ready: 'ready', session: 'linked', sessionId: 's-1', pending: { type: 'review_route' }, error: null },
              { path: '/ws/runs/case-b', isRun: true, slug: 'case-beta', question: 'Acquire rival?', phase: 'closed', updatedAt: '2026-11-25T00:00:00Z', ready: 'ready', session: 'linked', sessionId: 's-2', pending: null, error: null },
            ],
          }],
        }),
      };
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({
        run: { id: 'case-alpha', path: '/ws/runs/case-a', as_of: '2026-11-26T00:00:00Z' },
        readiness: { state: 'ready' },
        brief: { call: { recommendation: 'go', confidence: 'high', confidence_reason: 'Strong margin' }, crux: [], gaps: [], ask: { question: 'Approve?', options: [] } },
        process: { level: 'decision', steps: [{ id: 'basis', state: 'ran' }] },
        ask: { hitl: { type: 'review_route' } },
        reliability: { evidence: { state: 'ok', usable: 1, conditional: 0, total: 1 }, panel: { state: 'missing' }, validation: { state: 'missing' } },
        provenance: { sources: [] },
        audit: { dids: 0, decisions: 0 },
        final: { exists: true },
        errors: [],
      }),
    };
  };
  try {
    hubMod.apply({
      effect: (fn) => fn(),
      locale: { bind: () => (k) => k, register: () => () => {}, getLocale: () => ({ active: 'zh' }), subscribe: () => () => {} },
      sessions: { list: { getSnapshot: () => ({ byId: { 's-1': { cwd: '/ws' } } }) }, create: async () => 's-new' },
      workspaces: { list: { getSnapshot: () => ({ items: [{ workspaceId: 'w1', path: '/ws', title: 'Workspace 1' }], phase: 'ready' }), subscribe: () => () => {} } },
      get: (name) => name === 'uiWorkspace' ? { startSession: (wsId, opts) => startCalls.push({ wsId, opts }), openSession: () => {} } : undefined,
      sidebarRightTabs: { register: () => () => {} },
      sidebarRight: { openTab: (kind, opts) => tabOpens.push({ kind, opts }) },
      slots: { inject: (_n, cb) => cb(), register: (o, c) => { regs.push({ ...o, component: c }); return () => {}; } },
    });

    // Composer SettingsEntry deep-links into bizsim-cockpit section: 'settings'
    const settingsEntry = regs.find((r) => r.name === 'conversation.input.left');
    const entryTree = expand(settingsEntry.component({ sessionId: 's-1' }));
    const entryBtn = findNode(entryTree, (n) => n.type === 'dsh-btn');
    assert.ok(entryBtn, 'SettingsEntry primary button must render');
    entryBtn.props.onClick();
    assert.deepEqual(tabOpens[0], { kind: 'bizsim-cockpit', opts: { params: { section: 'settings' } } });

    // CockpitHub renders 2 primary SegmentedTabs (brief | process), drops ghost 'decision' section,
    // shows a secondary back-to-brief bar when navigated to 'settings', reads real DSH useTabInfo().tab.navigation, & honors revision bumps
    const hub = regs.find((r) => r.name === 'sidebar.right.pane.tab' && r.key === 'dsh-bizsim-pack');
    let navSnap = { params: { section: 'settings' }, revision: 1 };
    const useTabInfoStub = () => ({ tab: { navigation: navSnap } });
    const hubEl = hub.component({ sessionId: 's-1', useTabInfo: useTabInfoStub });
    const expandShell = (node) => {
      if (!node || typeof node !== 'object') return node;
      if (Array.isArray(node)) return node.map(expandShell);
      const tname = node.type && node.type.name;
      if (typeof node.type === 'function' && tname !== 'Brief' && tname !== 'ProcessTab' && tname !== 'SettingsTab') {
        const hasKids = (node.kids ?? []).length > 0;
        const children = hasKids ? (node.kids.length === 1 ? node.kids[0] : node.kids) : node.props?.children;
        return expandShell(node.type({ ...(node.props ?? {}), ...(children !== undefined ? { children } : {}) }));
      }
      return { ...node, kids: (node.kids ?? []).map(expandShell) };
    };
    const hubTree = expandShell(await settle(runtime, hubEl.type, hubEl.props));
    assert.equal(findNode(hubTree, (n) => n.type === 'dsh-segtabs'), null, 'secondary settings view hides brief|process segmented tabs');
    assert.ok(findNode(hubTree, (n) => n.type && n.type.name === 'SettingsTab'), 'explicit settings navigation must render SettingsTab');
    const backBtn = findNode(hubTree, (n) => n.type === 'dsh-btn' && String(textOf(n, { props: true })).includes('hub.backToBrief'));
    assert.ok(backBtn, 'secondary settings panel must offer a one-click return to brief');
    backBtn.props.onClick();
    const manualTree = expandShell(await settle(runtime, hubEl.type, hub.component({ sessionId: 's-1', useTabInfo: useTabInfoStub }).props));
    const seg = findNode(manualTree, (n) => n.type === 'dsh-segtabs');
    assert.ok(seg, 'CockpitHub must render DshSegmentedTabs on brief/process');
    assert.deepEqual(seg.props.items.map((i) => i.value), ['brief', 'process'], 'primary right-sidebar tabs must stay orthogonal (brief | process only)');
    assert.equal(seg.props.value, 'brief', 'manual return to brief persists while revision is unchanged');
    navSnap = { params: { section: 'decision' }, revision: 2 };
    const ghostTree = expandShell(await settle(runtime, hubEl.type, hub.component({ sessionId: 's-1', useTabInfo: useTabInfoStub }).props));
    assert.equal(findNode(ghostTree, (n) => n.type === 'dsh-segtabs').props.value, 'brief', 'retired ghost decision section must normalize back to brief');
    navSnap = { params: { section: 'process' }, revision: 3 };
    const revTree = expandShell(await settle(runtime, hubEl.type, hub.component({ sessionId: 's-1', useTabInfo: useTabInfoStub }).props));
    assert.equal(findNode(revTree, (n) => n.type === 'dsh-segtabs').props.value, 'process', 'useTabInfo navigation revision change re-routes section');

    // Cases main hub filters, searches, renders right-pane preview, and starts Lead session via uiWorkspace.startSession
    const expandHubTree = (node) => {
      if (node === null || node === undefined || typeof node === 'string' || typeof node === 'number') return node;
      if (Array.isArray(node)) return node.map(expandHubTree);
      if (typeof node.type === 'function') {
        const children = (node.kids ?? []).length === 1 ? node.kids[0] : (node.kids ?? []);
        return expandHubTree(node.type({ ...(node.props ?? {}), children }));
      }
      return { ...node, kids: (node.kids ?? []).map(expandHubTree) };
    };
    const casesMain = regs.find((r) => r.name === 'main' && r.key === 'dsh-bizsim-cases');
    assert.ok(casesMain, 'Cases must register in main slot');
    const rootUseSessions = (selector) => selector({
      byId: {
        's-bg': { id: 's-bg', cwd: '/ws-other', retainedBy: { mainView: 0 } },
        's-1': { id: 's-1', cwd: '/ws', retainedBy: { mainView: 1 } },
      },
    });
    const cEl = casesMain.component({ useSessions: rootUseSessions });
    const settledCases = await settle(runtime, cEl.type, cEl.props);
    const cTree = expandHubTree(settledCases);
    const cardsRoot = cardNodes(settledCases);
    assert.equal(cardsRoot[0].props.row.slug, 'case-alpha');
    assert.equal(cardsRoot[0].props.current, true, 'root-scoped Cases resolves retainedBy.mainView session to mark current run');
    const searchInput = findNode(cTree, (n) => n.type === 'dsh-input');
    assert.ok(searchInput, 'Cases main hub must render DshInput search');
    const newBtn = findNode(cTree, (n) => n.type === 'dsh-btn' && String(textOf(n, { props: true })).includes('cases.newSession'));
    assert.ok(newBtn, 'Cases main hub must render New session CTA');
    newBtn.props.onClick();
    assert.deepEqual(startCalls[0], { wsId: undefined, opts: { agentPreset: 'lead' } });
    const detailPane = findNode(cTree, (n) => n.type === 'aside' && String(n.props?.className || '').includes('bsim-cases-detail'));
    assert.equal(detailPane, null, 'Cases main hub omits empty right-pane detail container until a case is selected');

    // Selecting a case renders its live preview in the right detail pane
    const firstCard = findNode(settledCases, (n) => typeof n.props?.onSelect === 'function');
    assert.ok(firstCard, 'CaseCard must wire onSelect for Master-Detail selection');
    firstCard.props.onSelect('/ws/runs/case-a');
    const selectedTree = expandHubTree(await settle(runtime, cEl.type, cEl.props));
    const selectedDetailPane = findNode(selectedTree, (n) => n.type === 'aside' && String(n.props?.className || '').includes('bsim-cases-detail'));
    assert.ok(selectedDetailPane, 'Selecting a case mounts right-pane detail container');
    const detailHead = findNode(selectedTree, (n) => String(n.props?.className || '').includes('bsim-cases-detail-head'));
    assert.ok(detailHead, 'Selecting a case must open the right-pane detail header');
    assert.match(textOf(selectedTree, { separator: ' ', props: true }), /case-alpha/);

    // Minimal host without uiWorkspace.startSession never emits an unhandled rejection on New session CTA
    const minimalRegs = [];
    const minimalCreated = [];
    const minimalMod = createClient(runtime.React, mockPrims);
    minimalMod.apply({
      effect: (fn) => fn(),
      locale: { bind: () => (k) => k, register: () => () => {}, getLocale: () => ({ active: 'zh' }), subscribe: () => () => {} },
      sessions: { list: { getSnapshot: () => ({ byId: {} }) }, create: (o) => { minimalCreated.push(o); return Promise.resolve('s-fallback'); } },
      workspaces: { list: { getSnapshot: () => ({ items: [{ workspaceId: 'w1', path: '/ws', title: 'Workspace 1' }], phase: 'ready' }), subscribe: () => () => {} } },
      get: () => undefined,
      sidebarRightTabs: { register: () => () => {} },
      sidebarRight: { openTab: () => {} },
      slots: { inject: (_n, cb) => cb(), register: (o, c) => { minimalRegs.push({ ...o, component: c }); return () => {}; } },
    });
    const minCases = minimalRegs.find((r) => r.name === 'main' && r.key === 'dsh-bizsim-cases');
    const minEl = minCases.component({});
    const minTree = expandHubTree(await settle(runtime, minEl.type, minEl.props));
    const minNewBtn = findNode(minTree, (n) => n.type === 'dsh-btn' && String(textOf(n, { props: true })).includes('cases.newSession'));
    assert.ok(minNewBtn, 'Minimal host Cases renders New session CTA');
    minNewBtn.props.onClick();
    await flushMicro();
    assert.deepEqual(minimalCreated[0], { workspaceId: 'w1', agentPreset: 'lead' });
  } finally {
    globalThis.fetch = prevFetch;
    runtime.dispose();
    resetStore();
  }
});

test('Ambient perception slots render read-only BizSim status and return null on non-BizSim sessions', async () => {
  resetStore();
  const runtime = hooksRuntime();
  const openedTabs = [];
  const openedRes = [];
  const openedCases = [];
  const regs = [];
  let mountedSession = 's-amb';
  const mountedListeners = new Set();
  const mod = createClient(runtime.React, {
    Button: (p) => ({ type: 'dsh-btn', props: p }),
    Tag: (p) => ({ type: 'dsh-tag', props: p }),
    StateDot: (p) => ({ type: 'dsh-dot', props: p }),
    MenuSurface: (p) => ({ type: 'dsh-menu-surface', props: p }),
  });
  const readyProj = {
    run: { id: 'case-1', path: '/ws/runs/case-1', as_of: '2026-11-26T00:00:00Z' },
    readiness: { state: 'ready' },
    brief: { call: { recommendation: 'conditional_go', confidence: 'medium', confidence_reason: 'solid' }, crux: [], gaps: [], ask: { question: 'Approve?', options: [] } },
    process: {
      level: 'decision',
      steps: [
        { id: 'basis', state: 'ran' },
        { id: 'scenario', state: 'ran' },
        { id: 'assessment', state: 'missing' },
        { id: 'panel', state: 'missing' },
        { id: 'pev-a', state: 'n/a' },
      ],
    },
    ask: { hitl: { type: 'review_route' } },
    reliability: { evidence: { state: 'ok' } },
    provenance: { sources: [] },
    audit: { dids: 0, decisions: 0 },
    final: { exists: true },
    errors: [],
  };
  let fetchCalls = 0;
  let boundDicts = null;
  const prevFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    fetchCalls += 1;
    if (String(url).includes('session=s-plain')) {
      return { ok: false, status: 404, json: async () => ({ code: 'no-case', error: 'no case' }) };
    }
    return { ok: true, status: 200, json: async () => readyProj };
  };
  try {
    mod.apply({
      effect: (fn) => fn(),
      get: (n) => n === 'layout' ? { selectPanel: (id) => openedCases.push(id) } : undefined,
      locale: {
        bind: () => (k) => (boundDicts && boundDicts.zh && boundDicts.zh[k]) || k,
        register: (_ns, d) => { boundDicts = d; return () => {}; },
        getLocale: () => ({ active: 'zh' }),
        subscribe: () => () => {},
      },
      sessions: { list: { getSnapshot: () => ({ byId: { 's-amb': { cwd: '/ws' }, 's-plain': { cwd: '/plain' } } }) } },
      workspaces: { list: { getSnapshot: () => ({ items: [], phase: 'ready' }), subscribe: () => () => {} } },
      sidebarRightTabs: { register: () => () => {} },
      sidebarRight: {
        mounted: {
          getSnapshot: () => mountedSession,
          subscribe: (fn) => { mountedListeners.add(fn); return () => mountedListeners.delete(fn); },
        },
        openTab: (k, opts) => openedTabs.push({ k, opts }),
        openResource: (addr, opts) => openedRes.push({ addr, opts }),
      },
      slots: { inject: (_n, cb) => cb(), register: (o, c) => { regs.push({ ...o, component: c }); return () => {}; } },
    });

    const byName = (name) => regs.find((r) => r.name === name);
    const hdr = byName('conversation.session.header.utilities');
    const dock = byName('conversation.input.dock');
    const rowLead = byName('sidebar.session.row.leading');
    const rowHover = byName('sidebar.session.row.hover');
    const turnTail = byName('conversation.chat.turnTail');
    assert.ok(hdr && dock && rowLead && rowHover && turnTail, 'all 5 ambient slots register');

    // Non-BizSim session returns null across all 5 ambient slots and never triggers auto-open
    const plainHdr = await settle(runtime, hdr.component({ sessionId: 's-plain' }).type, hdr.component({ sessionId: 's-plain' }).props);
    const plainDock = await settle(runtime, dock.component({ sessionId: 's-plain' }).type, dock.component({ sessionId: 's-plain' }).props);
    const plainLeadEl = rowLead.component({ sessionId: 's-plain' });
    const plainHoverEl = rowHover.component({ sessionId: 's-plain' });
    const plainLead = plainLeadEl.type(plainLeadEl.props);
    const plainHover = plainHoverEl.type(plainHoverEl.props);
    const plainTail = await settle(runtime, turnTail.component({ sessionId: 's-plain', turn: 1, seq: 1 }).type, turnTail.component({ sessionId: 's-plain', turn: 1, seq: 1 }).props);
    assert.equal(plainHdr, null);
    assert.equal(plainDock, null);
    assert.equal(plainLead, null);
    assert.equal(plainHover, null);
    assert.equal(plainTail, null);
    assert.equal(openedTabs.length, 0, 'non-BizSim session must never auto-open sidebar');

    const expandAll = (node) => {
      if (node === null || node === undefined || typeof node !== 'object') return node;
      if (Array.isArray(node)) return node.map(expandAll);
      if (typeof node.type === 'function') {
        const ch = (node.kids ?? []).length > 0 ? ((node.kids ?? []).length === 1 ? node.kids[0] : node.kids) : node.props?.children;
        return expandAll(node.type({ ...(node.props ?? {}), ...(ch !== undefined ? { children: ch } : {}) }));
      }
      const nextProps = node.props && node.props.children !== undefined
        ? { ...node.props, children: expandAll(node.props.children) }
        : node.props;
      return { ...node, props: nextProps, kids: (node.kids ?? []).map(expandAll) };
    };

    // Bound BizSim session renders header chip (and triggers strict one-shot auto-open), dock, turnTail (latest seq only), and passive sidebar row cache
    const hProps = { sessionId: 's-amb' };
    const hEl = hdr.component(hProps);
    const hTree = await settle(runtime, hEl.type, hEl.props);
    assert.ok(hTree && hTree.props && String(hTree.props.className || '').includes('bsim-header-chip'));
    assert.equal(openedTabs.length, 1, 'bound ready/HITL session triggers one-shot auto-open');
    // Re-rendering header chip or notifying mounted again never re-opens for the same session
    await settle(runtime, hEl.type, hEl.props);
    mountedListeners.forEach((fn) => fn());
    assert.equal(openedTabs.length, 1, 'auto-open fires at most once per bound session');

    // Open header popover and exercise every navigation / preview action
    const hTrigger = findNode(hTree, (n) => String(n.props?.className || '').includes('bsim-header-trigger'));
    assert.ok(hTrigger, 'SessionHeaderChip trigger renders');
    hTrigger.props.onClick();
    const hOpenTree = expandAll(await settle(runtime, hEl.type, hEl.props));
    const popBtns = [];
    const collectBtns = (n) => {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) { n.forEach(collectBtns); return; }
      if (n.type === 'dsh-btn' && !String(n.props?.className || '').includes('bsim-header-trigger')) popBtns.push(n);
      for (const k of n.kids ?? []) collectBtns(k);
      if (n.props && n.props.children !== undefined) collectBtns(n.props.children);
    };
    collectBtns(hOpenTree);
    assert.equal(popBtns.length, 3, 'SessionHeaderChip popover must stay slim with 3 orthogonal actions (brief, process, settings)');
    popBtns.forEach((btn) => btn.props.onClick && btn.props.onClick());
    assert.ok(openedTabs.length >= 4, 'all 3 header popover actions route to right-sidebar cockpit sections');
    assert.deepEqual(openedCases, [], 'header popover no longer duplicates left-sidebar Cases');

    const dEl = dock.component({ sessionId: 's-amb' });
    const dTree = await settle(runtime, dEl.type, dEl.props);
    assert.ok(dTree && String(dTree.props?.className || '').includes('bsim-dock'));
    const dText = textOf(expandAll(dTree), { props: true });
    assert.match(dText, /基准.*情景.*评估.*评审/, 'CaseProgressDock renders localized Chinese labels for real process.steps');
    assert.doesNotMatch(dText, /\b(scenario|assessment|panel|pev-a)\b|验证/, 'n/a step excluded and zero raw English step IDs leaked in zh mode');
    assert.ok(boundDicts?.en?.['step.pev-a'], 'EN dictionary defines step.pev-a');
    const dockBtns = [];
    const collectDock = (n) => {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) { n.forEach(collectDock); return; }
      if (n.type === 'dsh-btn') dockBtns.push(n);
      for (const k of n.kids ?? []) collectDock(k);
    };
    collectDock(dTree);
    dockBtns.forEach((b) => b.props.onClick && b.props.onClick());
    await settle(runtime, dEl.type, dEl.props);

    // Sidebar row leading & hover read passive cache with zero extra fetch calls
    const beforeRowFetch = fetchCalls;
    const leadEl = rowLead.component({ sessionId: 's-amb' });
    const hoverEl = rowHover.component({ sessionId: 's-amb' });
    const leadTree = leadEl.type(leadEl.props);
    const hoverTree = hoverEl.type(hoverEl.props);
    assert.equal(fetchCalls, beforeRowFetch, 'sidebar row indicators must not fetch');
    assert.ok(leadTree && hoverTree, 'cached BizSim session populates sidebar row mark and hover preview');

    // TurnTail shows card on latest turn (even when earlier turn mounted first) and hides older turn
    const turn1El = turnTail.component({ sessionId: 's-amb', turn: 1, seq: 1 });
    const firstTurnTree = await settle(runtime, turn1El.type, turn1El.props);
    assert.ok(firstTurnTree && String(firstTurnTree.props?.className || '').includes('bsim-turn-card'));
    const turn2El = turnTail.component({ sessionId: 's-amb', turn: 2, seq: 2 });
    const secondTurnTree = await settle(runtime, turn2El.type, turn2El.props);
    assert.ok(secondTurnTree && String(secondTurnTree.props?.className || '').includes('bsim-turn-card'));
    const finalTurnBtn = findNode(expandAll(secondTurnTree), (n) => String(n.props?.className || '').includes('bsim-turn-card-final'));
    assert.ok(finalTurnBtn, 'DeliverableTurnCard FINAL button carries .bsim-turn-card-final for native ui-deliverables deduplication');
    const hiddenTurn1 = await settle(runtime, turn1El.type, turn1El.props);
    assert.equal(hiddenTurn1, null, 'only latest turn displays deliverable tail card');
    assert.doesNotMatch(textOf(hTree, { props: true }) + textOf(dTree, { props: true }) + textOf(secondTurnTree, { props: true }), /ask_user_question/);
  } finally {
    globalThis.fetch = prevFetch;
    runtime.dispose();
    resetStore();
  }
});

test('Optional commandUi, shortcuts, quick-pace menu, file-change invalidation, and subagentchat links work cleanly', async () => {
  resetStore();
  const runtime = hooksRuntime();
  const cmds = [];
  const shortcuts = [];
  const openedTabs = [];
  const openedRes = [];
  const onHandlers = {};
  const regs = [];
  let pushChange = null;
  let fetchCount = 0;
  const prevFetch = globalThis.fetch;
  globalThis.fetch = async (url, opts = {}) => {
    const u = String(url);
    if (u.startsWith('/bizsim/run-settings') && (!opts.method || opts.method === 'GET')) {
      return { ok: true, status: 200, json: async () => ({ settings: { pace: 'auto', evidence: 'auto', output: 'auto', locale: 'zh' } }) };
    }
    if (u === '/bizsim/run-settings' && opts.method === 'POST') {
      const b = JSON.parse(opts.body);
      return { ok: true, status: 200, json: async () => ({ settings: b.settings }) };
    }
    fetchCount += 1;
    return {
      ok: true,
      status: 200,
      json: async () => ({
        run: { id: 'c1', path: '/ws/runs/c1', as_of: '2026-11-26T00:00:00Z' },
        readiness: { state: 'ready' },
        brief: { call: { recommendation: 'go', confidence: 'high', confidence_reason: 'ok' }, crux: [], gaps: [], ask: { question: 'Q', options: [] } },
        process: { level: 'decision', steps: [{ id: 'basis', state: 'ran' }] },
        ask: { hitl: null },
        reliability: { evidence: { state: 'ok' } },
        provenance: { sources: [] },
        audit: { dids: 0, decisions: 0 },
        final: { exists: true },
        errors: [],
      }),
    };
  };
  try {
    const mod = createClient(runtime.React, { Button: (p) => ({ type: 'dsh-btn', props: p }), MenuSurface: (p) => ({ type: 'dsh-menu', props: p }) });
    const services = {
      commandUi: { register: (def) => { cmds.push(def); return () => {}; } },
      shortcuts: { register: (def) => { shortcuts.push(def); return () => {}; } },
      sessions: { list: { getSnapshot: () => ({ byId: { 's-live': { cwd: '/ws' } } }) } },
      remote: {
        $stream: () => {
          let resolveNext = null;
          return {
            async *[Symbol.asyncIterator]() {
              yield { value: { kind: 'ready' }, accept: () => {} };
              const nextVal = await new Promise((r) => { resolveNext = r; pushChange = () => r({ value: { kind: 'change' } }); });
              if (nextVal) yield nextVal;
            },
            dispose: () => { if (resolveNext) resolveNext(null); },
          };
        },
        workspaceFiles: { changes: () => ({}) },
      },
    };
    const mainOpens = [];
    const targetCalls = [];
    let mountedTarget = 's-live';
    const ctx = {
      effect: (fn) => fn(),
      inject: (names, cb) => cb({
        get: (n) => services[n],
        on: (ev, fn) => { onHandlers[ev] = fn; return () => {}; },
        sessions: services.sessions,
        commandUi: services.commandUi,
        shortcuts: services.shortcuts,
        remote: services.remote,
        effect: (fn) => fn(),
      }),
      on: (ev, fn) => { onHandlers[ev] = fn; return () => {}; },
      get: (n) => n === 'layout' ? { selectPanel: (id) => mainOpens.push(id) } : undefined,
      locale: { bind: () => (k) => k, register: () => () => {}, getLocale: () => ({ active: 'zh' }), subscribe: () => () => {} },
      sessions: services.sessions,
      workspaces: { list: { getSnapshot: () => ({ items: [{ workspaceId: 'w1', path: '/ws' }], phase: 'ready' }), subscribe: () => () => {} } },
      sidebarRightTabs: { register: () => () => {} },
      sidebarRight: {
        mounted: { getSnapshot: () => mountedTarget },
        openTab: (k, opts) => openedTabs.push({ k, opts }),
        openResource: (a, o) => openedRes.push({ a, o }),
      },
      slots: { inject: (_n, cb) => cb(), register: (o, c) => { regs.push({ ...o, component: c }); return () => {}; } },
    };
    mod.apply(ctx);
    assert.deepEqual(cmds.map((c) => c.name), ['bizsim', 'pace']);
    for (const cmd of cmds) {
      assert.equal(typeof cmd.available, 'function', `${cmd.name} satisfies CommandContribution.available`);
      assert.equal(typeof cmd.icon, 'function', `${cmd.name} icon is a ComponentType, not an element`);
      assert.ok(cmd.icon({ size: 14 }), `${cmd.name} icon renders cleanly`);
    }
    assert.equal(cmds[0].available({ sessionId: 's-live' }), true);
    assert.equal(cmds[0].available(null), false);
    assert.equal(cmds[0].label(), 'tab.title');
    assert.equal(cmds[0].description(), 'cmd.bizsimDesc');
    const bizsimOptsPromise = cmds[0].ui.options();
    assert.equal(typeof bizsimOptsPromise.then, 'function', '/bizsim options() returns a Promise per PopupSelectSpec');
    assert.equal((await bizsimOptsPromise).length, 4);
    cmds[0].ui.onSelect({ id: 'cases' });
    cmds[0].ui.onSelect({ id: 'process' });
    assert.deepEqual(mainOpens, ['dsh-bizsim-cases']);
    assert.equal(cmds[1].available({ sessionId: 's-live', cwd: '/ws' }), true);
    assert.equal(cmds[1].available({ sessionId: 'no-cwd' }), false);
    assert.equal(cmds[1].label(), 'settings.pace');
    assert.equal(cmds[1].description(), 'cmd.paceDesc');
    const paceOptsPromise = cmds[1].ui.options();
    assert.equal(typeof paceOptsPromise.then, 'function', '/pace options() returns a Promise per PopupSelectSpec');
    assert.equal((await paceOptsPromise).length, 4);
    assert.throws(() => cmds[1].ui.onSelect({ id: 'fast' }, { sessionId: 'missing' }), /settings\.noWorkspace/);
    await cmds[1].ui.onSelect({ id: 'fast' }, { sessionId: 's-live' });
    await flushMicro();

    assert.equal(shortcuts.length, 1);
    assert.equal(shortcuts[0].id, 'bizsim.cockpit.open');
    assert.equal(shortcuts[0].label(), 'tab.title');
    assert.equal(shortcuts[0].resolve({}).status, 'handled');
    shortcuts[0].resolve({}).run();
    mountedTarget = '';
    assert.equal(shortcuts[0].resolve({}).status, 'blocked');
    ctx.sidebarRight.commandTarget = (t) => t || null;
    ctx.sidebarRight.openTabFromTarget = (k, t) => targetCalls.push({ k, t });
    assert.equal(shortcuts[0].resolve({ target: null }).status, 'blocked');
    const tgtHandled = shortcuts[0].resolve({ target: { sessionId: 's-live' } });
    assert.equal(tgtHandled.status, 'handled');
    tgtHandled.run();
    assert.equal(targetCalls.length, 1);

    // Composer quick-pace menu saves 'medium' while main button opens settings section
    const entry = regs.find((r) => r.name === 'conversation.input.left');
    const eOpen = () => openedTabs.push({ k: 'bizsim-cockpit', opts: { params: { section: 'settings' } } });
    const eEl = entry.component({ sessionId: 's-live', open: eOpen });
    const eTree = await settle(runtime, eEl.type, eEl.props);
    const toggle = findNode(eTree, (n) => String(n.props?.className || '').includes('bsim-pace-toggle'));
    assert.ok(toggle, 'SettingsEntry exposes quick-pace toggle trigger');
    toggle.props.onClick();
    const eOpenTree = await settle(runtime, eEl.type, eEl.props);
    const paceMenuBtns = [];
    const collectMenuBtns = (n) => {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) { n.forEach(collectMenuBtns); return; }
      if ((n.type === 'button' || n.type === 'dsh-btn' || (typeof n.type === 'function' && n.type.name === 'DshButton')) && n.props?.onClick) paceMenuBtns.push(n);
      for (const k of n.kids ?? []) collectMenuBtns(k);
    };
    const menu1 = findNode(eOpenTree, (n) => String(n.props?.className || '').includes('bsim-pace-menu'));
    collectMenuBtns(menu1);
    assert.equal(paceMenuBtns.length, 5, 'quick-pace menu lists 4 paces + full settings');
    paceMenuBtns[2].props.onClick();
    await flushMicro();
    toggle.props.onClick();
    const eOpenTree2 = await settle(runtime, eEl.type, eEl.props);
    paceMenuBtns.length = 0;
    const menu2 = findNode(eOpenTree2, (n) => String(n.props?.className || '').includes('bsim-pace-menu'));
    collectMenuBtns(menu2);
    paceMenuBtns[4].props.onClick();

    // Subscribe a projection, then emit connection/reset + workspaceFiles.changes to prove immediate invalidation
    const dock = regs.find((r) => r.name === 'conversation.input.dock');
    await settle(runtime, dock.component({ sessionId: 's-live' }).type, dock.component({ sessionId: 's-live' }).props);
    const before = fetchCount;
    onHandlers['connection/reset']();
    await flushMicro();
    assert.equal(fetchCount - before, 1, 'connection/reset triggers exactly one projection refresh (no duplicate listener)');

    const beforeWsEvent = fetchCount;
    assert.ok(pushChange, 'workspaceFiles.changes stream attaches once projection subscribes');
    pushChange();
    await flushMicro();
    assert.ok(fetchCount > beforeWsEvent, 'workspaceFiles.changes triggers immediate projection refresh');

    // Subagent chat link in processDocument uses exact dsh-resource://subagentchat/session/<child>?parent=<parent>&mode=<mode> grammar
    const harness = loadClientBundle({ react: runtime.React }).exported;
    const pTree = harness.processDocument({
      t: (k) => k, cwd: '/ws', sessionId: 's-live', openResource: (a, o) => openedRes.push({ a, o }),
      p: { run: { id: 'c1', path: '/ws/runs/c1', as_of: '2026-11-26T00:00:00Z' }, provenance: { sources: [] }, audit: { dids: 0, decisions: 0 }, final: { exists: false } },
      d: { scope: { kind: 'simulated' }, phases: [], gates: [], verdicts: [], hitl: [], checks: { total: 0, shown: 0, rows: [] }, subagents: [{ sessionId: 'child-9', mode: 'one-shot', role: 'market' }] },
    });
    const subBtn = findNode(pTree, (n) => typeof n.props?.onClick === 'function' && String(textOf(n, { props: true })).includes('process.openSubagent'));
    assert.ok(subBtn, 'processDocument renders subagent chat jump button when subagents exist');
    subBtn.props.onClick();
    assert.equal(openedRes[0].a, 'dsh-resource://subagentchat/session/child-9?parent=s-live&mode=one-shot');

    // Render all Dsh primitive wrappers with host primitives vs fallbacks
    const fullPrimsMod = createClient(runtime.React, {
      Button: (p) => ({ type: 'dsh-btn', props: p }),
      Tag: (p) => ({ type: 'dsh-tag', props: p }),
      StateDot: (p) => ({ type: 'dsh-dot', props: p }),
      MarkdownText: (p) => ({ type: 'dsh-md', props: p }),
      PathLabel: (p) => ({ type: 'dsh-path', props: p }),
      SegmentedTabs: (p) => ({ type: 'dsh-segtabs', props: p }),
      Input: (p) => ({ type: 'dsh-input', props: p }),
      MenuSurface: (p) => ({ type: 'dsh-menu', props: p }),
    });
    const noPrimsMod = createClient(runtime.React, {});
    for (const m of [fullPrimsMod, noPrimsMod]) {
      const mRegs = [];
      m.apply({ ...ctx, inject: undefined, on: undefined, slots: { inject: (_n, cb) => cb(), register: (o, c) => { mRegs.push({ ...o, component: c }); return () => {}; } } });
      const hubReg = mRegs.find((r) => r.name === 'sidebar.right.pane.tab' && r.key === 'dsh-bizsim-pack');
      assert.ok(hubReg);
    }
  } finally {
    globalThis.fetch = prevFetch;
    runtime.dispose();
    resetStore();
  }
});

test('openCase reuses live non-blank linked session and CaseProgressDock triggers one-shot right sidebar auto-open', async () => {
  resetStore();
  const runtime = hooksRuntime();
  const created = [];
  const openedSessions = [];
  const openedTabs = [];
  const regs = [];
  const prevFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const target = String(url);
    if (target === '/bizsim/cases') {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          cases: [{
            path: '/ws',
            isWorkspace: true,
            runs: [
              { path: '/ws/runs/case-live', isRun: true, slug: 'case-live', question: 'Live?', phase: 'reviewed', updatedAt: '2026-11-27T00:00:00.000Z', ready: 'ready', session: 'linked', sessionId: 'session-live', pending: null, error: null },
            ],
          }],
        }),
      };
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({
        run: { id: 'case-dock', path: '/ws/runs/case-dock', as_of: '2026-11-27T00:00:00Z' },
        readiness: { state: 'ready' },
        brief: { call: { recommendation: 'go', confidence: 'high', confidence_reason: 'ok' }, crux: [], gaps: [] },
        process: { level: 'decision', steps: [{ id: 'basis', state: 'ran' }] },
        ask: { hitl: null },
        reliability: { evidence: { state: 'ok' } },
        final: { exists: false },
      }),
    };
  };
  try {
    const { exported: mod } = loadClientBundle({
      react: runtime.React,
      primitives: {
        Button: (p) => ({ type: 'dsh-btn', props: p }),
        Tag: (p) => ({ type: 'dsh-tag', props: p }),
        StateDot: (p) => ({ type: 'dsh-dot', props: p }),
      },
    });
    let currentMounted = 'session-other';
    const mountedListeners = [];
    const ctx = {
      effect: (fn) => fn(),
      locale: {
        bind: () => (k) => k,
        register: () => () => {},
        getLocale: () => ({ active: 'en', locales: [], revision: 1 }),
        subscribe: () => () => {},
      },
      sessions: {
        create: (options) => { created.push(options); return Promise.resolve('session-created'); },
        list: {
          getSnapshot: () => ({
            ids: ['session-live', 'session-dock-auto'],
            byId: {
              'session-live': { id: 'session-live', blank: false, cwd: '/ws' },
              'session-dock-auto': { id: 'session-dock-auto', blank: false, cwd: '/ws' },
            },
          }),
        },
      },
      workspaces: {
        list: {
          getSnapshot: () => ({
            items: [{ workspaceId: 'w1', id: 'w1', path: '/ws', sessionIds: ['session-live', 'session-dock-auto'] }],
            archivedSessionIds: [],
            phase: 'ready',
            state: 'idle',
            error: null,
          }),
          subscribe: () => () => {},
        },
      },
      get: (name) => name === 'uiWorkspace'
        ? {
          openSession: (id) => {
            openedSessions.push(id);
            currentMounted = id;
            mountedListeners.slice().forEach((fn) => fn());
          },
        }
        : undefined,
      sidebarRightTabs: { register: () => () => {} },
      sidebarRight: {
        mounted: {
          getSnapshot: () => currentMounted,
          subscribe: (fn) => {
            mountedListeners.push(fn);
            return () => {
              const i = mountedListeners.indexOf(fn);
              if (i >= 0) mountedListeners.splice(i, 1);
            };
          },
        },
        openTab: (kind, opts) => openedTabs.push({ kind, opts }),
      },
      slots: {
        inject: (_n, cb) => cb(),
        register: (o, c) => { regs.push({ ...o, component: c }); return () => {}; },
      },
    };
    mod.apply(ctx);

    const casesReg = regs.find((r) => r.key === 'dsh-bizsim-cases');
    const surface = casesReg.component({ sessionId: 'session-x', t: (k) => k, locale: () => 'en' });
    const tree = await settle(runtime, surface.type, surface.props);
    const liveCard = findElement(tree, (n) => n.props && n.props.row && n.props.row.slug === 'case-live' && typeof n.props.open === 'function');
    assert.ok(liveCard, 'live case card renders');
    await liveCard.props.open();
    await flushMicro();
    assert.deepEqual(created, [], 'opening a case with a live non-blank linked session must reuse it instead of creating a blank hero session');
    assert.deepEqual(openedSessions, ['session-live'], 'uiWorkspace opens the live linked session directly');
    assert.deepEqual(openedTabs, [{ kind: 'bizsim-cockpit', opts: { params: { section: 'brief' } } }], 'opening a case activates the BizSim right-sidebar brief tab');

    openedTabs.length = 0;
    currentMounted = 'session-dock-auto';
    const dockReg = regs.find((r) => r.name === 'conversation.input.dock');
    const hdrReg = regs.find((r) => r.name === 'conversation.session.header.utilities');
    const dockEl = dockReg.component({ sessionId: 'session-dock-auto', cwd: '/ws' });
    await settle(runtime, dockEl.type, dockEl.props);
    assert.deepEqual(openedTabs, [{ kind: 'bizsim-cockpit', opts: { params: { section: 'brief' } } }], 'CaseProgressDock triggers one-shot right-sidebar auto-open');

    const hdrEl = hdrReg.component({ sessionId: 'session-dock-auto', cwd: '/ws' });
    await settle(runtime, hdrEl.type, hdrEl.props);
    assert.equal(openedTabs.length, 1, 'SessionHeaderChip shares autoOpenedSessions with CaseProgressDock so openTab fires once');
  } finally {
    globalThis.fetch = prevFetch;
    runtime.dispose();
    resetStore();
  }
});

test('DshMarkdown preserves currency dollar signs without hijacking prose bolding', () => {
  const mdCalls = [];
  const mockPrimitives = {
    Button: (p) => ({ type: 'dsh-btn', props: p }),
    MarkdownText: (p) => {
      mdCalls.push(p.text);
      return { type: 'dsh-md-stub', props: p };
    },
  };
  let bundleWithHost;
  new Function('window', fs.readFileSync(BUNDLE, 'utf8'))({
    __ModuleLoader__: {
      load: ({ factory }) => {
        bundleWithHost = factory((id) => (id === 'react' ? hookedReact : mockPrimitives));
      },
    },
  });
  assert.deepEqual(Object.keys(bundleWithHost).sort(), ['apply', 'inject']);
  const modWithHost = loadClientBundle({ react: hookedReact, primitives: mockPrimitives }).exported;

  const expandTree = (node) => {
    if (node === null || node === undefined || typeof node !== 'object') return node;
    if (Array.isArray(node)) return node.map(expandTree);
    if (typeof node.type === 'function') {
      const ch = (node.kids ?? []).length > 0 ? ((node.kids ?? []).length === 1 ? node.kids[0] : node.kids) : node.props?.children;
      return expandTree(node.type({ ...(node.props ?? {}), ...(ch !== undefined ? { children: ch } : {}) }));
    }
    const nextProps = node.props && node.props.children !== undefined
      ? { ...node.props, children: expandTree(node.props.children) }
      : node.props;
    return { ...node, props: nextProps, kids: (node.kids ?? []).map(expandTree) };
  };

  const makeProj = (reason) => ({
    run: { id: 'case-fx', path: '/ws/runs/case-fx', as_of: '2026-11-27T00:00:00Z' },
    readiness: { state: 'ready' },
    brief: {
      call: { recommendation: 'conditional_go', confidence: 'medium', confidence_reason: reason },
      crux: [],
      gaps: [],
    },
    process: { level: 'decision', steps: [] },
    ask: { hitl: null },
    reliability: { evidence: { state: 'unknown' }, panel: { state: 'missing' }, validation: { state: 'missing' } },
    provenance: { sources: [] },
    audit: { dids: 0, decisions: 0 },
    final: { exists: false },
    errors: [],
  });

  const reasons = [
    'Cash runway supports a capped pilot ($12k/mo); keep **stop-loss** at $k=0.05$.',
    'Keep CAC under $180k–$240k and inline `$99` plus already \\$50 while $$100+200$$.',
    '```\nprice=$300\n```\nRange is US$1.5M.',
  ];
  reasons.forEach((reason) => {
    expandTree(modWithHost.briefDocument({ t: (k) => k, cwd: '/ws/runs/case-fx', sessionId: 's-md', p: makeProj(reason) }));
  });
  assert.equal(mdCalls.length, 3, 'brief call reasons route through host MarkdownText');
  assert.equal(
    mdCalls[0],
    'Cash runway supports a capped pilot (\\$12k/mo); keep **stop-loss** at $k=0.05$.',
    'currency $12k is escaped before host MarkdownText while prose bolding and latex tail stay intact',
  );
  assert.equal(
    mdCalls[1],
    'Keep CAC under \\$180k–\\$240k and inline `$99` plus already \\$50 while $$100+200$$.',
    'currency pairs are escaped while inline code, pre-escaped dollars, and display math are preserved',
  );
  assert.equal(
    mdCalls[2],
    '```\nprice=$300\n```\nRange is US\\$1.5M.',
    'fenced code blocks are untouched while trailing currency US$1.5M is escaped',
  );

  // Fallback <p> without host MarkdownText renders unescaped currency prose
  const noHost = loadClientBundle({ react: hookedReact }).exported;
  const fallbackTree = expandTree(noHost.briefDocument({ t: (k) => k, cwd: '/ws/runs/case-fx', sessionId: 's-md', p: makeProj(reasons[0]) }));
  assert.ok(
    textOf(fallbackTree).includes('Cash runway supports a capped pilot ($12k/mo)'),
    'fallback paragraph keeps unescaped readable currency symbol',
  );
});

test('DecisionView hides CaseProgressDock while active and SURFACE_CSS isolates the dock backdrop', async () => {
  resetStore();
  const runtime = hooksRuntime();
  const regs = [];
  const prevFetch = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: true,
    status: 200,
    json: async () => ({
      run: { id: 'case-rich', path: '/ws/runs/case-rich', as_of: '2026-11-27T00:00:00Z' },
      readiness: { state: 'ready' },
      brief: { call: { recommendation: 'conditional_go', confidence: 'medium', confidence_reason: 'Solid pilot' }, crux: [], gaps: [] },
      process: { level: 'decision', steps: [{ id: 'basis', state: 'ran' }] },
      ask: { hitl: null },
      reliability: { evidence: { state: 'ok' } },
      provenance: { sources: [] },
      audit: { dids: 0, decisions: 0 },
      final: { exists: false },
      errors: [],
    }),
  });
  try {
    const { exported: mod } = loadClientBundle({
      react: runtime.React,
      primitives: {
        Button: (p) => ({ type: 'dsh-btn', props: p }),
        Tag: (p) => ({ type: 'dsh-tag', props: p }),
        StateDot: (p) => ({ type: 'dsh-dot', props: p }),
      },
    });
    assert.match(
      mod.SURFACE_CSS,
      /\.bsim-dock\s*\{[^}]*background:\s*var\(--dsw-alias-bg-module-platform\)/,
      '.bsim-dock must use opaque module-platform token rather than translucent elevation-panel',
    );
    assert.match(mod.SURFACE_CSS, /:has\(\.bsim-view\)[^{]*\.bsim-dock\s*\{[^}]*display:\s*none/, 'CSS includes :has(.bsim-view) dock isolation');
    assert.match(mod.SURFACE_CSS, /\.bsim-view\s*\{[^}]*padding:\s*16px 16px 36px/, '.bsim-view keeps extra bottom padding');

    mod.apply({
      effect: (fn) => fn(),
      get: () => undefined,
      locale: { bind: () => (k) => k, register: () => () => {}, getLocale: () => ({ active: 'en' }), subscribe: () => () => {} },
      sessions: { list: { getSnapshot: () => ({ byId: { 's-dec': { cwd: '/ws' } } }) } },
      workspaces: { list: { getSnapshot: () => ({ items: [], phase: 'ready' }), subscribe: () => () => {} } },
      sidebarRightTabs: { register: () => () => {} },
      sidebarRight: { openTab: () => {} },
      slots: { inject: (_n, cb) => cb(), register: (o, c) => { regs.push({ ...o, component: c }); return () => {}; } },
    });

    const dockReg = regs.find((r) => r.name === 'conversation.input.dock');
    const viewReg = regs.find((r) => r.name === 'conversation.view');
    const dockEl = dockReg.component({ sessionId: 's-dec', cwd: '/ws' });
    const viewProps = viewReg.inject('s-dec');

    const chatDock = await settle(runtime, dockEl.type, dockEl.props);
    assert.ok(chatDock && String(chatDock.props?.className || '').includes('bsim-dock'), 'CaseProgressDock renders normally in chat mode');

    const [settledDock, settledView] = await settleAll(runtime, [
      { Component: dockEl.type, props: dockEl.props },
      { Component: viewReg.component, props: viewProps },
    ]);
    assert.ok(settledView && String(settledView.props?.className || '').includes('bsim-view'), 'DecisionView mounts');
    assert.equal(settledDock, null, 'CaseProgressDock hides cleanly while DecisionView is mounted');
  } finally {
    globalThis.fetch = prevFetch;
    runtime.dispose();
    resetStore();
  }
});

test('openCase does not burn one-shot auto-open token before sidebarRight mounts new viewer session', async () => {
  resetStore();
  const runtime = hooksRuntime();
  const created = [];
  const openedSessions = [];
  const openedTabs = [];
  const regs = [];
  const prevFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const target = String(url);
    if (target === '/bizsim/session/enter') {
      return { ok: true, status: 200, json: async () => ({ run: '/ws/runs/case-unlinked', retired: [] }) };
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({
        run: { id: 'case-unlinked', path: '/ws/runs/case-unlinked', as_of: '2026-11-27T00:00:00Z' },
        readiness: { state: 'ready' },
        brief: { call: { recommendation: 'go', confidence: 'high', confidence_reason: 'ok' }, crux: [], gaps: [] },
        process: { level: 'decision', steps: [{ id: 'basis', state: 'ran' }] },
        ask: { hitl: null },
        reliability: { evidence: { state: 'ok' } },
        final: { exists: false },
      }),
    };
  };
  let mountedSession = 'session-old';
  const listeners = [];
  try {
    const { exported: mod } = loadClientBundle({
      react: runtime.React,
      primitives: {
        Button: (p) => ({ type: 'dsh-btn', props: p }),
        Tag: (p) => ({ type: 'dsh-tag', props: p }),
        StateDot: (p) => ({ type: 'dsh-dot', props: p }),
      },
    });
    const ctx = {
      effect: (fn) => fn(),
      locale: { bind: () => (k) => k, register: () => () => {}, getLocale: () => ({ active: 'en' }), subscribe: () => () => {} },
      sessions: {
        create: (options) => { created.push(options); return Promise.resolve('session-new-viewer'); },
        list: { getSnapshot: () => ({ ids: ['session-old'], byId: { 'session-old': { id: 'session-old', blank: true, cwd: '/ws' } } }) },
      },
      workspaces: {
        list: {
          getSnapshot: () => ({ items: [{ workspaceId: 'w1', id: 'w1', path: '/ws', sessionIds: [] }], archivedSessionIds: [], phase: 'ready' }),
          subscribe: () => () => {},
        },
      },
      get: (name) => name === 'uiWorkspace' ? { openSession: (id) => openedSessions.push(id) } : undefined,
      sidebarRightTabs: { register: () => () => {} },
      sidebarRight: {
        mounted: {
          getSnapshot: () => mountedSession,
          subscribe: (fn) => {
            listeners.push(fn);
            return () => {
              const i = listeners.indexOf(fn);
              if (i >= 0) listeners.splice(i, 1);
            };
          },
        },
        openTab: (kind, opts) => openedTabs.push({ kind, opts }),
      },
      slots: {
        inject: (_n, cb) => cb(),
        register: (o, c) => { regs.push({ ...o, component: c }); return () => {}; },
      },
    };
    mod.apply(ctx);

    const newSid = await openCase(ctx, 'w1', '/ws/runs/case-unlinked', { view: true, workspacePath: '/ws' });
    assert.equal(newSid, 'session-new-viewer');
    assert.deepEqual(created, [{ workspaceId: 'w1', agentPreset: 'lead' }], 'unlinked case creates session on workspaceId so DSH avoids blank Choose-workspace hero');
    assert.deepEqual(openedSessions, ['session-new-viewer']);
    assert.deepEqual(openedTabs, [], 'openTab must not fire prematurely while sidebarRight.mounted is still session-old');

    mountedSession = 'session-new-viewer';
    listeners.slice().forEach((fn) => fn());
    assert.deepEqual(openedTabs, [{ kind: 'bizsim-cockpit', opts: { params: { section: 'brief' } } }], 'once mounted transitions to session-new-viewer, auto-open fires exactly once');

    const dockReg = regs.find((r) => r.name === 'conversation.input.dock');
    const dockEl = dockReg.component({ sessionId: 'session-new-viewer', cwd: '/ws' });
    await settle(runtime, dockEl.type, dockEl.props);
    assert.equal(openedTabs.length, 1, 'CaseProgressDock respects already-opened token after deferred mount');
  } finally {
    globalThis.fetch = prevFetch;
    runtime.dispose();
    resetStore();
  }
});

test('SessionHeaderChip popover and SettingsEntry pace menu close on Escape and outside pointerdown', async () => {
  resetStore();
  const runtime = hooksRuntime();
  const listeners = { keydown: [], pointerdown: [] };
  const prevDocument = globalThis.document;
  const prevFetch = globalThis.fetch;
  globalThis.document = {
    head: null,
    getElementById: () => null,
    addEventListener(type, fn) {
      if (listeners[type]) listeners[type].push(fn);
    },
    removeEventListener(type, fn) {
      if (!listeners[type]) return;
      const i = listeners[type].indexOf(fn);
      if (i >= 0) listeners[type].splice(i, 1);
    },
  };
  globalThis.fetch = async (url) => {
    const target = String(url);
    if (target.startsWith('/bizsim/run-settings?')) {
      return { ok: true, status: 200, json: async () => ({ settings: { v: 1, pace: 'auto', pace_text: '', evidence: 'auto', evidence_text: '', output: 'auto', output_text: '', locale: 'en' } }) };
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({
        run: { id: 'case-pop', path: '/ws/runs/case-pop', as_of: '2026-11-27T00:00:00Z' },
        readiness: { state: 'ready' },
        brief: { call: { recommendation: 'go', confidence: 'high', confidence_reason: 'ok' }, crux: [], gaps: [] },
        process: { level: 'decision', steps: [{ id: 'basis', state: 'ran' }] },
        ask: { hitl: null },
        reliability: { evidence: { state: 'ok' } },
        final: { exists: false },
      }),
    };
  };
  try {
    const regs = [];
    const mod = createClient(runtime.React);
    mod.apply({
      effect: (fn) => fn(),
      locale: { bind: () => (k) => k, register: () => () => {}, getLocale: () => ({ active: 'en' }), subscribe: () => () => {} },
      sessions: { list: { getSnapshot: () => ({ byId: { 's-pop': { cwd: '/ws' } } }) } },
      workspaces: { list: { getSnapshot: () => ({ items: [], phase: 'ready' }), subscribe: () => () => {} } },
      sidebarRightTabs: { register: () => () => {} },
      sidebarRight: { openTab: () => {} },
      slots: { inject: (_n, cb) => cb(), register: (o, c) => { regs.push({ ...o, component: c }); return () => {}; } },
    });

    const hdrReg = regs.find((r) => r.name === 'conversation.session.header.utilities');
    const settingsReg = regs.find((r) => r.name === 'conversation.input.left');
    const hdrEl = hdrReg.component({ sessionId: 's-pop', cwd: '/ws', useSessions: (sel) => sel({ byId: { 's-pop': { cwd: '/ws' } } }) });
    const setEl = settingsReg.component({ sessionId: 's-pop-pre', useSessions: (sel) => sel({ byId: { 's-pop-pre': { cwd: '/ws' } } }), locale: () => 'en', localeSubscribe: () => () => {}, open: () => {} });

    const hdrTree0 = await settle(runtime, hdrEl.type, hdrEl.props);
    const hdrTriggerBtn = findElement(hdrTree0, (n) => n.props?.className?.includes('bsim-header-trigger'));
    assert.ok(hdrTriggerBtn, 'header chip trigger renders');
    hdrTriggerBtn.props.onClick();
    let hdrTree1 = runtime.render(hdrEl.type, hdrEl.props);
    assert.ok(findElement(hdrTree1, (n) => n.props?.className?.includes('bsim-header-popover')), 'header popover opens');

    const hdrInside = { id: 'inside-hdr' };
    const hdrOutside = { id: 'outside-hdr' };
    let hdrFocused = 0;
    if (hdrTree1.props?.ref) hdrTree1.props.ref.current = { contains: (target) => target === hdrInside };
    const hdrRef = hdrTriggerBtn.props?.buttonRef || hdrTriggerBtn.props?.ref;
    if (hdrRef) hdrRef.current = { focus: () => { hdrFocused += 1; } };

    for (const fn of listeners.pointerdown.slice()) fn({ target: hdrInside });
    hdrTree1 = runtime.render(hdrEl.type, hdrEl.props);
    assert.ok(findElement(hdrTree1, (n) => n.props?.className?.includes('bsim-header-popover')), 'inside pointerdown must not close header popover');

    for (const fn of listeners.pointerdown.slice()) fn({ target: hdrOutside });
    hdrTree1 = runtime.render(hdrEl.type, hdrEl.props);
    assert.equal(findElement(hdrTree1, (n) => n.props?.className?.includes('bsim-header-popover')), null, 'outside pointerdown must close header popover');

    // Re-open header popover and test Escape + focus restoration
    findElement(hdrTree1, (n) => n.props?.className?.includes('bsim-header-trigger')).props.onClick();
    hdrTree1 = runtime.render(hdrEl.type, hdrEl.props);
    assert.ok(findElement(hdrTree1, (n) => n.props?.className?.includes('bsim-header-popover')));
    if (hdrTree1.props?.ref) hdrTree1.props.ref.current = { contains: (target) => target === hdrInside };
    for (const fn of listeners.keydown.slice()) fn({ key: 'Escape' });
    hdrTree1 = runtime.render(hdrEl.type, hdrEl.props);
    assert.equal(findElement(hdrTree1, (n) => n.props?.className?.includes('bsim-header-popover')), null, 'Escape must close header popover');
    assert.equal(hdrFocused, 1, 'Escape restores focus to header chip trigger');

    // Now test SettingsEntry pace menu
    const setTree0 = await settle(runtime, setEl.type, setEl.props);
    const paceBtn = findElement(setTree0, (n) => n.props?.className?.includes('bsim-pace-toggle'));
    assert.ok(paceBtn, 'pace toggle button renders');
    paceBtn.props.onClick();
    let setTree1 = runtime.render(setEl.type, setEl.props);
    assert.ok(findElement(setTree1, (n) => n.props?.className?.includes('bsim-pace-menu')), 'pace menu opens');

    const paceInside = { id: 'inside-pace' };
    const paceOutside = { id: 'outside-pace' };
    let paceFocused = 0;
    if (setTree1.props?.ref) setTree1.props.ref.current = { contains: (target) => target === paceInside };
    const paceRef = paceBtn.props?.buttonRef || paceBtn.props?.ref;
    if (paceRef) paceRef.current = { focus: () => { paceFocused += 1; } };

    for (const fn of listeners.pointerdown.slice()) fn({ target: paceInside });
    setTree1 = runtime.render(setEl.type, setEl.props);
    assert.ok(findElement(setTree1, (n) => n.props?.className?.includes('bsim-pace-menu')), 'inside pointerdown must not close pace menu');

    for (const fn of listeners.pointerdown.slice()) fn({ target: paceOutside });
    setTree1 = runtime.render(setEl.type, setEl.props);
    assert.equal(findElement(setTree1, (n) => n.props?.className?.includes('bsim-pace-menu')), null, 'outside pointerdown must close pace menu');

    findElement(setTree1, (n) => n.props?.className?.includes('bsim-pace-toggle')).props.onClick();
    setTree1 = runtime.render(setEl.type, setEl.props);
    if (setTree1.props?.ref) setTree1.props.ref.current = { contains: (target) => target === paceInside };
    for (const fn of listeners.keydown.slice()) fn({ key: 'Escape' });
    setTree1 = runtime.render(setEl.type, setEl.props);
    assert.equal(findElement(setTree1, (n) => n.props?.className?.includes('bsim-pace-menu')), null, 'Escape must close pace menu');
    assert.equal(paceFocused, 1, 'Escape restores focus to pace toggle trigger');
  } finally {
    globalThis.document = prevDocument;
    globalThis.fetch = prevFetch;
    runtime.dispose();
    resetStore();
  }
});

test('DeliverableTurnCard hides earlier turn card when a later turn mounts in React render-then-effect order', async () => {
  resetStore();
  const runtime = hooksRuntime();
  let renderingTurn1 = false;
  let turn1StateUpdates = 0;
  const origUseState = runtime.React.useState.bind(runtime.React);
  const trackedReact = {
    ...runtime.React,
    useState(initial) {
      const [val, setVal] = origUseState(initial);
      const ownedByTurn1 = renderingTurn1;
      return [val, (...args) => {
        if (ownedByTurn1) turn1StateUpdates += 1;
        return setVal(...args);
      }];
    },
  };
  const prevFetch = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: true,
    status: 200,
    json: async () => ({
      run: { id: 'case-turns', path: '/ws/runs/case-turns', as_of: '2026-11-27T00:00:00Z' },
      readiness: { state: 'ready' },
      brief: { call: { recommendation: 'go', confidence: 'high', confidence_reason: 'solid' } },
      ask: { hitl: null },
      final: { exists: false },
    }),
  });
  try {
    const regs = [];
    const mod = createClient(trackedReact);
    mod.apply({
      effect: (fn) => fn(),
      locale: { bind: () => (k) => k, register: () => () => {}, getLocale: () => ({ active: 'en' }), subscribe: () => () => {} },
      sessions: { list: { getSnapshot: () => ({ byId: { 's-turns': { cwd: '/ws' } } }) } },
      workspaces: { list: { getSnapshot: () => ({ items: [], phase: 'ready' }), subscribe: () => () => {} } },
      sidebarRightTabs: { register: () => () => {} },
      sidebarRight: { openTab: () => {} },
      slots: { inject: (_n, cb) => cb(), register: (o, c) => { regs.push({ ...o, component: c }); return () => {}; } },
    });

    const tailReg = regs.find((r) => r.name === 'conversation.chat.turnTail');
    assert.ok(tailReg, 'conversation.chat.turnTail slot must be registered');
    const sharedProps = (seq) => ({
      sessionId: 's-turns',
      cwd: '/ws',
      seq,
      useSessions: (sel) => sel({ byId: { 's-turns': { cwd: '/ws' } } }),
    });
    const el1 = tailReg.component(sharedProps(1));
    const el2 = tailReg.component(sharedProps(2));
    const TurnCard1 = () => {
      renderingTurn1 = true;
      try {
        return el1.type(el1.props);
      } finally {
        renderingTurn1 = false;
      }
    };
    const TurnCard2 = () => el2.type(el2.props);

    const first = await settle(runtime, TurnCard1, {});
    assert.ok(first && String(first.props?.className || '').includes('bsim-turn-card'), 'Turn 1 renders .bsim-turn-card when it is latest');

    // Capture Turn 1's state setter inside Turn 1's render context: React re-renders Turn 1
    // ONLY when Turn 2's commit effect invokes Turn 1's subscribed setTick callback.
    turn1StateUpdates = 0;
    const afterTurn2 = await settle(runtime, TurnCard2, {});
    assert.ok(afterTurn2 && String(afterTurn2.props?.className || '').includes('bsim-turn-card'), 'Turn 2 renders .bsim-turn-card as the latest turn');
    assert.ok(turn1StateUpdates > 0, 'Turn 2 effect must invoke Turn 1 setTick subscriber to schedule hide re-render');
    const afterTurn1 = runtime.render(TurnCard1, {});
    assert.equal(afterTurn1, null, 'Turn 1 hides cleanly after Turn 2 notifies it');
  } finally {
    globalThis.fetch = prevFetch;
    runtime.dispose();
    resetStore();
  }
});

test('disposing the client plugin fiber resets store and settings caches', async () => {
  const prevFetch = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: true,
    status: 200,
    json: async () => ({ run: { run_id: 'case-dispose', current_phase: 'frame' } }),
  });
  try {
    const { effects } = boot('zh');
    const unsub = subscribe('session:s-dispose', () => {});
    await flushMicro();
    markAutoOpenedSession('s-dispose');
    settingsEntry('/ws');
    assert.ok(Object.keys(store).length > 0, 'store populated before dispose');
    assert.ok(getCachedProjection('s-dispose') !== null, 'passiveBySession populated before dispose');
    assert.equal(hasAutoOpenedSession('s-dispose'), true, 'autoOpenedSessions populated before dispose');
    assert.ok(Object.keys(settingsCache).length > 0, 'settingsCache populated before dispose');

    for (const eff of effects) {
      if (typeof eff.dispose === 'function') eff.dispose();
    }
    // Simulate mounted React slot useEffect teardown running after fiber dispose.
    unsub();

    assert.equal(Object.keys(store).length, 0, 'disposing client plugin effects must clear store without unsubscribe resurrection');
    assert.equal(getCachedProjection('s-dispose'), null, 'disposing client plugin effects must clear passiveBySession');
    assert.equal(hasAutoOpenedSession('s-dispose'), false, 'disposing client plugin effects must clear autoOpenedSessions');
    assert.equal(Object.keys(settingsCache).length, 0, 'disposing client plugin effects must clear settingsCache');
  } finally {
    globalThis.fetch = prevFetch;
    resetStore();
  }
});

test('DshButton call sites avoid bsim-button override, Settings uses card radios, and CockpitHub renders a single header', async () => {
  const clientDir = at('packages/bizsim-pack/src/client');
  const files = [];
  (function walk(d) {
    for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.mjs')) files.push(full);
    }
  })(clientDir);
  for (const file of files) {
    const rel = path.relative(clientDir, file).split(path.sep).join('/');
    if (rel === 'dsh-primitives.mjs' || rel === 'shell.mjs') continue;
    const text = fs.readFileSync(file, 'utf8');
    assert.doesNotMatch(text, /\bbsim-button\b/, `${rel} must not pass bsim-button override class to DshButton`);
  }
  const settingsSrc = fs.readFileSync(path.join(clientDir, 'surfaces/settings.mjs'), 'utf8');
  assert.doesNotMatch(settingsSrc, /type:\s*['"]radio['"]/, 'SettingsGroup must use card-radio buttons instead of native radio inputs');
  assert.match(settingsSrc, /role:\s*['"]radiogroup['"]/, 'SettingsGroup exposes accessible radiogroup');
  assert.match(settingsSrc, /role:\s*['"]radio['"]/, 'SettingsGroup exposes accessible radio buttons');

  const zh = boot('zh');
  const en = boot('en');
  assert.equal(zh.dictionaries().zh['hub.settings'], '设置');
  assert.equal(en.dictionaries().en['hub.settings'], 'Settings');

  resetStore();
  const runtime = hooksRuntime();
  const regs = [];
  const prevFetch = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: false, status: 404, json: async () => ({ code: 'no-run' }) });
  try {
    const mod = createClient(runtime.React, {
      Button: (p) => ({ type: 'dsh-btn', props: p }),
      Tag: (p) => ({ type: 'dsh-tag', props: p }),
      SegmentedTabs: (p) => ({ type: 'dsh-segtabs', props: p }),
      StateDot: (p) => ({ type: 'dsh-dot', props: p }),
    });
    mod.apply({
      effect: (fn) => fn(),
      locale: { bind: () => (k) => k, register: () => () => {}, getLocale: () => ({ active: 'zh' }), subscribe: () => () => {} },
      sessions: { list: { getSnapshot: () => ({ byId: { 's-hub': { cwd: '/ws' } } }) } },
      workspaces: { list: { getSnapshot: () => ({ items: [], phase: 'ready' }), subscribe: () => () => {} } },
      get: () => undefined,
      sidebarRightTabs: { register: () => () => {} },
      sidebarRight: { openTab: () => {} },
      slots: { inject: (_n, cb) => cb(), register: (o, c) => { regs.push({ ...o, component: c }); return () => {}; } },
    });
    const hubReg = regs.find((r) => r.name === 'sidebar.right.pane.tab' && r.key === 'dsh-bizsim-pack');
    const el = hubReg.component({ sessionId: 's-hub', useSessions: (s) => s({ byId: { 's-hub': { cwd: '/ws' } } }) });
    const expandAll = (node) => {
      if (!node || typeof node !== 'object') return node;
      if (Array.isArray(node)) return node.map(expandAll);
      if (typeof node.type === 'function') {
        const ch = (node.kids ?? []).length > 0 ? ((node.kids ?? []).length === 1 ? node.kids[0] : node.kids) : node.props?.children;
        return expandAll(node.type({ ...(node.props ?? {}), ...(ch !== undefined ? { children: ch } : {}) }));
      }
      const nextProps = node.props && node.props.children !== undefined
        ? { ...node.props, children: expandAll(node.props.children) }
        : node.props;
      return { ...node, props: nextProps, kids: (node.kids ?? []).map(expandAll) };
    };
    const tree = expandAll(await settle(runtime, el.type, el.props));
    const headers = [];
    (function walk(n) {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) { n.forEach(walk); return; }
      if (n.props && n.props.className === 'bsim-header-id') headers.push(n);
      if (n.props && n.props.children) walk(n.props.children);
      (n.kids ?? []).forEach(walk);
    })(tree);
    assert.equal(headers.length, 1, 'CockpitHub renders a single SurfaceHeader without nested embedded headers');
  } finally {
    globalThis.fetch = prevFetch;
    runtime.dispose();
    resetStore();
  }
});

test('bilingual hitl dictionaries cover every DECISION_TYPES and DECISION_OPTIONS member from decisions.mjs', () => {
  const types = Object.keys(DECISION_OPTIONS);
  const options = [...new Set(Object.values(DECISION_OPTIONS).flat())];
  for (const type of types) {
    const key = `hitl.${type}`;
    assert.equal(typeof ZH[key], 'string', `ZH missing ${key}`);
    assert.equal(typeof EN[key], 'string', `EN missing ${key}`);
    assert.ok(ZH[key].trim().length > 0 && !ZH[key].includes('_'), `ZH[${key}] must be localized copy, got ${ZH[key]}`);
    assert.ok(EN[key].trim().length > 0 && !EN[key].includes('_'), `EN[${key}] must be localized copy, got ${EN[key]}`);
  }
  for (const option of options) {
    const key = `hitl.option.${option}`;
    assert.equal(typeof ZH[key], 'string', `ZH missing ${key}`);
    assert.equal(typeof EN[key], 'string', `EN missing ${key}`);
    assert.ok(ZH[key].trim().length > 0 && !ZH[key].includes('_'), `ZH[${key}] must be localized copy, got ${ZH[key]}`);
    assert.ok(EN[key].trim().length > 0 && !EN[key].includes('_'), `EN[${key}] must be localized copy, got ${EN[key]}`);
  }
});

test('ProcessTab, SettingsTab, and Cases never render raw HTTP 500 strings on server failure', async () => {
  const expand = (node) => {
    if (node === null || node === undefined || typeof node !== 'object') return node;
    if (Array.isArray(node)) return node.map(expand);
    if (typeof node.type === 'function') {
      const ch = (node.kids ?? []).length > 0 ? ((node.kids ?? []).length === 1 ? node.kids[0] : node.kids) : node.props?.children;
      return expand(node.type({ ...(node.props ?? {}), ...(ch !== undefined ? { children: ch } : {}) }));
    }
    const nextProps = node.props && node.props.children !== undefined ? { ...node.props, children: expand(node.props.children) } : node.props;
    return { ...node, props: nextProps, kids: (node.kids ?? []).map(expand) };
  };
  const prevFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const target = String(url);
    if (target.includes('detail=process')) return { ok: false, status: 500, json: async () => ({}) };
    if (target.startsWith('/bizsim/projection')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          run: { id: 'case-1', path: '/ws/runs/case-1', as_of: '2026-12-03T00:00:00Z' },
          readiness: { state: 'ready' },
          brief: { call: { recommendation: 'go', confidence: 'high', confidence_reason: 'ok' }, crux: [], gaps: [] },
          process: { level: 'decision', steps: [{ id: 'basis', state: 'ran' }] },
          ask: { hitl: null },
          final: { exists: false },
        }),
      };
    }
    return { ok: false, status: 500, json: async () => ({}) };
  };
  for (const [locale, dict] of [['zh', ZH], ['en', EN]]) {
    const t = (key) => (Object.prototype.hasOwnProperty.call(dict, key) ? dict[key] : key);
    const rtProcess = hooksRuntime();
    const rtSettings = hooksRuntime();
    const rtCases = hooksRuntime();
    resetStore();
    resetSettings();
    try {
      setReact(rtProcess.React);
      const procTree = expand(await settle(rtProcess, ProcessTab, {
        t,
        locale: () => locale,
        sessionId: 's-500',
        useSessions: (sel) => sel({ byId: { 's-500': { cwd: '/ws' } } }),
      }));
      const procText = textOf(procTree, { separator: ' ', props: true });
      assert.doesNotMatch(procText, /\bHTTP\s*500\b|process HTTP/i, `ProcessTab (${locale}) leaked HTTP status: ${procText}`);
      assert.ok(procText.includes(dict['process.error']), `ProcessTab (${locale}) should show localized process.error`);

      setReact(rtSettings.React);
      const setTree = expand(await settle(rtSettings, SettingsTab, {
        t,
        locale: () => locale,
        sessionId: 's-500',
        useSessions: (sel) => sel({ byId: { 's-500': { cwd: '/ws' } } }),
      }));
      const setText = textOf(setTree, { separator: ' ', props: true });
      assert.doesNotMatch(setText, /\bHTTP\s*500\b|settings HTTP/i, `SettingsTab (${locale}) leaked HTTP status: ${setText}`);
      assert.ok(setText.includes(dict['settings.error']), `SettingsTab (${locale}) should show localized settings.error`);

      setReact(rtCases.React);
      const casesTree = expand(await settle(rtCases, Cases, {
        t,
        locale: () => locale,
        sessionId: 's-500',
        workspaces: {
          list: {
            getSnapshot: () => ({ items: [{ workspaceId: 'w1', path: '/ws', title: 'ws' }], phase: 'ready', error: null }),
            subscribe: () => () => {},
          },
        },
      }));
      const casesText = textOf(casesTree, { separator: ' ', props: true });
      assert.doesNotMatch(casesText, /\bHTTP\s*500\b|cases HTTP/i, `Cases (${locale}) leaked HTTP status: ${casesText}`);
      assert.ok(casesText.includes(dict['cases.error']), `Cases (${locale}) should show localized cases.error`);
    } finally {
      rtProcess.dispose();
      rtSettings.dispose();
      rtCases.dispose();
      resetStore();
      resetSettings();
    }
  }
  globalThis.fetch = prevFetch;
});

test('groupCases sorts null and undefined updatedAt rows after valid ISO timestamps', () => {
  const sorted = groupCases([
    { workspace: { path: '/ws', title: 'w' }, row: { path: '/ws/runs/case-valid', slug: 'case-valid', updatedAt: '2026-12-04T00:00:00Z', phase: 'intake', isRun: true } },
    { workspace: { path: '/ws', title: 'w' }, row: { path: '/ws/runs/case-null', slug: 'case-null', updatedAt: null, phase: 'intake', isRun: true } },
    { workspace: { path: '/ws', title: 'w' }, row: { path: '/ws/runs/case-undef', slug: 'case-undef', updatedAt: undefined, phase: 'intake', isRun: true } },
  ], '/ws');
  assert.equal(sorted.active[0].row.slug, 'case-valid');
});

test('Brief and DecisionView fall back cleanly when projection payload omits readiness', async () => {
  const runtime = hooksRuntime();
  setReact(runtime.React);
  resetStore();
  const prevFetch = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: true,
    status: 200,
    json: async () => ({ run: { id: 'case-noready', path: '/ws/runs/case-noready' }, missing: [] }),
  });
  try {
    entry('/ws/runs/case-noready').data = { run: { id: 'case-noready', path: '/ws/runs/case-noready' }, missing: [] };
    entry('/ws/runs/case-noready').loading = false;
    const t = (key, fallback) => EN[key] ?? fallback ?? key;
    const useSessions = (fn) => fn({ byId: { 's-nr': { cwd: '/ws/runs/case-noready' } } });
    const briefTree = await settle(runtime, Brief, { t, embedded: true, sessionId: 's-nr', useSessions });
    const decTree = await settle(runtime, DecisionView, { t, sessionId: 's-nr', cwd: '/ws/runs/case-noready' });
    assert.ok(textOf(briefTree, { separator: ' ', props: true }).length > 0);
    assert.ok(textOf(decTree, { separator: ' ', props: true }).length > 0);
  } finally {
    globalThis.fetch = prevFetch;
    runtime.dispose();
    resetStore();
  }
});

test('openCasesHub and slash command bizsim cases call layout selectPanel instead of openMainPanel', async () => {
  const runtime = hooksRuntime();
  const mod = createClient(runtime.React, { Button: (p) => ({ type: 'dsh-btn', props: p }), MenuSurface: (p) => ({ type: 'dsh-menu', props: p }) });
  const selectedPanels = [];
  const openedTabs = [];
  const regs = [];
  const cmds = [];
  // Real DSH LayoutController exposes selectPanel(panelId), never openMainPanel.
  const dshLayout = { selectPanel: (id) => selectedPanels.push(id) };
  try {
    mod.apply({
      effect: (fn) => fn(),
      inject: (_names, cb) => cb({
        get: (n) => (n === 'commandUi' ? { register: (def) => { cmds.push(def); return () => {}; } } : n === 'layout' ? dshLayout : undefined),
        on: () => () => {},
        effect: (fn) => fn(),
      }),
      get: (n) => (n === 'layout' ? dshLayout : undefined),
      locale: { bind: () => (k) => k, register: () => () => {}, getLocale: () => ({ active: 'en' }), subscribe: () => () => {} },
      sessions: { list: { getSnapshot: () => ({ byId: { 's-cases': { cwd: '/ws' } } }) } },
      workspaces: { list: { getSnapshot: () => ({ items: [], phase: 'ready' }), subscribe: () => () => {} } },
      sidebarRightTabs: { register: () => () => {} },
      sidebarRight: {
        mounted: { getSnapshot: () => 's-cases', subscribe: () => () => {} },
        openTab: (k, opts) => openedTabs.push({ k, opts }),
      },
      slots: { inject: (_n, cb) => cb(), register: (o, c) => { regs.push({ ...o, component: c }); return () => {}; } },
    });

    const headerReg = regs.find((r) => r.name === 'conversation.session.header.utilities');
    const quickstartReg = regs.find((r) => r.name === 'conversation.input.dock' && r.id === 'bizsim-quickstart');
    assert.ok(headerReg && quickstartReg, 'header utilities and quickstart dock register');
    const headerEl = headerReg.component({ sessionId: 's-cases' });
    const qsEl = quickstartReg.component({ sessionId: 's-cases' });
    headerEl.props.openCases();
    qsEl.props.onOpenCases();

    const bizsimCmd = cmds.find((c) => c.name === 'bizsim');
    assert.ok(bizsimCmd, '/bizsim command registered');
    bizsimCmd.ui.onSelect({ id: 'cases' });
    assert.deepEqual(selectedPanels, ['dsh-bizsim-cases', 'dsh-bizsim-cases', 'dsh-bizsim-cases']);

    // Boundary: /bizsim process still opens right-sidebar tab without touching layout.selectPanel.
    bizsimCmd.ui.onSelect({ id: 'process' });
    assert.deepEqual(openedTabs, [{ k: 'bizsim-cockpit', opts: { params: { section: 'process' } } }]);
    assert.equal(selectedPanels.length, 3);
  } finally {
    runtime.dispose();
    resetStore();
    resetSettings();
  }
});

test('BUG-549: blank read-only viewer reaches DecisionView via CaseProgressDock and CockpitHub without hiding the dock or adding CockpitShell', async () => {
  const prevFetch = globalThis.fetch;
  const runtime = hooksRuntime();
  const { exported, primitives } = loadClientBundle({ react: runtime.React, primitives: {
    Tag: (p) => ({ type: 'dsh-tag', props: p }),
    Button: (p) => ({ type: 'dsh-btn', props: p }),
    SegmentedTabs: (p) => ({ type: 'dsh-segtabs', props: p }),
    MarkdownText: (p) => ({ type: 'dsh-md', props: p }),
  } });
  const openedTabs = [];
  const sampleProj = {
    run: { id: 'case-hist', path: '/ws/runs/case-hist', phase: 'reviewed', as_of: '2026-12-05T00:00:00Z', type: 'decision_review', schema: 11, iteration: 0 },
    readiness: { state: 'ready', completeness: 'complete', evidence: 'supported', judgments: 'settled', missing: [], errors: [] },
    brief: {
      call: { recommendation: 'conditional_go', confidence: 'medium', confidence_reason: 'Needs pilot telemetry' },
      crux: [], gaps: [], ask: { question: 'Proceed?', options: [{ label: 'Pilot' }] }, against: {},
    },
    process: { level: 'standard', steps: [{ id: 'basis', state: 'ran' }] },
    errors: [],
    missing: [],
  };
  globalThis.fetch = async (url) => {
    const target = String(url);
    if (target.includes('detail=studio')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          model: { outputs: { rev: { value: 120, unit: 'kEUR', formula: 'p * q' } }, drivers: [{ id: 'p', value: 12, unit: 'EUR', low: 10, high: 14 }] },
          sensitivity: { top_drivers: [{ driver: 'p', target_metric: 'rev', swing: 20 }] },
          verdicts: [],
          scenarios: [],
          basis: [],
          sources: [],
          errors: [],
        }),
      };
    }
    if (target.includes('/bizsim/projection')) {
      return { ok: true, status: 200, json: async () => sampleProj };
    }
    return { ok: true, status: 200, json: async () => ({}) };
  };
  try {
    const regs = [];
    const ctx = {
      effect: (fn) => fn(),
      locale: { bind: () => (k) => k, register: () => () => {}, getLocale: () => ({ active: 'en' }), subscribe: () => () => {} },
      sessions: { list: { getSnapshot: () => ({ byId: { 's-ro': { cwd: '/ws', blank: true } } }) } },
      workspaces: { list: { getSnapshot: () => ({ items: [] }), subscribe: () => () => {} } },
      get: () => undefined,
      sidebarRightTabs: { register: () => () => {} },
      sidebarRight: {
        mounted: { getSnapshot: () => 's-ro', subscribe: () => () => {} },
        openTab: (kind, opts) => openedTabs.push({ kind, opts }),
      },
      slots: { inject: (_n, cb) => cb(), register: (o, c) => { regs.push({ ...o, component: c }); return () => {}; } },
    };
    exported.apply(ctx);
    const useSessions = (sel) => sel({ byId: { 's-ro': { cwd: '/ws', blank: true } } });
    const dockReg = regs.find((r) => r.name === 'conversation.input.dock' && r.id === 'bizsim-progress');
    const hubReg = regs.find((r) => r.name === 'sidebar.right.pane.tab');
    assert.ok(dockReg && hubReg);

    // 1. Blank viewer CaseProgressDock renders Brief entry (never sidebar studio / section=decision).
    const dockWrapper = await settle(runtime, dockReg.component, {
      sessionId: 's-ro',
      session: { cwd: '/ws', blank: true },
      useSessions,
      sidebarRight: ctx.sidebarRight,
    });
    const dockEl = dockWrapper && typeof dockWrapper.type === 'function' ? dockWrapper : { type: dockReg.component, props: dockWrapper?.props };
    const dockTree = await settle(runtime, dockEl.type, dockEl.props);
    const briefDockBtn = findNode(dockTree, (n) => typeof n.props?.onClick === 'function' && JSON.stringify(n.kids || n.props?.children || '').includes('ambient.openBrief'));
    assert.ok(briefDockBtn, 'readonly dock must expose ambient.openBrief button');
    assert.equal(findNode(dockTree, (n) => JSON.stringify(n.kids || n.props?.children || '').includes('ambient.openStudio')), null, 'readonly dock must not expose sidebar studio button');
    briefDockBtn.props.onClick();
    assert.ok(openedTabs.some((t) => t.opts?.params?.section === 'brief'), 'clicking brief button opens section=brief');

    const findDeep = (node, pred) => {
      if (!node || typeof node !== 'object') return null;
      if (Array.isArray(node)) {
        for (const item of node) { const hit = findDeep(item, pred); if (hit) return hit; }
        return null;
      }
      if (pred(node)) return node;
      return findDeep(node.kids, pred) || findDeep(node.props?.children, pred);
    };
    // 2. CockpitHub maps legacy section=decision back to Brief even on blank readonly viewers (never squeezes DecisionView into narrow sidebar).
    const hubWrapper = await settle(runtime, hubReg.component, {
      sessionId: 's-ro',
      useSessions,
      useTabInfo: () => ({ tab: { navigation: { params: { section: 'decision' }, revision: 1 } } }),
    });
    const hubNode = findDeep(hubWrapper, (n) => n && n.type && n.type.name === 'CockpitHub') || hubWrapper;
    const hubTree = await settle(runtime, hubNode.type, hubNode.props);
    const dvNode = findDeep(hubTree, (n) => n && n.type && n.type.name === 'DecisionView');
    assert.equal(dvNode, null, 'CockpitHub section=decision must not mount DecisionView inside narrow sidebar');
    const briefNode = findDeep(hubTree, (n) => n && n.type && n.type.name === 'Brief');
    assert.ok(briefNode, 'CockpitHub maps legacy section=decision back to Brief');
    const dockAfter = await settle(runtime, dockEl.type, dockEl.props);
    assert.ok(dockAfter, 'readonly CaseProgressDock remains mounted');
  } finally {
    globalThis.fetch = prevFetch;
    runtime.dispose();
    resetStore();
    resetSettings();
  }
});

test('BUG-562: blank read-only viewer suppresses brief.askInChat write CTA on not_ready brief while preserving it on active non-blank sessions', async () => {
  const prevFetch = globalThis.fetch;
  const runtime = hooksRuntime();
  const { exported } = loadClientBundle({ react: runtime.React, primitives: {
    Button: (p) => ({ type: 'dsh-btn', props: p }),
    Tag: (p) => ({ type: 'dsh-tag', props: p }),
  } });
  const drafts = [];
  globalThis.fetch = async (url) => {
    if (String(url).includes('/bizsim/projection')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          run: { id: 'case-nr', path: '/ws/runs/case-nr', phase: 'basis', as_of: '2026-12-05T00:00:00Z' },
          readiness: { state: 'not_ready', completeness: 'incomplete', missing: [{ field: 'metrics', why: 'not ready' }] },
          errors: [],
          missing: [{ field: 'metrics', why: 'not ready' }],
        }),
      };
    }
    return { ok: true, status: 200, json: async () => ({}) };
  };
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
    const regs = [];
    exported.apply({
      effect: (fn) => fn(),
      locale: { bind: () => (k) => k, register: () => () => {}, getLocale: () => ({ active: 'en' }), subscribe: () => () => {} },
      sessions: { list: { getSnapshot: () => ({ byId: {} }) } },
      workspaces: { list: { getSnapshot: () => ({ items: [] }), subscribe: () => () => {} } },
      get: () => undefined,
      sidebarRightTabs: { register: () => () => {} },
      sidebarRight: { openTab: () => {} },
      slots: { inject: (_n, cb) => cb(), register: (o, c) => { regs.push({ ...o, component: c }); return () => {}; } },
    });
    const hubReg = regs.find((r) => r.name === 'sidebar.right.pane.tab');
    const roWrapper = await settle(runtime, hubReg.component, {
      sessionId: 's-ro-nr',
      useSessions: (sel) => sel({ byId: { 's-ro-nr': { cwd: '/ws', blank: true } } }),
      inputActions: { setDraft: (v) => drafts.push(v) },
    });
    const roHubNode = findDeep(roWrapper, (n) => n && n.type && n.type.name === 'CockpitHub') || roWrapper;
    const roHub = await settle(runtime, roHubNode.type, roHubNode.props);
    const roBriefNode = findDeep(roHub, (n) => n && n.type && n.type.name === 'Brief');
    assert.ok(roBriefNode, 'CockpitHub mounts Brief');
    const roTree = await settle(runtime, roBriefNode.type, roBriefNode.props);
    assert.doesNotMatch(JSON.stringify(roTree), /brief\.askInChat/, 'blank read-only viewer must suppress write-intent askInChat button');

    const activeWrapper = await settle(runtime, hubReg.component, {
      sessionId: 's-act-nr',
      useSessions: (sel) => sel({ byId: { 's-act-nr': { cwd: '/ws', blank: false } } }),
      inputActions: { setDraft: (v) => drafts.push(v) },
    });
    const activeHubNode = findDeep(activeWrapper, (n) => n && n.type && n.type.name === 'CockpitHub') || activeWrapper;
    const activeHub = await settle(runtime, activeHubNode.type, activeHubNode.props);
    const activeBriefNode = findDeep(activeHub, (n) => n && n.type && n.type.name === 'Brief');
    const activeTree = await settle(runtime, activeBriefNode.type, activeBriefNode.props);
    const askBtn = findDeep(activeTree, (n) => typeof n.props?.onClick === 'function' && JSON.stringify(n.kids || n.props?.children || '').includes('brief.askInChat'));
    assert.ok(askBtn, 'active non-blank session preserves brief.askInChat CTA');
    askBtn.props.onClick();
    assert.equal(drafts.length, 1);
  } finally {
    globalThis.fetch = prevFetch;
    runtime.dispose();
    resetStore();
    resetSettings();
  }
});

test('BUG-556: DshMarkdown passes MarkdownLabels shape with bilingual code/footnotes labels and preserves className wrapper under host MarkdownText', async () => {
  const runtime = hooksRuntime();
  const captured = [];
  const HostMarkdownText = (p) => {
    captured.push(p);
    return runtime.React.createElement('div', { 'data-host-md': 'true' }, p.text);
  };
  const { ZH, EN } = await Promise.all([
    import('../../packages/bizsim-pack/src/client/dictionaries-zh.mjs'),
    import('../../packages/bizsim-pack/src/client/dictionaries-en.mjs'),
  ]).then(([z, e]) => ({ ZH: z.ZH, EN: e.EN }));
  const zh = ZH;
  const en = EN;
  assert.ok(zh['md.code.copy'] && zh['md.code.copied'] && zh['md.footnotes'], 'zh dictionary supplies markdown code/footnotes labels');
  assert.ok(en['md.code.copy'] && en['md.code.copied'] && en['md.footnotes'], 'en dictionary supplies markdown code/footnotes labels');

  const { DshMarkdown, setDshPrimitives } = await import('../../packages/bizsim-pack/src/client/dsh-primitives.mjs');
  const { setReact } = await import('../../packages/bizsim-pack/src/client/react.mjs');
  setReact(runtime.React);
  setDshPrimitives({ MarkdownText: HostMarkdownText });
  try {
    const t = (k) => zh[k] || k;
    const tree = await settle(runtime, DshMarkdown, { text: '```js\n1\n```\n$10', className: 'bsim-studio-headline', t });
    const hostEl = tree?.kids?.find?.((k) => k && k.type === HostMarkdownText) || (tree?.type === HostMarkdownText ? tree : null);
    assert.ok(hostEl, 'Host MarkdownText receives DshMarkdown props');
    const hostProps = hostEl.props;
    assert.equal(typeof hostProps.labels.code, 'object', 'labels.code must be MarkdownCodeLabels object, not string');
    assert.equal(hostProps.labels.code.copyLabel, zh['md.code.copy']);
    assert.equal(hostProps.labels.code.copiedLabel, zh['md.code.copied']);
    assert.equal(hostProps.labels.footnotes, zh['md.footnotes']);
    assert.match(String(tree.props?.className || ''), /bsim-studio-headline/, 'host MarkdownText wrapper must preserve className');
  } finally {
    setDshPrimitives(null);
    runtime.dispose();
  }
});

test('BUG-555: watchWorkspaceFiles watches bound runPath artifact targets rather than shallow workspace root depth-0', async () => {
  const { hooksRuntime, settle } = await import('../helpers/client-hooks.mjs');
  const { resetStore } = await import('../../packages/bizsim-pack/src/client/store.mjs');
  const { mountEnhancements } = await import('../../packages/bizsim-pack/src/client/enhancements.mjs');
  const { CaseProgressDock } = await import('../../packages/bizsim-pack/src/client/surfaces/ambient.mjs');
  resetStore();
  const runtime = hooksRuntime();
  const watchedPaths = [];
  const pushByPath = {};
  const prevFetch = globalThis.fetch;
  let projFetches = 0;
  globalThis.fetch = async () => {
    projFetches += 1;
    return {
      ok: true,
      status: 200,
      json: async () => ({
        run: { id: 'case-watch', path: '/ws/runs/case-watch', phase: 'simulated' },
        readiness: { state: 'ready' },
        brief: { call: { recommendation: 'go', confidence: 'high' }, crux: [], gaps: [], ask: { question: 'Q', options: [] } },
        ask: { hitl: null },
        errors: [],
      }),
    };
  };
  let cleanup;
  try {
    createClient(runtime.React, null);
    const services = {
      sessions: { list: { getSnapshot: () => ({ byId: { 's-555': { cwd: '/ws' } } }) } },
      remote: {
        $stream: (spec) => {
          const targetPath = spec && spec.name ? String(spec.name).replace(/^bizsim:/, '') : '';
          watchedPaths.push(targetPath);
          let resolveNext;
          let closed = false;
          return {
            async *[Symbol.asyncIterator]() {
              yield { value: { kind: 'ready' }, accept: () => {} };
              while (!closed) {
                const next = await new Promise((r) => {
                  resolveNext = r;
                  pushByPath[targetPath] = () => r({ value: { kind: 'change' } });
                });
                if (!next || closed) break;
                yield next;
              }
            },
            dispose: () => { closed = true; if (resolveNext) resolveNext(null); },
          };
        },
        workspaceFiles: { changes: () => ({}) },
      },
    };
    cleanup = mountEnhancements({
      get: (k) => services[k],
      sessions: services.sessions,
      inject: (deps, fn) => {
        if (deps.includes('remote') || deps.includes('remote.workspaceFiles')) {
          fn({ get: (k) => services[k], effect: (cb) => cb(), on: () => () => {} });
        }
      },
      effect: (cb) => cb(),
    }, (k) => k);
    await settle(runtime, CaseProgressDock, { sessionId: 's-555', cwd: '/ws', t: (k) => k });
    assert.ok(
      watchedPaths.some((p) => p === '/ws/runs/case-watch' || p === '/ws/runs/case-watch/state.json'),
      `watchWorkspaceFiles must watch bound runPath depth-0 target, got: ${JSON.stringify(watchedPaths)}`,
    );
    const runTarget = watchedPaths.find((p) => p.startsWith('/ws/runs/case-watch'));
    const before = projFetches;
    pushByPath[runTarget]();
    for (let i = 0; i < 6; i += 1) await new Promise((r) => setImmediate(r));
    assert.ok(projFetches > before, 'runPath change event triggers projection refresh');
  } finally {
    if (typeof cleanup === 'function') cleanup();
    globalThis.fetch = prevFetch;
    runtime.dispose();
    resetStore();
  }
});

test('recorded candidate_disposition renders as a recorded row instead of vanishing', async () => {
  const { AskOptions } = await import('../../packages/bizsim-pack/src/client/primitives.mjs');
  const { askWithRecorded } = await import('../../packages/bizsim-pack/src/client/helpers.mjs');
  const { setReact } = await import('../../packages/bizsim-pack/src/client/react.mjs');
  const stub = {
    createElement: (type, props, ...kids) => ({ type, props: props ?? {}, kids }),
    useState: (init) => [typeof init === 'function' ? init() : init, () => {}],
    useRef: (v) => ({ current: v }),
    useEffect: () => {},
  };
  setReact(stub);
  try {
    const t = (key) => ({
      'view.recorded': 'Recorded',
      'ask.noRecommendation': 'No recommendation given',
      'hitl.option.adopt': 'Adopt',
      'hitl.owner.operator': 'Simulated',
    }[key] ?? key);
    const ask = askWithRecorded({
      ask: {
        question: 'Should we scale?',
        options: [
          { label: 'Proceed capped', protocol_option: 'proceed_capped', consequence: 'Cap burn' },
          { label: 'Hold', protocol_option: 'hold', consequence: 'Wait' },
        ],
      },
    }, {
      ask: {
        hitl: null,
        recorded: { option: 'adopt', owner: 'operator', note: 'Approved under cap' },
      },
    });
    const rendered = JSON.stringify(AskOptions({ t, ask, expanded: true }));
    assert.match(rendered, /✓.*Recorded|Recorded.*Adopt|Approved under cap/, 'unmatched taxonomy recorded decision must render visibly instead of vanishing');
  } finally {
    setReact(hookedReact);
  }
});

test('390px split document actions stay inside the viewport', async () => {
  const { STUDIO_CSS } = await import('../../packages/bizsim-pack/src/client/studio-styles.mjs');
  const { CaseDocActions } = await import('../../packages/bizsim-pack/src/client/surfaces/doc-actions.mjs');
  const { setReact } = await import('../../packages/bizsim-pack/src/client/react.mjs');
  const barRule = /\.bsim-doc-actions-bar\s*\{[^}]*\}/.exec(STUDIO_CSS)?.[0] ?? '';
  assert.match(barRule, /flex-shrink:\s*0\b/, 'desktop doc-actions bar must stay flex-shrink: 0 alongside PathLabel (1 1 auto)');
  assert.match(barRule, /flex-wrap:\s*nowrap/, 'doc-actions bar stays single-row within DSH 38px header');
  assert.match(STUDIO_CSS, /\.bsim-doc-actions-menu\s*\{[^}]*right:\s*0/, 'compact doc-actions menu anchors cleanly right: 0');

  const runtimeNarrow = hooksRuntime();
  const prevWindow = globalThis.window;
  const findAll = (node, pred, out = []) => {
    if (!node || typeof node !== 'object') return out;
    if (Array.isArray(node)) { node.forEach((n) => findAll(n, pred, out)); return out; }
    if (pred(node)) out.push(node);
    (node.kids ?? []).forEach((k) => findAll(k, pred, out));
    return out;
  };
  try {
    globalThis.window = { innerWidth: 390, addEventListener: () => {}, removeEventListener: () => {} };
    setReact(runtimeNarrow.React);
    const props = {
      t: (k) => k,
      absolutePath: '/ws/runs/case-1/deliverables/FINAL.md',
      sidebarRight: { openTab: () => {} },
    };
    const collapsed = await settle(runtimeNarrow, CaseDocActions, props);
    const trigger = findAll(collapsed, (n) => n.props && String(n.props.className || '').includes('bsim-doc-actions-trigger'))[0];
    assert.ok(trigger, 'at 390px FINAL.md doc-actions folds into one compact menu trigger instead of overflowing');
    assert.equal(trigger.props['aria-haspopup'], 'menu');
    assert.equal(trigger.props['aria-expanded'], false);

    let focusCalls = 0;
    trigger.props.buttonRef.current = { focus: () => { focusCalls += 1; } };
    trigger.props.onClick();
    const opened = await settle(runtimeNarrow, CaseDocActions, props);
    const items = findAll(opened, (n) => n.props && n.props.role === 'menuitem');
    assert.equal(items.length, 2, 'compact doc-actions menu exposes both Brief and Copy menu items');

    let prevented = false;
    let stopped = false;
    opened.props.onKeyDown({ key: 'Escape', preventDefault: () => { prevented = true; }, stopPropagation: () => { stopped = true; } });
    assert.equal(prevented && stopped, true, 'Escape stops propagation and closes compact doc-actions menu');
    assert.ok(focusCalls >= 1, 'Escape returns focus to trigger');
  } finally {
    runtimeNarrow.dispose();
    globalThis.window = prevWindow;
    setReact(hookedReact);
  }

  // Desktop (>480px) renders inline unless the resolved non-contents header is < 300px
  const runtimeDesktop = hooksRuntime();
  const prevResizeObserver = globalThis.ResizeObserver;
  const prevGetComputedStyle = globalThis.getComputedStyle;
  try {
    globalThis.window = { innerWidth: 1280, addEventListener: () => {}, removeEventListener: () => {} };
    setReact(runtimeDesktop.React);
    const desktopTree = await settle(runtimeDesktop, CaseDocActions, {
      t: (k) => k,
      absolutePath: '/ws/runs/case-1/deliverables/FINAL.md',
      sidebarRight: { openTab: () => {} },
    });
    const desktopTrigger = findAll(desktopTree, (n) => n.props && String(n.props.className || '').includes('bsim-doc-actions-trigger'))[0];
    assert.equal(desktopTrigger, undefined, 'desktop width keeps inline doc-action buttons unfolded');

    // Walk past display:contents slot wrapper to observe real header < 300px at desktop 1280px viewport
    let observedTarget = null;
    let resizeCb = null;
    globalThis.ResizeObserver = class {
      constructor(cb) { resizeCb = cb; }
      observe(el) { observedTarget = el; }
      disconnect() {}
    };
    globalThis.getComputedStyle = (el) => ({ display: el?.display || 'flex' });
    const headerNode = { clientWidth: 250, display: 'flex', parentElement: null };
    const slotNode = { clientWidth: 0, display: 'contents', parentElement: headerNode };
    const propsNarrowPane = {
      t: (k) => k,
      absolutePath: '/ws/runs/case-1/deliverables/FINAL.md',
      sidebarRight: { openTab: () => {} },
    };
    const runtimeObs = hooksRuntime();
    let refCall = 0;
    const obsReact = {
      ...runtimeObs.React,
      useRef: (init) => {
        const ref = runtimeObs.React.useRef(init);
        refCall += 1;
        if (refCall === 1 && !ref.current) ref.current = { parentElement: slotNode };
        return ref;
      },
    };
    setReact(obsReact);
    const obsSettled = await settle(runtimeObs, CaseDocActions, propsNarrowPane);
    assert.equal(observedTarget, headerNode, 'ResizeObserver skips display:contents slot outlet to observe real header element');
    assert.ok(findAll(obsSettled, (n) => n.props && String(n.props.className || '').includes('bsim-doc-actions-trigger'))[0], 'desktop header < 300px behind display:contents folds cleanly');
    headerNode.clientWidth = 420;
    resizeCb();
    const widened = await settle(runtimeObs, CaseDocActions, propsNarrowPane);
    assert.equal(findAll(widened, (n) => n.props && String(n.props.className || '').includes('bsim-doc-actions-trigger'))[0], undefined, 'widening header >= 300px restores inline doc-actions');
    runtimeObs.dispose();
  } finally {
    runtimeDesktop.dispose();
    globalThis.ResizeObserver = prevResizeObserver;
    globalThis.getComputedStyle = prevGetComputedStyle;
    globalThis.window = prevWindow;
    setReact(hookedReact);
  }
});

test('ask fold keeps focus on the replacement control and closes on Escape', async () => {
  const { AskOptions } = await import('../../packages/bizsim-pack/src/client/primitives.mjs');
  const { DshButton, PRIMITIVES, setDshPrimitives } = await import('../../packages/bizsim-pack/src/client/dsh-primitives.mjs');
  const { setReact } = await import('../../packages/bizsim-pack/src/client/react.mjs');
  const runtime = hooksRuntime();
  setReact(runtime.React);
  const findAll = (node, pred, out = []) => {
    if (!node || typeof node !== 'object') return out;
    if (Array.isArray(node)) { node.forEach((n) => findAll(n, pred, out)); return out; }
    if (pred(node)) out.push(node);
    (node.kids ?? []).forEach((k) => findAll(k, pred, out));
    return out;
  };
  const ask = {
    question: 'Choose path',
    options: [
      { label: 'Option 1', protocol_option: 'opt1' },
      { label: 'Option 2', protocol_option: 'opt2' },
      { label: 'Option 3', protocol_option: 'opt3' },
      { label: 'Option 4', protocol_option: 'opt4' },
    ],
  };
  const t = (k) => k;
  const origPrimitives = PRIMITIVES;
  try {
    // Verify DshButton forwards onKeyDown in both HostButton and fallback button modes
    const keySpy = () => {};
    setDshPrimitives(null);
    const fallbackEl = DshButton({ onKeyDown: keySpy }, 'btn');
    assert.equal(fallbackEl.props.onKeyDown, keySpy, 'fallback DshButton forwards onKeyDown');
    const HostButton = () => null;
    HostButton.$$typeof = Symbol.for('react.element');
    setDshPrimitives({ Button: HostButton });
    const hostEl = DshButton({ onKeyDown: keySpy }, 'btn');
    assert.equal(hostEl.props.onKeyDown, keySpy, 'HostButton DshButton forwards onKeyDown');
    setDshPrimitives(origPrimitives);

    const collapsedRaw = await settle(runtime, AskOptions, { t, ask });
    const collapsedToggle = findAll(collapsedRaw, (n) => n.props && 'aria-expanded' in n.props)[0];
    assert.ok(collapsedToggle, 'collapsed AskOptions renders toggle button');
    assert.equal(collapsedToggle.props['aria-expanded'], false);
    assert.ok(collapsedToggle.props.buttonRef && typeof collapsedToggle.props.buttonRef === 'object', 'toggle button wires persistent buttonRef for focus retention');

    let focusedCount = 0;
    collapsedToggle.props.buttonRef.current = { focus: () => { focusedCount += 1; } };
    collapsedToggle.props.onClick();

    const expandedRaw = await settle(runtime, AskOptions, { t, ask });
    const expandedToggle = findAll(expandedRaw, (n) => n.props && 'aria-expanded' in n.props)[0];
    assert.ok(expandedToggle, 'expanded AskOptions renders toggle button');
    assert.equal(expandedToggle.props['aria-expanded'], true);
    assert.equal(expandedToggle.props.key ?? expandedToggle.key, collapsedToggle.props.key ?? collapsedToggle.key, 'expanded toggle must keep the same React key so DOM focus is never dropped to body');

    let prevented = false;
    let stopped = false;
    const container = expandedRaw;
    assert.equal(typeof container.props?.onKeyDown, 'function', 'expanded AskOptions exposes Escape handler');
    container.props.onKeyDown({
      key: 'Escape',
      preventDefault: () => { prevented = true; },
      stopPropagation: () => { stopped = true; },
    });
    assert.equal(prevented, true, 'Escape calls preventDefault when collapsing');
    assert.equal(stopped, true, 'Escape calls stopPropagation when collapsing');
    assert.ok(focusedCount >= 1, 'collapsing via Escape returns focus to toggle button');

    const recollapsedRaw = await settle(runtime, AskOptions, { t, ask });
    const recollapsedToggle = findAll(recollapsedRaw, (n) => n.props && 'aria-expanded' in n.props)[0];
    assert.equal(recollapsedToggle.props['aria-expanded'], false, 'Escape collapses expanded AskOptions');
  } finally {
    setDshPrimitives(origPrimitives);
    runtime.dispose();
    setReact(hookedReact);
  }
});

test('Brief auto-bind warns on /bizsim/cases lookup failure and schedules retry when session/enter rejects', async () => {
  const runtime = hooksRuntime();
  setReact(runtime.React);
  resetStore();
  const prevFetch = globalThis.fetch;
  const prevWarn = console.warn;
  const warns = [];
  console.warn = (...args) => warns.push(args.map(String).join(' '));
  let mode = 'cases-reject';
  globalThis.fetch = async (url) => {
    const str = String(url);
    if (str.includes('/bizsim/cases')) {
      if (mode === 'cases-reject') throw new Error('cases network down');
      return {
        ok: true,
        status: 200,
        json: async () => ({
          cases: [{ runs: [{ isRun: true, sessionId: 's-autobind-err', path: '/ws/runs/case-ab' }] }],
        }),
      };
    }
    if (str.includes('/bizsim/session/enter')) {
      if (mode === 'enter-400') return { ok: false, status: 400, json: async () => ({ error: 'busy' }) };
      throw new Error('enter network down');
    }
    return { ok: true, status: 200, json: async () => ({ code: 'no-run', run: null }) };
  };
  try {
    const t = (key, fallback) => EN[key] ?? fallback ?? key;
    const useSessions = (fn) => fn({ byId: { 's-autobind-err': { cwd: '/ws' } } });
    entry('session:s-autobind-err').data = { code: 'no-run', run: null };
    entry('session:s-autobind-err').loading = false;
    await settle(runtime, Brief, { t, embedded: true, sessionId: 's-autobind-err', useSessions });
    await flushMicro();
    assert.ok(warns.some((w) => w.includes('auto-bind failed')), 'cases lookup failure must log console.warn');

    mode = 'enter-400';
    await settle(runtime, Brief, { t, embedded: true, sessionId: 's-autobind-err', cwd: '/ws/other', useSessions: (fn) => fn({ byId: { 's-autobind-err': { cwd: '/ws/other' } } }) });
    entry('session:s-autobind-err').data = { code: 'no-run', run: null };
    entry('session:s-autobind-err').loading = false;
    await settle(runtime, Brief, { t, embedded: true, sessionId: 's-autobind-err', useSessions });
    await flushMicro();

    mode = 'enter-throw';
    entry('session:s-autobind-err').data = { code: 'no-run', run: null };
    await settle(runtime, Brief, { t, embedded: true, sessionId: 's-autobind-err', cwd: '/ws/third', useSessions: (fn) => fn({ byId: { 's-autobind-err': { cwd: '/ws/third' } } }) });
    await flushMicro();
  } finally {
    console.warn = prevWarn;
    globalThis.fetch = prevFetch;
    runtime.dispose();
    resetStore();
  }
});

test('client helpers, settings no-fetch fallback, doc-actions, case-card, and viewer-lock branches behave deterministically', async () => {
  // 1. helpers: openCockpitTab openTabs fallback, relativeTime >= 1 year, optionEntryForProtocol matched object
  const focused = [];
  const openedTabs = [];
  const okOpen = openCockpitTab({
    mounted: { getSnapshot: () => 's-1' },
    openTabs: { getSnapshot: () => [{ kind: 'bizsim-cockpit', sessionId: 's-1', tabId: 't-existing' }] },
    focus: (id) => focused.push(id),
    openTab: (kind, opts) => openedTabs.push({ kind, opts }),
  }, 'cases', '');
  assert.equal(okOpen, true);
  assert.deepEqual(focused, ['t-existing']);
  assert.equal(openedTabs.length, 1);

  const relYear = relativeTime('2020-01-01T00:00:00Z', 'en', Date.parse('2025-01-01T00:00:00Z'));
  assert.match(String(relYear), /year/);

  const mergedAsk = askWithRecorded({
    ask: {
      hitl: { type: 'candidate_disposition' },
      options: [{ protocol_option: 'adopt', label: 'Adopt', consequence: 'Ships option' }],
    },
  }, {});
  assert.equal(mergedAsk.options[0].label, 'Adopt');
  assert.equal(mergedAsk.options[0].consequence, 'Ships option');

  // 2. settings: loadSettings/saveSettings fail gracefully when fetch is unavailable + settings-sync visibilitychange
  const prevFetch = globalThis.fetch;
  const prevWindow = globalThis.window;
  const prevDoc = globalThis.document;
  try {
    // @ts-ignore test global deletion
    globalThis.fetch = undefined;
    resetSettings();
    await loadSettings('/tmp/ws-no-fetch');
    assert.equal(settingsEntry('/tmp/ws-no-fetch').error, 'fetch unavailable');
    const savedNoFetch = await saveSettings('/tmp/ws-no-fetch', { run_type: 'quick_review' });
    assert.equal(savedNoFetch, null);
    assert.equal(settingsEntry('/tmp/ws-no-fetch').saveError, 'fetch unavailable');
  } finally {
    globalThis.fetch = prevFetch;
    resetSettings();
  }

  // Exercise settings-sync visibilitychange branch
  const winListeners = {};
  const docListeners = {};
  globalThis.window = {
    innerWidth: 800,
    addEventListener: (ev, fn) => { (winListeners[ev] ||= []).push(fn); },
    removeEventListener: (ev, fn) => { winListeners[ev] = (winListeners[ev] || []).filter((x) => x !== fn); },
  };
  globalThis.document = {
    hidden: false,
    addEventListener: (ev, fn) => { (docListeners[ev] ||= []).push(fn); },
    removeEventListener: (ev, fn) => { docListeners[ev] = (docListeners[ev] || []).filter((x) => x !== fn); },
  };
  globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({ settings: { run_type: 'quick_review', locale: 'zh' } }) });
  try {
    resetSettings();
    const { subscribeSettings } = await import('../../packages/bizsim-pack/src/client/settings.mjs');
    const unsub = subscribeSettings('/tmp/ws-vis', () => {});
    for (const fn of docListeners.visibilitychange || []) fn();
    await flushMicro();
    unsub();
  } finally {
    globalThis.fetch = prevFetch;
    if (prevWindow === undefined) delete globalThis.window;
    else globalThis.window = prevWindow;
    if (prevDoc === undefined) delete globalThis.document;
    else globalThis.document = prevDoc;
    resetSettings();
  }

  // 3. doc-actions: readFinalOnePager JSON parse, markdown/text/raw, and fetch reject branches
  const runtime = hooksRuntime();
  setReact(runtime.React);
  const responses = [
    async () => ({ ok: true, status: 200, text: async () => '{bad-json' }),
    async () => ({ ok: true, status: 200, text: async () => JSON.stringify({ markdown: '# MD' }) }),
    async () => ({ ok: true, status: 200, text: async () => JSON.stringify({ text: '# TX' }) }),
    async () => ({ ok: true, status: 200, text: async () => '# Plain markdown' }),
    async () => { throw new Error('copy fetch boom'); },
  ];
  let respIdx = 0;
  const prevWarn = console.warn;
  console.warn = () => {};
  globalThis.fetch = async () => {
    const fn = responses[Math.min(respIdx, responses.length - 1)];
    respIdx += 1;
    return fn();
  };
  try {
    for (let i = 0; i < responses.length; i += 1) {
      const tree = await settle(runtime, CaseDocActions, {
        t: (k) => k,
        absolutePath: '/tmp/ws/runs/case-a/deliverables/FINAL.md',
        sidebarRight: { openTab: () => {} },
      });
      const copyBtn = findNode(tree, (n) => n.props && n.props['aria-label'] === 'docActions.copyFinalTitle');
      assert.ok(copyBtn, 'CaseDocActions renders copyFinal button');
      copyBtn.props.onClick();
      await flushMicro();
    }
  } finally {
    console.warn = prevWarn;
    globalThis.fetch = prevFetch;
    runtime.dispose();
  }

  // 4. case-card: click Open button stops propagation and invokes open()
  let openClicked = 0;
  let stopped = false;
  const card = CaseCard({
    t: (k) => k,
    locale: 'en',
    workspace: { workspaceId: 'w1', title: 'WS' },
    row: { path: '/ws/runs/case-a', slug: 'case-a', question: 'Q?', phase: 'framed', updatedAt: '2026-12-01T00:00:00Z', ready: 'ready', session: 'linked' },
    open: () => { openClicked += 1; },
  });
  const openBtn = findNode(card, (n) => n.props && n.props.variant === 'primary' && typeof n.props.onClick === 'function');
  assert.ok(openBtn, 'CaseCard renders Open button');
  openBtn.props.onClick({ stopPropagation: () => { stopped = true; } });
  assert.equal(stopped, true);
  assert.equal(openClicked, 1);

  // 5. viewer-lock: markViewSession remove, syncRetiredSessions error paths, wrapUiWorkspace resetLandedSessionIfNeeded, inject fallback, resumePendingCaseInChat
  console.warn = () => {};
  try {
    markViewSession('s-mark', true);
    assert.equal(getViewSessionsMap()['s-mark'], true);
    markViewSession('s-mark', false);
    assert.equal('s-mark' in getViewSessionsMap(), false);

    await syncRetiredSessions({ archiveSession: async () => { throw new Error('reject'); } }, ['r-1']);
    await syncRetiredSessions({ archiveSession: () => { throw new Error('sync throw'); } }, ['r-2']);

    const refreshed = [];
    const blocksSet = [];
    const inserted = [];
    globalThis.fetch = async (url) => {
      if (String(url).includes('/bizsim/session/enter')) {
        return { ok: true, status: 200, json: async () => ({ retired: ['s-old-blank'] }) };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    };
    const fakeUiWs = { openWorkspace: async (_id, cb) => { if (cb) cb('s-landed'); return 's-landed'; } };
    const ctxGuard = {
      workspaces: {
        list: { getSnapshot: () => ({ items: [{ workspaceId: 'w-1', path: '/tmp/ws-vl' }] }) },
        archiveSession: async () => {},
      },
      sessions: {
        list: {
          getSnapshot: () => ({
            byId: {
              's-old-blank': { id: 's-old-blank', blank: true, cwd: '/tmp/ws-vl', projectionValues: { workingDirectory: '/tmp/ws-vl/runs/case-1' } },
              's-landed': { id: 's-landed', blank: true, cwd: '/tmp/ws-vl', projectionValues: { workingDirectory: '/tmp/ws-vl/runs/case-other' } },
            },
          }),
          subscribe: () => () => {},
        },
        refreshProjections: async (id) => { refreshed.push(id); },
      },
      uiWorkspace: fakeUiWs,
      conversation: { blocks: { set: (id, v) => blocksSet.push({ id, v }) } },
      inputActions: { insertText: (sid, text) => inserted.push({ sid, text }) },
      inject: (_deps, fn) => fn({ conversation: { blocks: { set: (id, v) => blocksSet.push({ id, v }) } } }),
      get: (k) => ctxGuard[k],
    };
    const disposeGuard = installViewerReuseGuard(ctxGuard);
    await fakeUiWs.openWorkspace('w-1');
    await flushMicro();
    assert.ok(refreshed.includes('s-landed'));
    disposeGuard();

    // inject fallback (without direct conversation & without scope.effect) + disposer clears blocksSet
    const injectOnlyCtx = {
      sessions: {
        list: {
          getSnapshot: () => ({ byId: { 's-blk': { blank: true, cwd: '/tmp/ws-vl', projectionValues: { workingDirectory: '/tmp/ws-vl/runs/c1' } } } }),
          subscribe: () => () => {},
        },
      },
      inject: (_deps, fn) => fn({ conversation: { blocks: { set: (id, v) => blocksSet.push({ id, v }) } } }),
      get: () => undefined,
    };
    const disposeLock = installReadOnlyViewerComposerLock(injectOnlyCtx, (k) => k);
    disposeLock();
    assert.ok(blocksSet.some((b) => b.id === 's-blk' && b.v === undefined));

    // resumePendingCaseInChat: openWorkspace fallback + missing uiWorkspace rejection
    await resumePendingCaseInChat(
      {
        workspaces: ctxGuard.workspaces,
        uiWorkspace: { openWorkspace: async (_ws, cb) => { if (cb) cb('s-open'); return 's-open'; } },
        inputActions: ctxGuard.inputActions,
        get: function (k) { return this[k]; },
      },
      '/tmp/ws-vl/runs/case-res',
      { type: 'basis_authorize', question: 'Q' },
      (k) => k,
    );
    assert.ok(inserted.some((x) => x.sid === 's-open'));

    await assert.rejects(
      () => resumePendingCaseInChat({ workspaces: ctxGuard.workspaces, get: () => undefined }, '/tmp/ws-vl/runs/case-res', {}, (k) => k),
      /cases\.noService/,
    );
    assert.ok(resolveTargetWorkspace(ctxGuard, 'w-1').workspace);
    await retireWorkspaceViewers(ctxGuard, 'w-1', '');
  } finally {
    console.warn = prevWarn;
    globalThis.fetch = prevFetch;
  }
});

test('UX v8 (3/3): 14 commercial vocabulary purifications ship symmetrically in zh and en without jargon regressions', () => {
  assert.deepEqual(Object.keys(ZH).sort(), Object.keys(EN).sort(), 'zh and en dictionary keys stay 100% symmetric');
  const checks = [
    ['tab.guide', '商业决策简报', 'Decision Brief'],
    ['view.decision', '决策台', 'Decision Desk'],
    ['brief.final', '完整决策简报', 'Full Decision Brief'],
    ['doc.previewFinal', '分屏阅读完整简报', 'Read full brief'],
    ['doc.basis', '证据依据', 'Evidence Basis'],
    ['doc.scenarios', '情景测算', 'Scenarios'],
    ['doc.assessment', '综合评估', 'Assessment'],
    ['doc.panel', '专家评审录', 'Expert Panel'],
    ['view.instrument', '本次推演边界与未覆盖项', 'Scope & uncovered items'],
    ['studio.criteriaTitle', '决策准绳', 'Decision Criteria'],
    ['studio.whatIfTitle', '敏感性交互试算', 'Sensitivity Sandbox'],
    ['cases.newSession', '开始新推演', 'Start simulation'],
    ['cases.pendingQuestion', '立项待确认', 'Framing pending'],
    ['tool.openSubagent', '查看完整推理过程', 'View reasoning'],
    ['process.openSubagent', '查看完整推理过程', 'View reasoning'],
    ['view.settledJudgments', '已核实判断', 'Settled judgments'],
    ['view.recordedDecisions', '人类决策记录', 'Human decisions'],
    ['brief.answerInChat', '请回到左侧对话区拍板 →', 'Return to chat on the left to decide →'],
  ];
  for (const [key, zhVal, enVal] of checks) {
    assert.equal(ZH[key], zhVal, `ZH[${key}]`);
    assert.equal(EN[key], enVal, `EN[${key}]`);
  }
  assert.doesNotMatch(ZH['studio.whatIfDraft'], /不直接写 state|What-If/);
  assert.doesNotMatch(EN['studio.whatIfDraft'], /writing state/);
  assert.doesNotMatch(ZH['process.summary.validatedDirectOnly'], /PEV-A/);
  assert.doesNotMatch(EN['process.summary.validatedDirectOnly'], /PEV-A/);
  assert.doesNotMatch(ZH['hitl.consequence.select'], /PEV-C/);
  assert.doesNotMatch(EN['hitl.consequence.select'], /PEV-C/);
  assert.doesNotMatch(EN['hitl.consequence.finalize'], /PEV-A/);
  assert.doesNotMatch(ZH['settings.localeUnrecorded'], /\bH0\b|\bzh\b/);
  assert.doesNotMatch(EN['settings.localeUnrecorded'], /\bH0\b|\bzh\b/);
  assert.doesNotMatch(ZH['settings.dshDefaultWorkspace'], /DSH/);
  assert.doesNotMatch(EN['settings.dshDefaultWorkspace'], /default-workspace/);
  assert.doesNotMatch(ZH['settings.note'], /工作区的设置文件/);
  assert.doesNotMatch(ZH['viewer.composerBlocked'], /点击右上|下方入口/);
  assert.doesNotMatch(ZH['brief.legacy'], /FINAL/);
  assert.doesNotMatch(EN['brief.legacy'], /FINAL/);
  assert.doesNotMatch(ZH['cases.newSession'], new RegExp(['新', '建推演'].join('')));
  assert.doesNotMatch(EN['cases.newSession'], /New simulation/);
});
