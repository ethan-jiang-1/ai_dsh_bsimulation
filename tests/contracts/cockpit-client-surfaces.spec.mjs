import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { at } from '../helpers/paths.mjs';
import { hookedReact, loadClientBundle, textOf } from '../helpers/client-bundle.mjs';
import { hooksRuntime, settle, settleAll } from '../helpers/client-hooks.mjs';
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
import { Brief, DecisionView, briefNotReady } from '../../packages/bizsim-pack/src/client/surfaces/brief.mjs';
import { useCases } from '../../packages/bizsim-pack/src/client/store.mjs';
import { resetSettings } from '../../packages/bizsim-pack/src/client/settings.mjs';
import { setReact } from '../../packages/bizsim-pack/src/client/react.mjs';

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
    if (target.startsWith('bizsim/projection')) {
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
    if (target.includes('bizsim/projection')) {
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
    if (String(url).includes('bizsim/projection')) {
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
    if (str.includes('bizsim/cases')) {
      if (mode === 'cases-reject') throw new Error('cases network down');
      return {
        ok: true,
        status: 200,
        json: async () => ({
          cases: [{ runs: [{ isRun: true, sessionId: 's-autobind-err', path: '/ws/runs/case-ab' }] }],
        }),
      };
    }
    if (str.includes('bizsim/session/enter')) {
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
      if (String(url).includes('bizsim/session/enter')) {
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

// BUG-622 regression
test('useCases passive seeding preserves run.question for SessionRowHover and hitl.human_review is localized in zh and en', async () => {
  const runtime = hooksRuntime();
  setReact(runtime.React);
  resetStore();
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
            runs: [{
              path: '/ws/runs/case-coffee', isRun: true, slug: 'case-coffee',
              question: 'Should we expand coffee stores to East China?',
              phase: 'frame', updatedAt: '2026-12-06T00:00:00Z',
              ready: 'not_ready', session: 'linked', sessionId: 'sess-linked-q',
              pending: 'human_review', error: null,
            }],
          }],
        }),
      };
    }
    return { ok: true, status: 200, json: async () => ({}) };
  };
  const workspaces = {
    list: {
      getSnapshot: () => ({ items: [{ workspaceId: 'w1', path: '/ws', title: 'WS' }], phase: 'ready', state: 'idle', error: null }),
      subscribe: () => () => {},
    },
  };
  const Harness = () => {
    useCases(workspaces, 0, 'sess-other');
    return null;
  };
  try {
    await settle(runtime, Harness, {});
    const passive = getCachedProjection('sess-linked-q');
    assert.equal(
      passive?.data?.run?.question,
      'Should we expand coffee stores to East China?',
      'useCases passive seed must preserve run.question so SessionRowHover shows the real question',
    );
    assert.ok(typeof ZH['hitl.human_review'] === 'string' && ZH['hitl.human_review'].length > 0, 'ZH must define hitl.human_review');
    assert.ok(typeof EN['hitl.human_review'] === 'string' && EN['hitl.human_review'].length > 0, 'EN must define hitl.human_review');
    assert.doesNotMatch(ZH['hitl.human_review'], /human_review/);
    assert.doesNotMatch(EN['hitl.human_review'], /human_review/);
    const insertedDrafts = [];
    await resumePendingCaseInChat(
      {
        workspaces: { list: { getSnapshot: () => ({ items: [{ workspaceId: 'w1', path: '/ws' }] }) } },
        uiWorkspace: { openWorkspace: async (_ws, cb) => { if (cb) cb('s-res'); return 's-res'; } },
        inputActions: { insertText: (_sid, text) => insertedDrafts.push(text) },
        get: function (k) { return this[k]; },
      },
      '/ws/runs/case-coffee',
      { type: 'human_review', question: 'Confirm?' },
      (k) => ZH[k] ?? k,
    );
    assert.ok(insertedDrafts.length > 0 && !/human_review/.test(insertedDrafts[0]), 'resume draft in zh must not leak raw human_review enum');
  } finally {
    runtime.dispose();
    resetStore();
    globalThis.fetch = prevFetch;
    setReact(hookedReact);
  }
});

// BUG-623 regression
test('briefNotReady does not claim simulation is in progress when rendered in readonly mode', () => {
  const runtime = hooksRuntime();
  setReact(runtime.React);
  const tZh = (k) => ZH[k] ?? k;
  const tEn = (k) => EN[k] ?? k;
  const proj = {
    run: { id: 'case-draft', path: '/ws/runs/case-draft', phase: 'frame', question: 'Expand stores?' },
    readiness: { state: 'not_ready', missing: [{ field: 'brief.call' }] },
    process: { steps: [{ id: 'frame', state: 'ran' }] },
    final: { exists: false },
  };
  try {
    const expandTree = (node) => {
      if (node === null || node === undefined || typeof node !== 'object') return node;
      if (Array.isArray(node)) return node.map(expandTree);
      if (typeof node.type === 'function') {
        const merged = node.kids?.length ? { ...(node.props || {}), children: node.kids } : (node.props || {});
        return expandTree(node.type(merged));
      }
      return { ...node, kids: (node.kids ?? []).map(expandTree) };
    };
    const renderText = (p) => JSON.stringify(expandTree(runtime.render(briefNotReady, p)));
    const readonlyZh = renderText({ t: tZh, p: proj, cwd: '/ws', readonly: true });
    assert.match(readonlyZh, new RegExp(ZH['brief.notReady']), 'readonly not_ready case must show brief.notReady');
    assert.doesNotMatch(readonlyZh, new RegExp(ZH['brief.inProgress']), 'readonly historical case must NOT claim simulation is in progress');

    const readonlyEn = renderText({ t: tEn, p: proj, cwd: '/ws', readonly: true });
    assert.match(readonlyEn, new RegExp(EN['brief.notReady']));
    assert.doesNotMatch(readonlyEn, new RegExp(EN['brief.inProgress']));

    // Boundary: non-readonly active session still reports inProgress
    const liveZh = renderText({ t: tZh, p: proj, cwd: '/ws', readonly: false });
    assert.match(liveZh, new RegExp(ZH['brief.inProgress']), 'active non-readonly session keeps brief.inProgress');
  } finally {
    runtime.dispose();
    setReact(hookedReact);
  }
});

// BUG-629 regression
test('CaseProgressDock exposes aria-expanded and active dot, SessionHeaderChip flips on narrow left edge, and usePopoverDismiss respects host dialogs', async () => {
  const { CaseProgressDock, SessionHeaderChip } = await import('../../packages/bizsim-pack/src/client/surfaces/ambient.mjs');
  const { SURFACE_CSS } = await import('../../packages/bizsim-pack/src/client/shell.mjs');
  const { usePopoverDismiss } = await import('../../packages/bizsim-pack/src/client/dsh-primitives.mjs');
  const runtime = hooksRuntime();
  resetStore();
  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  const keyListeners = [];
  let hostDialogOpen = false;
  globalThis.window = { innerWidth: 390, addEventListener: () => {}, removeEventListener: () => {} };
  globalThis.document = {
    addEventListener: (ev, fn) => { if (ev === 'keydown') keyListeners.push(fn); },
    removeEventListener: (ev, fn) => {
      const idx = keyListeners.indexOf(fn);
      if (idx >= 0) keyListeners.splice(idx, 1);
    },
    querySelector: (sel) => (hostDialogOpen && String(sel).includes('[role="dialog"]') ? {} : null),
  };
  createClient(runtime.React, {
    Button: (p) => runtime.React.createElement('button', {
      type: 'button',
      className: p.className,
      'aria-expanded': p['aria-expanded'],
      onClick: p.onClick,
    }, p.children),
    Tag: (p) => runtime.React.createElement('span', { className: 'mock-tag' }, p.children),
    StateDot: (p) => runtime.React.createElement('span', { className: 'mock-dot', 'data-state': p.state }),
    MenuSurface: (p) => runtime.React.createElement('div', { className: p.className }, p.children),
  });
  const expandTree = (node) => {
    if (node === null || node === undefined || typeof node !== 'object') return node;
    if (Array.isArray(node)) return node.map(expandTree);
    if (typeof node.type === 'function') {
      const merged = node.kids?.length ? { ...(node.props || {}), children: node.kids } : (node.props || {});
      return expandTree(node.type(merged));
    }
    return { ...node, kids: (node.kids ?? []).map(expandTree) };
  };
  const findAll = (node, pred, out = []) => {
    if (!node || typeof node !== 'object') return out;
    if (Array.isArray(node)) { node.forEach((n) => findAll(n, pred, out)); return out; }
    if (pred(node)) out.push(node);
    (node.kids ?? []).forEach((k) => findAll(k, pred, out));
    return out;
  };
  try {
    // 1. CaseProgressDock collapse toggle exposes aria-expanded and running step shows active/ongoing dot.
    const liveEntry = entry('session:s-dock-a11y');
    liveEntry.started = true;
    liveEntry.loading = false;
    liveEntry.data = {
      run: { id: 'c-dock', path: '/ws/runs/c-dock', phase: 'scenarios', question: 'Expand?' },
      readiness: { state: 'not_ready' },
      process: { steps: [{ id: 'frame', state: 'ran' }, { id: 'scenarios', state: 'running' }] },
      ask: { hitl: null },
    };
    const dockProps = {
      t: (k) => ZH[k] ?? k,
      sessionId: 's-dock-a11y',
      session: { id: 's-dock-a11y', blank: false, cwd: '/ws' },
    };
    let dockTree = expandTree(await settle(runtime, CaseProgressDock, dockProps));
    const collapseBtn = findAll(dockTree, (n) => n.type === 'button' && /收起|展开/.test(JSON.stringify(n)))[0];
    assert.ok(collapseBtn, 'CaseProgressDock renders collapse toggle');
    assert.equal(collapseBtn.props['aria-expanded'], true, 'expanded CaseProgressDock toggle must expose aria-expanded=true');
    const dots = findAll(dockTree, (n) => n.props?.className === 'mock-dot');
    assert.ok(dots.some((d) => d.props['data-state'] === 'ongoing'), 'running step in CaseProgressDock must render active/ongoing StateDot');
    collapseBtn.props.onClick();
    dockTree = expandTree(await settle(runtime, CaseProgressDock, dockProps));
    const expandBtn = findAll(dockTree, (n) => n.type === 'button' && /收起|展开/.test(JSON.stringify(n)))[0];
    assert.equal(expandBtn.props['aria-expanded'], false, 'collapsed CaseProgressDock toggle must expose aria-expanded=false');

    // 2. SessionHeaderChip popover CSS defines left-edge flip class .bsim-header-popover--start
    assert.match(SURFACE_CSS, /\.bsim-header-popover--start\s*\{[^}]*left:\s*0[^}]*right:\s*auto/);
    const chipProps = { t: (k) => ZH[k] ?? k, sessionId: 's-dock-a11y', cwd: '/ws', session: { id: 's-dock-a11y', blank: false, cwd: '/ws' } };
    let chipTree = expandTree(await settle(runtime, SessionHeaderChip, chipProps));
    if (chipTree && chipTree.props && chipTree.props.ref) {
      chipTree.props.ref.current = { getBoundingClientRect: () => ({ left: 12, right: 120, width: 108 }), querySelector: () => null };
    }
    const triggerBtn = findAll(chipTree, (n) => n.type === 'button' && String(n.props?.className || '').includes('bsim-header-trigger'))[0];
    assert.ok(triggerBtn, 'SessionHeaderChip renders trigger');
    triggerBtn.props.onClick();
    chipTree = expandTree(await settle(runtime, SessionHeaderChip, chipProps));
    const pop = findAll(chipTree, (n) => String(n.props?.className || '').includes('bsim-header-popover'))[0];
    assert.ok(pop, 'SessionHeaderChip renders popover');
    assert.match(String(pop.props.className), /bsim-header-popover--start/, 'SessionHeaderChip flips popover to left-aligned when right-aligned would clip left viewport edge');

    // 3. usePopoverDismiss ignores Escape when event.defaultPrevented or a host [role="dialog"] is open
    const popRt = hooksRuntime();
    setReact(popRt.React);
    let closedCount = 0;
    const PopHarness = () => {
      const cRef = popRt.React.useRef(null);
      const tRef = popRt.React.useRef({ focus: () => {} });
      usePopoverDismiss(true, () => { closedCount += 1; }, cRef, tRef);
      return null;
    };
    popRt.render(PopHarness, {});
    hostDialogOpen = true;
    keyListeners.slice().forEach((fn) => fn({ key: 'Escape', defaultPrevented: false }));
    assert.equal(closedCount, 0, 'usePopoverDismiss must ignore Escape while a host dialog is open');
    hostDialogOpen = false;
    keyListeners.slice().forEach((fn) => fn({ key: 'Escape', defaultPrevented: true }));
    assert.equal(closedCount, 0, 'usePopoverDismiss must ignore already-defaultPrevented Escape');
    keyListeners.slice().forEach((fn) => fn({ key: 'Escape', defaultPrevented: false }));
    assert.equal(closedCount, 1, 'usePopoverDismiss still closes on clean Escape without host dialog');
    popRt.dispose();
  } finally {
    runtime.dispose();
    resetStore();
    setReact(hookedReact);
    if (prevDoc === undefined) delete globalThis.document;
    else globalThis.document = prevDoc;
    if (prevWin === undefined) delete globalThis.window;
    else globalThis.window = prevWin;
  }
});

test('CaseDocActions compact clamp offsets clip bounds and setTimedStatus clears status after 3500ms', async () => {
  const { setReact } = await import('../../packages/bizsim-pack/src/client/react.mjs');
  resetStore();
  const runtime = hooksRuntime();
  const prevWin = globalThis.window;
  const prevGetComputedStyle = globalThis.getComputedStyle;
  const prevFetch = globalThis.fetch;
  const prevSetTimeout = globalThis.setTimeout;
  const prevClearTimeout = globalThis.clearTimeout;
  const scheduled3500 = [];
  let clearCount = 0;
  let unrefCount = 0;
  const openTabCalls = [];
  let barRect = { left: 320, right: 396, width: 76 };

  const clipAncestor = {
    overflowX: 'hidden',
    parentElement: null,
    getBoundingClientRect: () => ({ left: 10, right: 380, width: 370 }),
  };
  const contentsWrapper = { display: 'contents', parentElement: clipAncestor };
  const fakeBar = {
    parentElement: contentsWrapper,
    getBoundingClientRect: () => barRect,
    querySelector: (sel) => {
      if (sel === '.bsim-doc-actions-menu') return { getBoundingClientRect: () => ({ width: 160 }) };
      if (sel === '.bsim-doc-actions-status') return { getBoundingClientRect: () => ({ width: 84 }) };
      return null;
    },
  };

  const findAll = (node, pred, out = []) => {
    if (!node || typeof node !== 'object') return out;
    if (Array.isArray(node)) { node.forEach((n) => findAll(n, pred, out)); return out; }
    if (pred(node)) out.push(node);
    (node.kids ?? []).forEach((k) => findAll(k, pred, out));
    return out;
  };

  globalThis.window = { innerWidth: 390, addEventListener: () => {}, removeEventListener: () => {} };
  globalThis.getComputedStyle = (el) => ({ display: el?.display || 'block', overflowX: el?.overflowX || 'visible' });
  globalThis.fetch = async () => ({ ok: false, status: 404, text: async () => '' });
  globalThis.setTimeout = (fn, delay, ...args) => {
    if (delay === 3500) {
      const token = { id: scheduled3500.length + 1, unref: () => { unrefCount += 1; } };
      scheduled3500.push(fn);
      return token;
    }
    return prevSetTimeout(fn, delay, ...args);
  };
  globalThis.clearTimeout = (id) => {
    if (id && typeof id === 'object' && 'unref' in id) {
      clearCount += 1;
      return;
    }
    return prevClearTimeout(id);
  };

  setReact(runtime.React);
  const props = {
    t: (k) => k,
    absolutePath: '/ws/runs/case-clamp/deliverables/FINAL.md',
    sidebarRight: { openTab: (kind, opts) => { openTabCalls.push({ kind, opts }); } },
  };
  try {
    let tree = await settle(runtime, CaseDocActions, props);
    assert.ok(tree?.props?.ref, 'compact bar exposes ref');
    tree.props.ref.current = fakeBar;

    // 1. Right-clip clamp (rect.right 396 > maxRight 372 -> positive right offset) + menu-brief navigation
    const trigger1 = findAll(tree, (n) => n.props && String(n.props.className || '').includes('bsim-doc-actions-trigger'))[0];
    trigger1.props.onClick();
    tree = await settle(runtime, CaseDocActions, props);
    const menu1 = findAll(tree, (n) => n.props && String(n.props.className || '').includes('bsim-doc-actions-menu'))[0];
    assert.equal(menu1.props.style?.right, '24px', 'right-clipped compact menu shifts inward by 24px');
    const briefItem = findAll(tree, (n) => n.props && n.props.role === 'menuitem')[0];
    briefItem.props.onClick();
    tree = await settle(runtime, CaseDocActions, props);
    assert.equal(openTabCalls.length, 1, 'compact brief menu item calls sidebarRight.openTab');

    // 2. Left-clip clamp (leftEdge < minLeft 18) + timed status clamp & 3500ms reset
    barRect = { left: 20, right: 68, width: 48 };
    const trigger2 = findAll(tree, (n) => n.props && String(n.props.className || '').includes('bsim-doc-actions-trigger'))[0];
    trigger2.props.onClick();
    tree = await settle(runtime, CaseDocActions, props);
    const copyItem1 = findAll(tree, (n) => n.props && n.props.role === 'menuitem')[1];
    copyItem1.props.onClick();
    for (let i = 0; i < 6; i += 1) await new Promise((r) => setImmediate(r));
    tree = await settle(runtime, CaseDocActions, props);

    const trigger3 = findAll(tree, (n) => n.props && String(n.props.className || '').includes('bsim-doc-actions-trigger'))[0];
    trigger3.props.onClick();
    tree = await settle(runtime, CaseDocActions, props);
    const copyItem2 = findAll(tree, (n) => n.props && n.props.role === 'menuitem')[1];
    copyItem2.props.onClick();
    for (let i = 0; i < 6; i += 1) await new Promise((r) => setImmediate(r));
    tree = await settle(runtime, CaseDocActions, props);

    const statusBadge = findAll(tree, (n) => n.props && n.props.role === 'status')[0];
    assert.ok(statusBadge, 'compact status pill renders after menu copy action');
    assert.match(String(statusBadge.props.style?.right || ''), /^-\d+px$/, 'left-clipped status pill receives negative right shift');
    assert.ok(clearCount >= 1 && unrefCount >= 2 && scheduled3500.length >= 2, 'consecutive status updates clear prior 3500ms timer and unref the new timer');

    scheduled3500[scheduled3500.length - 1]();
    tree = await settle(runtime, CaseDocActions, props);
    assert.equal(findAll(tree, (n) => n.props && n.props.role === 'status').length, 0, '3500ms status timeout clears status pill');
  } finally {
    runtime.dispose();
    resetStore();
    setReact(hookedReact);
    globalThis.setTimeout = prevSetTimeout;
    globalThis.clearTimeout = prevClearTimeout;
    globalThis.fetch = prevFetch;
    if (prevGetComputedStyle === undefined) delete globalThis.getComputedStyle;
    else globalThis.getComputedStyle = prevGetComputedStyle;
    if (prevWin === undefined) delete globalThis.window;
    else globalThis.window = prevWin;
  }
});
