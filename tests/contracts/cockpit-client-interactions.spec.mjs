import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as ReactModule from 'react';
import { at } from '../helpers/paths.mjs';
import { jsxRuntimeFor, loadClientBundle, textOf } from '../helpers/client-bundle.mjs';
import { childrenOf, hooksRuntime, settle, settleAll, withHookDispatcher, withInertHooks } from '../helpers/client-hooks.mjs';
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
import { settingsCache, settingsEntry, loadSettings, saveSettings } from '../../packages/bizsim-pack/src/client/contract/settings.ts';
import { apply, inject } from '../../packages/bizsim-pack/src/client/index.ts';
import { setDshPrimitives } from '../../packages/bizsim-pack/src/client/contract/dsh-primitives.tsx';
import { askWithRecorded, openCockpitTab, relativeTime } from '../../packages/bizsim-pack/src/client/contract/format.ts';
import { RunSetState } from '../../packages/bizsim-pack/src/client/contract/helpers.tsx';
import { CaseDocActions } from '../../packages/bizsim-pack/src/client/doc-actions/doc-actions.tsx';
import { CaseCard } from '../../packages/bizsim-pack/src/client/cases/case-card.tsx';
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
import { DecisionView } from '../../packages/bizsim-pack/src/client/decision/decision-studio.tsx';
import { resetSettings } from '../../packages/bizsim-pack/src/client/contract/settings.ts';

const React = ReactModule.default ?? ReactModule;
const createClient = (_reactImpl, primitives) => {
  setDshPrimitives(primitives);
  return { apply, inject };
};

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
      if (String(url) === 'bizsim/cases/new') {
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
  const withDsh = loadClientBundle().exported;
  assert.equal(withDsh.hasDshPrimitives(), false);

  let bundleExported;
  new Function('window', fs.readFileSync(BUNDLE, 'utf8'))({
    __ModuleLoader__: {
      load: ({ factory }) => {
        bundleExported = factory((id) => {
          if (id === 'react') return React;
          if (id === 'react/jsx-runtime') return jsxRuntimeFor(React);
          return mockPrimitives;
        });
      },
    },
  });
  assert.deepEqual(Object.keys(bundleExported).sort(), ['apply', 'inject']);
  const modExported = loadClientBundle({ primitives: mockPrimitives }).exported;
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
    if (typeof node !== 'object') return node;
    if (typeof node.type === 'function') {
      const ch = childrenOf(node);
      const children = ch.length === 1 ? ch[0] : ch;
      return expandWithKids(withInertHooks(() => node.type({
        ...(node.props ?? {}),
        ...(node.props?.children !== undefined ? {} : { children }),
      })));
    }
    const kids = childrenOf(node).map(expandWithKids);
    return { ...node, props: { ...(node.props ?? {}), children: kids }, kids };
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
  loadClientBundle();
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
    if (target === 'bizsim/cases') {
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
        const ch = childrenOf(node);
        const children = ch.length > 0 ? (ch.length === 1 ? ch[0] : ch) : node.props?.children;
        return expandShell(withInertHooks(() => node.type({ ...(node.props ?? {}), ...(children !== undefined ? { children } : {}) })));
      }
      const kids = childrenOf(node).map(expandShell);
      return { ...node, props: { ...(node.props ?? {}), children: kids }, kids };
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
      if (typeof node !== 'object') return node;
      if (typeof node.type === 'function') {
        const ch = childrenOf(node);
        const children = ch.length === 1 ? ch[0] : ch;
        return expandHubTree(withInertHooks(() => node.type({
          ...(node.props ?? {}),
          ...(node.props?.children !== undefined ? {} : { children }),
        })));
      }
      const kids = childrenOf(node).map(expandHubTree);
      return { ...node, props: { ...(node.props ?? {}), children: kids }, kids };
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
    if (u.startsWith('bizsim/run-settings') && (!opts.method || opts.method === 'GET')) {
      return { ok: true, status: 200, json: async () => ({ settings: { pace: 'auto', evidence: 'auto', output: 'auto', locale: 'zh' } }) };
    }
    if (u === 'bizsim/run-settings' && opts.method === 'POST') {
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
      for (const k of childrenOf(n)) collectMenuBtns(k);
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
    if (target === 'bizsim/cases') {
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
        bundleWithHost = factory((id) => {
          if (id === 'react') return React;
          if (id === 'react/jsx-runtime') return jsxRuntimeFor(React);
          return mockPrimitives;
        });
      },
    },
  });
  assert.deepEqual(Object.keys(bundleWithHost).sort(), ['apply', 'inject']);
  const modWithHost = loadClientBundle({ primitives: mockPrimitives }).exported;

  const expandTree = (node) => {
    if (node === null || node === undefined || typeof node !== 'object') return node;
    if (Array.isArray(node)) return node.map(expandTree);
    if (typeof node.type === 'function') {
      const ch = childrenOf(node);
      const children = ch.length > 0 ? (ch.length === 1 ? ch[0] : ch) : node.props?.children;
      return expandTree(withInertHooks(() => node.type({ ...(node.props ?? {}), ...(children !== undefined ? { children } : {}) })));
    }
    const kids = childrenOf(node).map(expandTree);
    return { ...node, props: { ...(node.props ?? {}), children: kids }, kids };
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
  const noHost = loadClientBundle().exported;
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
    if (target === 'bizsim/session/enter') {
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
    if (target.startsWith('bizsim/run-settings?')) {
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

    const makeDomNode = (id) => Object.assign(
      typeof prevDocument?.createElement === 'function' ? prevDocument.createElement('div') : {},
      { id },
    );
    const hdrInside = makeDomNode('inside-hdr');
    const hdrOutside = makeDomNode('outside-hdr');
    let hdrFocused = 0;
    const hdrContainerRef = hdrTree1.ref ?? hdrTree1.props?.ref;
    if (hdrContainerRef) hdrContainerRef.current = { contains: (target) => target === hdrInside };
    const hdrRef = hdrTriggerBtn.props?.buttonRef || hdrTriggerBtn.ref || hdrTriggerBtn.props?.ref;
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
    const hdrContainerRef2 = hdrTree1.ref ?? hdrTree1.props?.ref;
    if (hdrContainerRef2) hdrContainerRef2.current = { contains: (target) => target === hdrInside };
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

    const paceInside = makeDomNode('inside-pace');
    const paceOutside = makeDomNode('outside-pace');
    let paceFocused = 0;
    const setContainerRef = setTree1.ref ?? setTree1.props?.ref;
    if (setContainerRef) setContainerRef.current = { contains: (target) => target === paceInside };
    const paceRef = paceBtn.props?.buttonRef || paceBtn.ref || paceBtn.props?.ref;
    if (paceRef) paceRef.current = { focus: () => { paceFocused += 1; } };

    for (const fn of listeners.pointerdown.slice()) fn({ target: paceInside });
    setTree1 = runtime.render(setEl.type, setEl.props);
    assert.ok(findElement(setTree1, (n) => n.props?.className?.includes('bsim-pace-menu')), 'inside pointerdown must not close pace menu');

    for (const fn of listeners.pointerdown.slice()) fn({ target: paceOutside });
    setTree1 = runtime.render(setEl.type, setEl.props);
    assert.equal(findElement(setTree1, (n) => n.props?.className?.includes('bsim-pace-menu')), null, 'outside pointerdown must close pace menu');

    findElement(setTree1, (n) => n.props?.className?.includes('bsim-pace-toggle')).props.onClick();
    setTree1 = runtime.render(setEl.type, setEl.props);
    const setContainerRef2 = setTree1.ref ?? setTree1.props?.ref;
    if (setContainerRef2) setContainerRef2.current = { contains: (target) => target === paceInside };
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
  let turn1StateUpdates = 0;
  const internals = React.__SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED;
  const holder = internals.ReactCurrentDispatcher;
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
    const mod = createClient(runtime.React);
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
      const active = holder.current;
      const origUseState = active.useState;
      const trackingDispatcher = {
        ...active,
        useState: (initial) => {
          const [val, setVal] = origUseState.call(active, initial);
          return [val, (...args) => {
            turn1StateUpdates += 1;
            return setVal(...args);
          }];
        },
      };
      return withHookDispatcher(trackingDispatcher, () => el1.type(el1.props));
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
