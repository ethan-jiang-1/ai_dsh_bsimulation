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
import { Brief, DecisionView } from '../../packages/bizsim-pack/src/client/surfaces/brief.mjs';
import { resetSettings } from '../../packages/bizsim-pack/src/client/settings.mjs';
import { setReact } from '../../packages/bizsim-pack/src/client/react.mjs';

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
