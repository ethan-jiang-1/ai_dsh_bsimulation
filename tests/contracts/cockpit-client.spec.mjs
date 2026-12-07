import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { PHASES, RUN_TYPES } from '../../packages/bizsim-pack/src/lib/state.mjs';
import { DECISION_TYPES } from '../../packages/bizsim-pack/src/lib/ledger.mjs';
import { ROOT, at } from '../helpers/paths.mjs';
import { hookedReact, loadClientBundle, textOf } from '../helpers/client-bundle.mjs';
import { childrenOf, hooksRuntime, settle, settleAll, withInertHooks } from '../helpers/client-hooks.mjs';
import {
  BUNDLE,
  CASE_ROWS,
  PACKAGE,
  boot,
  cardNodes,
  casesFetch,
  clientHarness,
  decisionContext,
  expand,
  findElement,
  findNode,
  flatText,
  flushMicro,
  loadBundle,
  mountTab,
} from '../helpers/cockpit-client-fixture.mjs';
import { entry, getCachedProjection, hasAutoOpenedSession, load, markAutoOpenedSession, resetStore, store, subscribe } from '../../packages/bizsim-pack/src/client/contract/store.ts';
import { settingsCache, settingsEntry, loadSettings, saveSettings, resetSettings } from '../../packages/bizsim-pack/src/client/contract/settings.ts';
import { apply, inject } from '../../packages/bizsim-pack/src/client/index.ts';
import { setDshPrimitives } from '../../packages/bizsim-pack/src/client/contract/dsh-primitives.tsx';
import { askWithRecorded, openCockpitTab, relativeTime } from '../../packages/bizsim-pack/src/client/contract/format.ts';
import { RunSetState } from '../../packages/bizsim-pack/src/client/contract/helpers.tsx';
import { CaseDocActions } from '../../packages/bizsim-pack/src/client/doc-actions/doc-actions.tsx';
import { CaseCard } from '../../packages/bizsim-pack/src/client/cases/case-card.tsx';
import { briefDocument } from '../../packages/bizsim-pack/src/client/decision/brief.tsx';
import { DecisionView } from '../../packages/bizsim-pack/src/client/decision/decision-studio.tsx';
import {
  getViewSessionsMap,
  installReadOnlyViewerComposerLock,
  installViewerReuseGuard,
  markViewSession,
  resolveTargetWorkspace,
  resumePendingCaseInChat,
  retireWorkspaceViewers,
  syncRetiredSessions,
} from '../../packages/bizsim-pack/src/client/contract/viewer-lock.ts';
import { createNewCase, openCase } from '../../packages/bizsim-pack/src/client/contract/actions.ts';
import { DECISION_OPTIONS } from '../../packages/bizsim-pack/src/lib/decisions.mjs';
import { ZH } from '../../packages/bizsim-pack/src/client/contract/dictionaries-zh.ts';
import { EN } from '../../packages/bizsim-pack/src/client/contract/dictionaries-en.ts';
import { ProcessTab } from '../../packages/bizsim-pack/src/client/process/process.tsx';
import { SettingsTab } from '../../packages/bizsim-pack/src/client/settings/settings.tsx';
import { Cases } from '../../packages/bizsim-pack/src/client/cases/cases.tsx';
import { groupCases } from '../../packages/bizsim-pack/src/client/contract/cases.ts';
import { Brief } from '../../packages/bizsim-pack/src/client/decision/brief.tsx';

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
    const enter = requests.find((request) => request.url === 'bizsim/session/enter');
    assert.deepEqual(enter.body.candidates, ['session-stale', 'session-other-run'], 'the run-matched member comes first; another workspace and the new viewer are never offered');
    assert.deepEqual(archivedCalls, ['session-stale'], 'the client syncs the host retirement into its own archive set');
  } finally {
    globalThis.fetch = previous;
  }
});

test('the cases page posts only bounded workspace paths and never scans a runs root', () => {
  const source = fs.readFileSync(BUNDLE, 'utf8');
  assert.match(source, /MAX_CASE_PATHS = 50|paths\.length === 50/);
  const fetches = [...source.matchAll(/fetch\((['"`])([^'"`$]+?)(?:\$\{|\1)/g)].map((match) => match[2]);
  assert.deepEqual([...new Set(fetches)].sort(), ['bizsim/cases', 'bizsim/final?run=', 'bizsim/intake/import', 'bizsim/run-settings', 'bizsim/run-settings?workspace=', 'bizsim/session/enter', 'bizsim/workspace', 'bizsim/workspace/default']);
  assert.doesNotMatch(source, /\/?bizsim\/cases\/new|\bonCreate\b|\bcreateNewCase\b/, 'the shipped UI bundle must not expose bizsim/cases/new, dead onCreate, or createNewCase');
  assert.match(source, /['"`]bizsim\/projection\?run=/, 'the projection helper still builds the document-relative run form');
  assert.match(source, /['"`]bizsim\/projection\?session=/, 'and the document-relative session form');
  assert.equal((source.match(/method:\s*['"]POST['"]/g) ?? []).length, 7);
  assert.doesNotMatch(source, /method:\s*['"](?:PUT|PATCH|DELETE)['"]/);
  // The cases request carries the bounded paths plus, when the page knows it, the
  // caller's own session id so the host can answer which run is current.
  assert.match(
    source,
    /body:\s*JSON\.stringify\(sessionId\s*\?\s*\{\s*paths(?::\s*\w+)?,\s*session:\s*sessionId,?\s*\}\s*:\s*\{\s*paths(?::\s*\w+)?\s*\}\)/,
    'the cases request posts its paths and only the optional session id',
  );
  assert.match(source, /openSession\(sessionId\)/);
});

test('the bundle has one store, a 2s poll, no hex, no root scan, and no answer path', () => {
  const source = fs.readFileSync(BUNDLE, 'utf8');
  assert.match(source, /POLL_MS = (?:2000|2e3)/);
  assert.match(source, /(?:var|let|const) store = \{\}/);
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
    'contract/dictionaries-zh.ts',
    'contract/dictionaries-en.ts',
    'contract/style.ts',
    'contract/store.ts',
    'contract/helpers.tsx',
    'decision/brief.tsx',
    'settings/settings.tsx',
    'registration.tsx',
    'index.ts',
  ]) {
    assert.ok(regions.includes(required), `rolldown bundle missing region for ${required}`);
  }

  assert.deepEqual(Object.keys({ apply, inject }).sort(), ['apply', 'inject']);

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
  assert.match(source, /function deriveCaseViewModel[\s\S]*?projectionState\(/, 'deriveCaseViewModel must consult projectionState');
  const guardFn = source.match(/function renderCaseGuardState\([\s\S]*?\n\}/)?.[0] ?? '';
  assert.match(guardFn, /brief\.noCase/, 'renderCaseGuardState must handle brief.noCase');
  assert.match(guardFn, /run-set/, 'renderCaseGuardState must handle run-set');
  assert.match(source, /function renderCaseStatusOrNotReady[\s\S]*?renderCaseGuardState\(/, 'renderCaseStatusOrNotReady must delegate guard states');

  const panels = [
    ['function Brief(props)', /(?:renderCaseStatusOrNotReady|renderCaseGuardState)\(/],
    ['function DecisionView(props)', /(?:renderCaseStatusOrNotReady|renderCaseGuardState)\(/],
    ['function ProcessTab(props)', /renderCaseGuardState\(/],
    ['function CaseDetailPane(props)', /brief\.noCase/],
  ];
  for (const [panel, branchRe] of panels) {
    const start = source.indexOf(panel);
    assert.ok(start >= 0, `missing ${panel}`);
    const nextFn = source.indexOf('\nfunction ', start + 10);
    const body = source.slice(start, nextFn >= 0 ? nextFn : undefined);
    assert.match(body, /(?:projectionState|deriveCaseViewModel)\(/, `${panel} does not consult projectionState/deriveCaseViewModel`);
    assert.match(body, branchRe, `${panel} has no shared no-case/run-set guard branch`);
    if (panel === 'function CaseDetailPane(props)') {
      assert.match(body, /run-set/, `${panel} has no run-set branch: a session opened on the case directory reads as empty`);
    }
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
      else if (/\.(ts|tsx|mjs)$/.test(entry.name) && !entry.name.endsWith('.d.ts')) files.push(full);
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
    if (rel === 'contract/dictionaries-zh.ts' || rel === 'contract/dictionaries-zh-intake.ts') continue;
    let text = fs.readFileSync(file, 'utf8');
    // A language name is self-described; the English dictionary carries "中文"
    // for the selector. Nothing else outside the zh dictionary may be CJK.
    if (rel === 'contract/dictionaries-en.ts') text = text.replace("'language.zh': '中文',", '');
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
  assert.match(source, /run\.sessionId === props\.sessionId/);
  assert.match(source, /matchPath = run\.path/);
  assert.match(source, /run: matchPath/);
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
  assert.equal(b.exported.settingsLocalePatch(current, 'ja').locale, 'en', 'DSH 0.2.2 non-Chinese locales fall back to en delivery language matching UI fallback');
  assert.equal(b.exported.settingsLocalePatch({ ...current, locale: 'en' }, 'zh-CN').locale, 'zh', 'Chinese locale tags map to zh');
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

test('Ambient perception slots render read-only BizSim status and return null on non-BizSim sessions', async () => {
  resetStore();
  const runtime = hooksRuntime();
  const openedTabs = [];
  const openedRes = [];
  const openedCases = [];
  const regs = [];
  let mountedSession = 's-amb';
  const mountedListeners = new Set();
  setDshPrimitives({
    Button: (p) => ({ type: 'dsh-btn', props: p }),
    Tag: (p) => ({ type: 'dsh-tag', props: p }),
    StateDot: (p) => ({ type: 'dsh-dot', props: p }),
    MenuSurface: (p) => ({ type: 'dsh-menu-surface', props: p }),
  });
  const mod = { apply, inject };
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
    const plainLead = await settle(runtime, plainLeadEl.type, plainLeadEl.props);
    const plainHover = await settle(runtime, plainHoverEl.type, plainHoverEl.props);
    const plainTail = await settle(runtime, turnTail.component({ sessionId: 's-plain', turn: 1, seq: 1 }).type, turnTail.component({ sessionId: 's-plain', turn: 1, seq: 1 }).props);
    assert.equal(plainHdr, null);
    assert.equal(plainDock, null);
    assert.equal(plainLead, null);
    assert.equal(plainHover, null);
    assert.equal(plainTail, null);
    assert.equal(openedTabs.length, 0, 'non-BizSim session must never auto-open sidebar');

    const expandAll = (node) => expand(node);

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
    const leadTree = await settle(runtime, leadEl.type, leadEl.props);
    const hoverTree = await settle(runtime, hoverEl.type, hoverEl.props);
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

test('briefDocument readonly pending-HITL forwards resolved ask.question on resumePendingCase and hides composer guidance', () => {
  setDshPrimitives(null);
  const t = (key) => ZH[key] || key;
  const resumed = [];
  const tree = expand(briefDocument({
    t,
    cwd: '/ws',
    sessionId: 's-ro-brief',
    readonly: true,
    onResumePendingCase: (runPath, hitl) => resumed.push({ runPath, hitl }),
    p: {
      run: { id: 'case-h2', path: '/ws/runs/case-h2', question: 'Approve pilot?', phase: 'reviewed', status: 'reviewed' },
      readiness: { state: 'ready' },
      brief: {
        call: { recommendation: 'conditional_go', confidence: 'high', headline: 'Run capped pilot' },
        against: { red_team: [{ failure_mode: 'CAC spikes', kill_criterion: 'CAC > $500' }] },
        ask: {
          question: 'Should we approve the capped DACH pilot?',
          options: [{ label: 'Adopt', consequence: 'Start pilot' }],
        },
      },
      ask: { hitl: { type: 'candidate_disposition' } },
      final: { exists: false },
    },
  }));
  const text = flatText(tree);
  assert.doesNotMatch(text, new RegExp(ZH['brief.answer']));
  assert.doesNotMatch(text, new RegExp(ZH['brief.answerInChat']));
  const resumeBtn = findNode(tree, (n) => typeof n?.props?.onClick === 'function' && flatText(n).includes(ZH['viewer.resumePendingInChat']));
  assert.ok(resumeBtn, 'readonly pending-HITL briefDocument renders resume button');
  resumeBtn.props.onClick();
  assert.deepEqual(resumed, [{
    runPath: '/ws/runs/case-h2',
    hitl: { type: 'candidate_disposition', question: 'Should we approve the capped DACH pilot?' },
  }]);
});

test('canonical enum exports map completely into both ZH and EN client dictionaries without shadow allowlists', () => {
  const b = boot();
  const dict = b.dictionaries();
  const missing = [];
  const check = (key) => {
    if (!String(dict.zh[key] ?? '').trim()) missing.push(`zh:${key}`);
    if (!String(dict.en[key] ?? '').trim()) missing.push(`en:${key}`);
  };
  for (const phase of PHASES) check(`phase.${phase}`);
  for (const rt of RUN_TYPES) check(`level.${rt.split('_')[0]}`);
  for (const dt of DECISION_TYPES) {
    check(`hitl.${dt}`);
    check(`hitl.question.${dt}`);
  }
  const actions = new Set(Object.values(DECISION_OPTIONS).flat());
  for (const action of actions) {
    check(`hitl.option.${action}`);
    check(`hitl.consequence.${action}`);
  }
  assert.deepEqual(missing, [], `canonical enums missing localized keys:\n${missing.join('\n')}`);
});

const AST_REPO_ROOT = ROOT;
const tsCompiler = createRequire(path.join(AST_REPO_ROOT, 'package.json'))('typescript');

/**
 * AST detector for hardcoded untranslated multi-word English UI prose literals
 * inside JSX/createElement children or UI label props outside bilingual dictionaries.
 */
export function findHardcodedEnglishUiLiterals(fileLabel, sourceText) {
  const kind = fileLabel.endsWith('.tsx')
    ? tsCompiler.ScriptKind.TSX
    : fileLabel.endsWith('.ts')
      ? tsCompiler.ScriptKind.TS
      : tsCompiler.ScriptKind.JS;
  const sf = tsCompiler.createSourceFile(fileLabel, sourceText, tsCompiler.ScriptTarget.Latest, true, kind);
  const findings = [];
  const UI_LABEL_PROPS = new Set(['title', 'placeholder', 'aria-label', 'label', 'emptyText', 'subtitle', 'description']);
  const ALLOW_LITERALS = new Set(['BizSim', 'Business Simulation', 'DshButton', 'DshInput', 'What-If', 'Decision Brief']);
  const isSuspiciousProse = (text) => {
    const clean = text.trim();
    if (!clean || clean.length < 4 || ALLOW_LITERALS.has(clean)) return false;
    if (/^(?:bsim-|dsh-|rgba?\(|#[0-9a-f]+|\d|M\d|https?:|\/|\{|data:|var\()/i.test(clean)) return false;
    if (/^[-a-z0-9_.:/*]+$/i.test(clean)) return false;
    // Two or more alphabetic English words separated by whitespace indicates UI prose rather than a CSS token.
    return /\b[A-Za-z]{2,}\s+[A-Za-z]{2,}\b/.test(clean) && !/[;{}()]/.test(clean);
  };

  function visit(node) {
    if (tsCompiler.isJsxAttribute(node)) {
      const attrName = tsCompiler.isIdentifier(node.name) ? node.name.text : '';
      if (UI_LABEL_PROPS.has(attrName) && node.initializer) {
        const lit = tsCompiler.isStringLiteral(node.initializer)
          ? node.initializer.text
          : tsCompiler.isJsxExpression(node.initializer) && node.initializer.expression && tsCompiler.isStringLiteral(node.initializer.expression)
            ? node.initializer.expression.text
            : null;
        if (lit !== null && isSuspiciousProse(lit)) {
          findings.push(`${fileLabel}: JSX prop ${attrName} holds hardcoded English UI prose ${JSON.stringify(lit)}`);
        }
      }
    }
    if (tsCompiler.isJsxText(node)) {
      const tag = tsCompiler.isJsxElement(node.parent)
        ? node.parent.openingElement.tagName.getText(sf).toLowerCase()
        : '';
      if (tag !== 'style' && tag !== 'script' && isSuspiciousProse(node.text)) {
        findings.push(`${fileLabel}: JSX child holds hardcoded English UI prose ${JSON.stringify(node.text.trim())}`);
      }
    }
    if (tsCompiler.isCallExpression(node)) {
      const callee = node.expression.getText(sf);
      const isEl = callee === 'React.createElement' || callee === 'createElement' || callee === 'h';
      if (isEl && node.arguments.length >= 2) {
        const tagArg = node.arguments[0];
        const tagName = tsCompiler.isStringLiteral(tagArg) ? tagArg.text.toLowerCase() : '';
        if (tagName === 'style' || tagName === 'script') return;
        const propsArg = node.arguments[1];
        if (propsArg && tsCompiler.isObjectLiteralExpression(propsArg)) {
          for (const prop of propsArg.properties) {
            if (!tsCompiler.isPropertyAssignment(prop)) continue;
            const key = tsCompiler.isIdentifier(prop.name) || tsCompiler.isStringLiteral(prop.name) ? prop.name.text : '';
            if (UI_LABEL_PROPS.has(key) && tsCompiler.isStringLiteral(prop.initializer) && isSuspiciousProse(prop.initializer.text)) {
              findings.push(`${fileLabel}: prop ${key} holds hardcoded English UI prose ${JSON.stringify(prop.initializer.text)}`);
            }
          }
        }
        for (let i = 2; i < node.arguments.length; i += 1) {
          const child = node.arguments[i];
          if (tsCompiler.isStringLiteral(child) && isSuspiciousProse(child.text)) {
            findings.push(`${fileLabel}: element child holds hardcoded English UI prose ${JSON.stringify(child.text)}`);
          }
        }
      }
    }
    tsCompiler.forEachChild(node, visit);
  }
  visit(sf);
  return findings;
}

test('AST i18n guard detects zero hardcoded English UI prose outside dictionaries and catches injected literals', () => {
  const clientDir = path.join(AST_REPO_ROOT, 'packages/bizsim-pack/src/client');
  const files = [];
  (function walk(d) {
    for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(ts|tsx|mjs)$/.test(entry.name) && !entry.name.endsWith('.d.ts')) files.push(full);
    }
  })(clientDir);

  const findings = [];
  for (const file of files.sort()) {
    const rel = path.relative(clientDir, file).replaceAll('\\', '/');
    if (rel.startsWith('contract/dictionaries-') || rel.startsWith('dictionaries-')) continue;
    findings.push(...findHardcodedEnglishUiLiterals(rel, fs.readFileSync(file, 'utf8')));
  }
  assert.deepEqual(findings, [], `hardcoded English UI literals found outside dictionaries:\n${findings.join('\n')}`);

  const badChild = findHardcodedEnglishUiLiterals('synthetic/view.mjs', `
    export function View() {
      return React.createElement('span', null, 'Loading error');
    }
  `);
  assert.equal(badChild.length, 1);
  assert.match(badChild[0], /Loading error/);

  const badProp = findHardcodedEnglishUiLiterals('synthetic/view.mjs', `
    export function Input() {
      return h('input', { placeholder: 'Enter company name' });
    }
  `);
  assert.equal(badProp.length, 1);
  assert.match(badProp[0], /Enter company name/);
});
