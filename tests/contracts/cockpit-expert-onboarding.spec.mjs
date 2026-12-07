import fs from 'node:fs';
import path from 'node:path';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { apply, inject } from '../../packages/bizsim-pack/src/client/index.ts';
import { setDshPrimitives } from '../../packages/bizsim-pack/src/client/contract/dsh-primitives.tsx';
import { entry as storeEntry, resetStore, store } from '../../packages/bizsim-pack/src/client/contract/store.ts';
import { SURFACE_CSS } from '../../packages/bizsim-pack/src/client/contract/shell.tsx';
import { WHAT_IF_FORMULAS, computeWhatIfMetric } from '../../packages/bizsim-pack/src/client/contract/what-if-calc.ts';
import { EvidenceCoverageBar } from '../../packages/bizsim-pack/src/client/decision/charts.tsx';
import { briefDocument } from '../../packages/bizsim-pack/src/client/decision/brief.tsx';
import {
  EXPERT_TOOL_NAMES,
  ExpertToolCard,
  extractArtifactPath,
  extractSubagentId,
  parseToolCallArgs,
  registerExpertToolViews,
} from '../../packages/bizsim-pack/src/client/expert/tool-views.tsx';
import {
  QuickstartDock,
  resetQuickstartState,
} from '../../packages/bizsim-pack/src/client/intake/quickstart.tsx';
import { setOptionalRemote } from '../../packages/bizsim-pack/src/client/contract/intake-actions.tsx';
import {
  CaseDocActions,
  matchCaseDocPath,
} from '../../packages/bizsim-pack/src/client/doc-actions/doc-actions.tsx';
import { pathToFileURL } from 'node:url';
import { childrenOf, guardCordisCtx, hooksRuntime, withInertHooks } from '../helpers/client-hooks.mjs';
import { textOf as sharedTextOf } from '../helpers/client-bundle.mjs';
import { at } from '../helpers/paths.mjs';

const dshConvReal = fs.realpathSync(at('node_modules/@deepseek-ai/dsh-client-ui-conversation'));
const { PartialArguments } = await import(pathToFileURL(path.resolve(dshConvReal, '../../util/values/src/partial-json.ts')).href);

const flush = () => new Promise((resolve) => setImmediate(resolve));

const t = (key) => key;
const textOf = (node) => sharedTextOf(node, { separator: ' ', props: true });
const createClient = (_reactImpl, primitives) => {
  setDshPrimitives(primitives);
  return { apply, inject };
};

function renderFull(el) {
  if (el === null || el === undefined || typeof el !== 'object') return el;
  if (Array.isArray(el)) return el.map(renderFull);
  if (typeof el.type === 'function') {
    const kids = childrenOf(el);
    const nextProps = kids.length
      ? Object.assign({}, el.props, { children: kids.length === 1 ? kids[0] : kids })
      : el.props;
    return renderFull(withInertHooks(() => el.type(nextProps)));
  }
  const kids = childrenOf(el).map(renderFull);
  return { ...el, props: { ...(el.props ?? {}), children: kids }, kids };
}

function findAll(node, predicate, out = []) {
  if (node === null || node === undefined || typeof node !== 'object') return out;
  if (Array.isArray(node)) {
    for (const child of node) findAll(child, predicate, out);
    return out;
  }
  if (predicate(node)) out.push(node);
  for (const child of childrenOf(node)) findAll(child, predicate, out);
  return out;
}

test('registration wires expert toolviews, quickstart dock, and case doc actions cleanly without touching sidebar.toggle.badge', () => {
  const registered = [];
  const effects = [];
  const disposers = [];
  const runtime = hooksRuntime();
  const plugin = createClient(runtime.React, null);
  assert.deepEqual(Object.keys(plugin).sort(), ['apply', 'inject']);
  assert.equal(plugin.inject.includes('sidebar.toggle.badge'), false);

  const ctx = {
    locale: { bind: () => t, register: () => () => {}, getLocale: () => ({ active: 'en' }), subscribe: () => () => {} },
    slots: {
      inject: (_name, fn) => fn(),
      register: (opts, comp) => {
        registered.push({ ...opts, comp });
        return () => {};
      },
    },
    sessions: { list: { getSnapshot: () => ({ ids: [], byId: {} }), subscribe: () => () => {} } },
    sidebarRightTabs: { register: () => () => {} },
    sidebarRight: { openTab: () => {}, openResource: () => {} },
    workspaces: { list: { getSnapshot: () => ({ items: [] }), subscribe: () => () => {} } },
    effect: (fn) => {
      const cleanup = fn();
      effects.push(fn);
      if (typeof cleanup === 'function') disposers.push(cleanup);
      return cleanup || (() => {});
    },
    on: () => () => {},
    get: () => undefined,
  };

  plugin.apply(ctx);
  const toolKeys = registered.filter((r) => r.name === 'tool.call.toolview').map((r) => r.key).sort();
  assert.deepEqual(toolKeys, ['analyst', 'critic', 'panelist', 'validator']);
  assert.equal(registered.some((r) => r.name === 'sidebar.toggle.badge'), false);
  assert.ok(registered.some((r) => r.name === 'conversation.input.dock' && r.id === 'bizsim-quickstart'));
  assert.ok(registered.some((r) => r.name === 'sidebar.right.tab.document.actions' && r.id === 'bizsim-doc-actions'));

  for (const cleanup of disposers) cleanup();
});

test('QuickstartDock and mountEnhancements respect Cordis inject proxy guards for remote.agentPresets and remote.workspaceFiles', async () => {
  resetQuickstartState();
  resetStore();
  const registered = [];
  const disposers = [];
  const runtime = hooksRuntime();
  const plugin = createClient(runtime.React, {
    Button: (props) => runtime.React.createElement('button', { type: 'button', 'aria-label': props['aria-label'], onClick: props.onClick }, props.children),
  });

  const agentPresetsSvc = {
    list: async () => ({ ok: true, value: { presets: [{ id: 'lead', isDefault: true }] } }),
  };
  const workspaceFilesSvc = {
    changes: () => ({}),
  };
  const guardedCtx = guardCordisCtx({
    locale: { bind: () => t, register: () => () => {}, getLocale: () => ({ active: 'en' }), subscribe: () => () => {} },
    slots: {
      inject: (_name, fn) => fn(),
      register: (opts, comp) => {
        registered.push({ ...opts, comp });
        return () => {};
      },
    },
    sessions: { list: { getSnapshot: () => ({ ids: [], byId: {} }), subscribe: () => () => {} } },
    sidebarRightTabs: { register: () => () => {} },
    sidebarRight: { openTab: () => {}, openResource: () => {} },
    workspaces: { list: { getSnapshot: () => ({ items: [] }), subscribe: () => () => {} } },
    effect: (fn) => {
      const cleanup = fn();
      if (typeof cleanup === 'function') disposers.push(cleanup);
      return cleanup || (() => {});
    },
    on: () => () => {},
  }, {
    declaredInject: plugin.inject,
    services: {
      remote: { $stream: () => ({ async *[Symbol.asyncIterator]() {}, dispose: () => {} }) },
      'remote.agentPresets': agentPresetsSvc,
      'remote.workspaceFiles': workspaceFilesSvc,
    },
  });

  // Must not throw without inject during mount or QuickstartDock render
  plugin.apply(guardedCtx);
  const qsSlot = registered.find((r) => r.name === 'conversation.input.dock' && r.id === 'bizsim-quickstart');
  assert.ok(qsSlot, 'bizsim-quickstart slot registered');

  const inputActions = { setDraft: () => {}, submit: () => {} };
  const el1 = qsSlot.comp({
    sessionId: 's-guarded',
    session: { id: 's-guarded', blank: true, projectionValues: {} },
    input: { draft: '' },
    inputActions,
  });
  assert.doesNotThrow(() => renderFull(runtime.render(el1.type, el1.props)));
  await flush();
  const el2 = qsSlot.comp({
    sessionId: 's-guarded',
    session: { id: 's-guarded', blank: true, projectionValues: {} },
    input: { draft: '' },
    inputActions,
  });
  const rendered = renderFull(runtime.render(el2.type, el2.props));
  assert.equal(findAll(rendered, (n) => n.type === 'button').length, 4, 'QuickstartDock renders dismiss + 3 UX v7 cards once host default Lead resolves');

  // Boundary: minimal host without remote.agentPresets degrades cleanly to null without throwing
  for (const cleanup of disposers.splice(0)) cleanup();
  registered.length = 0;
  resetQuickstartState();
  const minimalCtx = guardCordisCtx({
    locale: { bind: () => t, register: () => () => {}, getLocale: () => ({ active: 'en' }), subscribe: () => () => {} },
    slots: {
      inject: (_name, fn) => fn(),
      register: (opts, comp) => {
        registered.push({ ...opts, comp });
        return () => {};
      },
    },
    sessions: { list: { getSnapshot: () => ({ ids: [], byId: {} }), subscribe: () => () => {} } },
    sidebarRightTabs: { register: () => () => {} },
    sidebarRight: { openTab: () => {}, openResource: () => {} },
    workspaces: { list: { getSnapshot: () => ({ items: [] }), subscribe: () => () => {} } },
    effect: (fn) => {
      const cleanup = fn();
      if (typeof cleanup === 'function') disposers.push(cleanup);
      return cleanup || (() => {});
    },
    on: () => () => {},
  }, {
    declaredInject: plugin.inject,
    services: {
      remote: { $stream: () => ({ async *[Symbol.asyncIterator]() {}, dispose: () => {} }) },
    },
  });
  plugin.apply(minimalCtx);
  const qsMin = registered.find((r) => r.name === 'conversation.input.dock' && r.id === 'bizsim-quickstart');
  const elMin = qsMin.comp({
    sessionId: 's-min',
    session: { id: 's-min', blank: true, projectionValues: {} },
    input: { draft: '' },
    inputActions,
  });
  assert.equal(renderFull(runtime.render(elMin.type, elMin.props)), null);
  for (const cleanup of disposers) cleanup();
  resetQuickstartState();
  resetStore();
});

test('ExpertToolCard safely handles preparing/start/result, malformed argsRaw, child navigation, and cached panelist verdicts', () => {
  const runtime = hooksRuntime();
  createClient(runtime.React, {
    TextShimmer: (props) => runtime.React.createElement('span', { className: 'mock-shimmer', 'data-active': props.active }, props.children),
    Button: (props) => runtime.React.createElement('button', { type: 'button', title: props.title, onClick: props.onClick }, props.children),
    Tag: (props) => runtime.React.createElement('span', { className: 'mock-tag', 'data-tone': props.tone }, props.children),
    StateDot: (props) => runtime.React.createElement('span', { className: 'mock-dot', 'data-state': props.state }),
  });

  assert.deepEqual(EXPERT_TOOL_NAMES, ['analyst', 'critic', 'panelist', 'validator']);
  assert.equal(extractSubagentId({ kind: 'tool_result', content: [{ type: 'text', text: 'started subagent child-42' }] }), 'child-42');
  assert.equal(extractArtifactPath('Write panel/verdicts/cfo.json carefully'), 'panel/verdicts/cfo.json');
  assert.equal(extractArtifactPath('Read ../../etc/passwd now'), null);
  assert.deepEqual(parseToolCallArgs({ phase: 'start', argsRaw: '{bad' }), {});

  const prepTree = withInertHooks(() => renderFull(ExpertToolCard({ t, toolName: 'analyst', phase: 'preparing', block: { phase: 'preparing', callId: 'c0', name: 'analyst' } })));
  assert.match(textOf(prepTree), /tool\.role\.analyst/);

  const startTree = withInertHooks(() => renderFull(ExpertToolCard({
    t,
    toolName: 'critic',
    phase: 'start',
    block: {
      phase: 'start',
      callId: 'c1',
      name: 'critic',
      time: 1000,
      argsRaw: JSON.stringify({ description: 'Stress-test churn', prompt: 'Inspect basis/BASIS.md and write panel/verdicts/critic.json' }),
    },
    openFile: () => {},
  })));
  assert.match(textOf(startTree), /Stress-test churn/);
  assert.ok(findAll(startTree, (n) => n.props?.className === 'mock-shimmer' && n.props['data-active'] === true).length >= 1);

  const openedResources = [];
  const openedFiles = [];
  const resTree = withInertHooks(() => renderFull(ExpertToolCard({
    t,
    toolName: 'panelist',
    phase: 'result',
    sessionId: 'sess-1',
    cwd: '/ws/case-run',
    block: {
      kind: 'tool_result',
      callId: 'c2',
      isError: false,
      time: 6500,
      call: {
        name: 'panelist',
        time: 1500,
        argsRaw: JSON.stringify({ description: 'CFO panel verdict', prompt: 'Write panel/verdicts/cfo.json' }),
      },
      content: [{ type: 'text', text: 'started subagent child-42' }],
    },
    cachedVerdicts: [{ lens: 'cfo', verdict: 'conditional', confidence: 4 }],
    useSessions: (sel) => sel({ byId: { 'child-42': { status: 'idle', running: false } } }),
    openResource: (addr, opts) => openedResources.push({ addr, opts }),
    openFile: (file) => openedFiles.push(file),
  })));
  const txt = textOf(resTree);
  assert.match(txt, /CFO panel verdict/);
  assert.match(txt, /verdict\.conditional/);
  assert.doesNotMatch(txt, /started subagent child-42/);
  const buttons = findAll(resTree, (n) => n.type === 'button');
  assert.equal(buttons.length, 2);
  for (const btn of buttons) btn.props.onClick();
  assert.equal(openedResources.length, 1);
  assert.match(openedResources[0].addr, /^dsh-resource:\/\/subagentchat\/session\/child-42\?/);
  assert.equal(openedFiles[0], 'panel/verdicts/cfo.json');

  const errTree = withInertHooks(() => renderFull(ExpertToolCard({
    t,
    toolName: 'validator',
    phase: 'result',
    block: { kind: 'tool_result', callId: 'c3', isError: true, call: { name: 'validator', argsRaw: '{bad' }, content: [{ type: 'text', text: 'boom' }] },
  })));
  assert.ok(findAll(errTree, (n) => n.props?.className === 'mock-dot' && n.props['data-state'] === 'error').length === 1);
});

test('ExpertToolCard resolves DSH 0.2.2 short-name receipts and block.meta.name via subagentCatalog to real child UUIDs', () => {
  const runtime = hooksRuntime();
  createClient(runtime.React, {
    TextShimmer: (props) => runtime.React.createElement('span', { className: 'mock-shimmer', 'data-active': props.active }, props.children),
    Button: (props) => runtime.React.createElement('button', { type: 'button', title: props.title, onClick: props.onClick }, props.children),
    Tag: (props) => runtime.React.createElement('span', { className: 'mock-tag', 'data-tone': props.tone }, props.children),
    StateDot: (props) => runtime.React.createElement('span', { className: 'mock-dot', 'data-state': props.state }),
  });
  const t = (k) => k;

  const catalog = [
    { id: 'sess-uuid-analyst-1', name: 'analyst-1', createdAt: 1000, mode: 'continuable', label: 'Market sizing' },
    { id: 'sess-uuid-critic-2', name: 'critic-2', createdAt: 2000, mode: 'one-shot', label: 'Red team' },
  ];
  const statuses = new Map([['sess-uuid-analyst-1', { running: true }]]);
  const opened = [];

  // 1. Text receipt `started subagent analyst-1` resolves to real UUID `sess-uuid-analyst-1` for status & openResource.
  const namedTree = withInertHooks(() => renderFull(ExpertToolCard({
    t,
    toolName: 'analyst',
    phase: 'result',
    sessionId: 'sess-lead',
    block: {
      kind: 'tool_result',
      callId: 'c-named-1',
      isError: false,
      call: { name: 'analyst', argsRaw: JSON.stringify({ description: 'Market sizing' }) },
      content: [{ type: 'text', text: 'started subagent analyst-1' }],
    },
    useSessions: (sel) => sel({
      byId: { 'sess-uuid-analyst-1': { status: 'running', running: true } },
      projectionsBySession: { 'sess-lead': { values: { subagentCatalog: catalog } } },
    }),
    useSessionStatus: (sel) => sel(statuses),
    openResource: (addr, opts) => opened.push({ addr, opts }),
  })));
  assert.ok(
    findAll(namedTree, (n) => n.props?.className === 'mock-dot' && n.props['data-state'] === 'ongoing').length === 1,
    'short-name receipt must resolve real UUID status (ongoing dot)',
  );
  assert.ok(
    findAll(namedTree, (n) => n.props?.className === 'mock-shimmer' && n.props['data-active'] === true).length === 1,
    'short-name receipt must resolve real UUID status (active shimmer)',
  );
  const btns1 = findAll(namedTree, (n) => n.type === 'button');
  assert.equal(btns1.length, 1);
  btns1[0].props.onClick();
  assert.equal(opened.length, 1);
  assert.match(opened[0].addr, /^dsh-resource:\/\/subagentchat\/session\/sess-uuid-analyst-1\?.*mode=continuable/);

  // 2. Top-level result `block.meta: { kind: 'activation', name: 'critic-2' }` resolves even when text is absent.
  const metaTree = withInertHooks(() => renderFull(ExpertToolCard({
    t,
    toolName: 'critic',
    phase: 'result',
    sessionId: 'sess-lead',
    block: {
      kind: 'tool_result',
      callId: 'c-meta-2',
      isError: false,
      meta: { kind: 'activation', name: 'critic-2' },
      call: { name: 'critic', argsRaw: JSON.stringify({ description: 'Red team' }) },
      content: [],
    },
    useSessions: (sel) => sel({
      byId: { 'sess-uuid-critic-2': { status: 'idle', running: false } },
      projectionsBySession: { 'sess-lead': { values: { subagentCatalog: catalog } } },
    }),
    openResource: (addr, opts) => opened.push({ addr, opts }),
  })));
  const btns2 = findAll(metaTree, (n) => n.type === 'button');
  assert.equal(btns2.length, 1);
  btns2[0].props.onClick();
  assert.equal(opened.length, 2);
  assert.match(opened[1].addr, /^dsh-resource:\/\/subagentchat\/session\/sess-uuid-critic-2\?.*mode=one-shot/);
});

test('QuickstartDock enforces 4-guard isolation (Lead/default Lead, blank, no case, empty draft) and only sets draft', async () => {
  resetQuickstartState();
  resetStore();
  const runtime = hooksRuntime();
  createClient(runtime.React, {
    Button: (props) => runtime.React.createElement('button', { type: 'button', 'aria-label': props['aria-label'], onClick: props.onClick }, props.children),
  });

  const drafts = [];
  let submits = 0;
  const inputActions = {
    setDraft: (value) => drafts.push(value),
    submit: () => { submits += 1; },
  };

  // Explicit non-Lead -> silent null
  const ptcTree = runtime.render(QuickstartDock, {
    t,
    sessionId: 's-ptc',
    session: { id: 's-ptc', blank: true, projectionValues: { agentPreset: 'ptc' } },
    input: { draft: '' },
    inputActions,
  });
  assert.equal(ptcTree, null);

  // Explicit Lead + blank + empty draft -> renders dismiss + 2 draft-only actions (noDoc, sample) when optional callbacks omitted
  const leadTree = renderFull(runtime.render(QuickstartDock, {
    t,
    sessionId: 's-lead',
    session: { id: 's-lead', blank: true, projectionValues: { agentPreset: 'lead' } },
    input: { draft: '' },
    inputActions,
  }));
  const btns = findAll(leadTree, (n) => n.type === 'button');
  assert.equal(btns.length, 3); // dismiss + noDoc + sample
  btns[1].props.onClick();
  assert.equal(drafts.length, 1);
  assert.match(drafts[0], /^intake\.draft\./);
  assert.equal(submits, 0);

  // Dismiss hides dock for this session
  btns[0].props.onClick();
  const dismissedTree = renderFull(runtime.render(QuickstartDock, {
    t,
    sessionId: 's-lead',
    session: { id: 's-lead', blank: true, projectionValues: { agentPreset: 'lead' } },
    input: { draft: '' },
    inputActions,
  }));
  assert.equal(dismissedTree, null);

  // Non-empty draft -> shows calm idea-only cue (zero action buttons, zero auto-submit)
  const nonEmptyTree = renderFull(runtime.render(QuickstartDock, {
    t,
    sessionId: 's-lead-2',
    session: { id: 's-lead-2', blank: true, projectionValues: { agentPreset: 'lead' } },
    input: { draft: 'existing draft' },
    inputActions,
  }));
  assert.match(textOf(nonEmptyTree), /intake\.cue\.ideaOnly/);
  assert.equal(findAll(nonEmptyTree, (n) => n.type === 'button').length, 0);

  // Undefined agentPreset resolves via host remote.agentPresets.list() when default is 'lead'
  const remoteLead = {
    agentPresets: { list: async () => ({ ok: true, value: { presets: [{ id: 'lead', isDefault: true }] } }) },
  };
  const tree1 = renderFull(runtime.render(QuickstartDock, {
    t,
    sessionId: 's-default',
    session: { id: 's-default', blank: true, projectionValues: {} },
    input: { draft: '' },
    remote: remoteLead,
    inputActions,
  }));
  assert.equal(tree1, null); // wait until async host default resolves
  await flush();
  const tree2 = renderFull(runtime.render(QuickstartDock, {
    t,
    sessionId: 's-default',
    session: { id: 's-default', blank: true, projectionValues: {} },
    input: { draft: '' },
    remote: remoteLead,
    inputActions,
  }));
  assert.equal(findAll(tree2, (n) => n.type === 'button').length, 3);

  // DSH SessionSnapshot shape (`session: { sessionId, blank: true }` without `projectionValues`)
  // resolves `agentPreset` from `useSessions` or `setOptionalRemote` fallback.
  const snapRt = hooksRuntime();
  createClient(snapRt.React, {
    Button: (props) => snapRt.React.createElement('button', { type: 'button', 'aria-label': props['aria-label'], onClick: props.onClick }, props.children),
  });
  setOptionalRemote(remoteLead);
  await flush();
  const snapTree = renderFull(snapRt.render(QuickstartDock, {
    t,
    sessionId: 's-snap',
    session: { sessionId: 's-snap', blank: true },
    useSessions: (sel) => sel({ byId: { 's-snap': { cwd: '/ws/empty', blank: true, projectionValues: {} } } }),
    input: { draft: '' },
    inputActions,
  }));
  assert.equal(findAll(snapTree, (n) => n.type === 'button').length, 3);
  snapRt.dispose();
  runtime.dispose();

  // Active bound case -> silent null
  const boundRt = hooksRuntime();
  createClient(boundRt.React, {
    Button: (props) => boundRt.React.createElement('button', { type: 'button', 'aria-label': props['aria-label'], onClick: props.onClick }, props.children),
  });
  store['session:s-bound'] = { started: true, seq: { value: 0 }, loading: false, data: { run: { id: 'case-x', path: '/ws/case-x' } }, error: null, failure: null, listeners: [] };
  const boundProps = {
    t,
    sessionId: 's-bound',
    session: { id: 's-bound', blank: true, projectionValues: { agentPreset: 'lead' } },
    input: { draft: '' },
    inputActions,
  };
  boundRt.render(QuickstartDock, boundProps);
  const boundTree = renderFull(boundRt.render(QuickstartDock, boundProps));
  assert.equal(boundTree, null);
  resetStore();
  resetQuickstartState();
});

test('CaseDocActions scopes strictly to case paths, opens Brief tab, and copies FINAL one-pager', async () => {
  const runtime = hooksRuntime();
  const copied = [];
  createClient(runtime.React, {
    Button: (props) => runtime.React.createElement('button', { type: 'button', title: props.title, onClick: props.onClick }, props.children),
    writeClipboard: async (value) => { copied.push(value); return true; },
  });

  assert.equal(matchCaseDocPath('/tmp/readme.md'), null);
  assert.ok(matchCaseDocPath('/ws/runs/case-alpha/deliverables/FINAL.md'));

  assert.equal(withInertHooks(() => CaseDocActions({ t, absolutePath: '/tmp/readme.md' })), null);

  const openedTabs = [];
  const basisTree = renderFull(runtime.render(() => CaseDocActions({
    t,
    absolutePath: '/ws/runs/case-alpha/basis/BASIS.md',
    sidebarRight: { openTab: (kind, opts) => openedTabs.push({ kind, opts }) },
  })));
  const basisBtns = findAll(basisTree, (n) => n.type === 'button');
  assert.equal(basisBtns.length, 1);
  basisBtns[0].props.onClick();
  assert.equal(openedTabs[0].opts.params.section, 'brief');

  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    assert.match(String(url), /^bizsim\/final\?run=/);
    return { ok: true, text: async () => JSON.stringify({ content: '# Decision Final One Pager\nGo with pilot.' }) };
  };
  try {
    const finalTree = renderFull(runtime.render(() => CaseDocActions({
      t,
      absolutePath: '/ws/runs/case-alpha/deliverables/FINAL.md',
      sidebarRight: { openTab: () => {} },
    })));
    const finalBtns = findAll(finalTree, (n) => n.type === 'button');
    assert.equal(finalBtns.length, 2);
    await finalBtns[1].props.onClick();
    await flush();
    await flush();
    assert.deepEqual(copied, ['# Decision Final One Pager\nGo with pilot.']);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('H1/H2 pending highlights brief sections, composer padding clears float, and studio polish guards edge cases', () => {
  const mkProj = (hitlType) => ({
    run: { id: 'case-demo', path: '/ws/runs/case-demo', as_of: '2026-11-28T00:00:00.000Z' },
    readiness: { state: 'ready' },
    brief: {
      call: { recommendation: 'conditional_go', confidence: 'medium', confidence_reason: 'pilot' },
      crux: [{ claim: 'c1', status: 'verified' }],
      against: { dissent: [{ lens: 'cfo', claim: 'cap burn' }] },
      gaps: [],
      ask: { question: 'Approve pilot?', options: [{ id: 'approve', label: 'Approve' }] },
    },
    ask: hitlType ? { hitl: { type: hitlType } } : { hitl: null },
  });
  const hlTree = briefDocument({ t, p: mkProj('review_route') });
  const h2Tree = briefDocument({ t, p: mkProj('candidate_disposition') });
  const plainTree = briefDocument({ t, p: mkProj(null) });
  assert.equal(findAll(hlTree, (n) => String(n.props?.className || '').includes('bsim-section--highlight')).length >= 1, true);
  assert.equal(findAll(h2Tree, (n) => String(n.props?.className || '').includes('bsim-section--highlight')).length >= 1, true);
  assert.equal(findAll(plainTree, (n) => String(n.props?.className || '').includes('bsim-section--highlight')).length, 0);

  assert.match(SURFACE_CSS, /\.bsim-view--wide\s*\{[^}]*padding-bottom:\s*1\d\dpx/);
  assert.ok(WHAT_IF_FORMULAS['calc.runway.v1']);
  assert.equal(computeWhatIfMetric('calc.runway.v1', { cash: '   ', monthly_burn: 100 }), null);

  createClient(null, null);
  const barTree = renderFull(EvidenceCoverageBar({
    t,
    evidence: { total: 6, usable: 3, conditional: 1, missing: 1, conflicting: 0 },
  }));
  assert.doesNotMatch(textOf(barTree), /studio\.covConflicting 1/);
});

test('CaseDocActions cachedBriefText scopes fallback strictly to runRoot and refuses cross-case copy', async () => {
  resetStore();
  const runtime = hooksRuntime();
  const copied = [];
  createClient(runtime.React, {
    Button: (props) => runtime.React.createElement('button', { type: 'button', title: props.title, onClick: props.onClick }, props.children),
    writeClipboard: async (value) => { copied.push(value); return true; },
  });
  storeEntry('session:case-a').data = {
    run: { id: 'case-A', path: '/ws/runs/case-A' },
    brief: { call: { recommendation: 'no_go', confidence_reason: 'CONFIDENTIAL CASE A REASON' } },
  };
  const origFetch = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: false, status: 404, text: async () => '' });
  try {
    const propsB = {
      t,
      absolutePath: '/ws/runs/case-B/deliverables/FINAL.md',
      sidebarRight: { openTab: () => {} },
    };
    const treeB1 = renderFull(runtime.render(CaseDocActions, propsB));
    const btnsB1 = findAll(treeB1, (n) => n.type === 'button');
    assert.equal(btnsB1.length, 2);
    await btnsB1[1].props.onClick();
    await flush();
    await flush();
    const treeB2 = renderFull(runtime.render(CaseDocActions, propsB));
    assert.deepEqual(copied, [], 'must never copy case-A cached brief when case-B /bizsim/final fails');
    assert.doesNotMatch(textOf(treeB2), /docActions\.copied/, 'button must not report Copied when no case-B brief exists');
    assert.match(textOf(treeB2), /docActions\.emptyFinal/, 'button reports emptyFinal when case-B has no cached or fetched brief');

    storeEntry('session:case-b').data = {
      run: { id: 'case-B', path: '/ws/runs/case-B/' },
      brief: { call: { recommendation: 'go', confidence_reason: 'CASE B OWN SUMMARY' } },
    };
    const btnsB2 = findAll(treeB2, (n) => n.type === 'button');
    await btnsB2[1].props.onClick();
    await flush();
    await flush();
    const treeB3 = renderFull(runtime.render(CaseDocActions, propsB));
    assert.deepEqual(copied, ['case-B\ngo\nCASE B OWN SUMMARY'], 'matching runRoot cached brief still works as case-scoped fallback');
    assert.match(textOf(treeB3), /docActions\.copied/);
  } finally {
    globalThis.fetch = origFetch;
    runtime.dispose();
    resetStore();
  }
});

// BUG-459 regression
test('CaseDocActions matches adopted and imported non-case run directories while ignoring _inbox and hidden dirs', () => {
  assert.deepEqual(matchCaseDocPath('/ws/runs/legacy-alpha/deliverables/FINAL.md'), {
    runRoot: '/ws/runs/legacy-alpha',
    isFinal: true,
  });
  assert.deepEqual(matchCaseDocPath('/ws/runs/deal-q4/basis/BASIS.md'), {
    runRoot: '/ws/runs/deal-q4',
    isFinal: false,
  });
  assert.deepEqual(matchCaseDocPath('C:\\ws\\runs\\adopted-run\\deliverables\\FINAL.md'), {
    runRoot: 'C:\\ws\\runs\\adopted-run',
    isFinal: true,
  });
  // Boundary: temporary inbox, hidden directories, root README under runs/, and non-runs paths return null.
  assert.equal(matchCaseDocPath('/ws/runs/_inbox-abc/BP.md'), null);
  assert.equal(matchCaseDocPath('/ws/runs/.archive/deliverables/FINAL.md'), null);
  assert.equal(matchCaseDocPath('/ws/runs/README.md'), null);
  assert.equal(matchCaseDocPath('/ws/docs/note.md'), null);

  const runtime = hooksRuntime();
  try {
    createClient(runtime.React, {
      Button: (props) => runtime.React.createElement('button', { type: 'button', title: props.title, onClick: props.onClick }, props.children),
    });
    const tree = renderFull(runtime.render(CaseDocActions, {
      t,
      absolutePath: '/ws/runs/legacy-alpha/basis/BASIS.md',
      sidebarRight: { openTab: () => {} },
    }));
    assert.ok(tree && findAll(tree, (n) => n.type === 'button').length === 1);
  } finally {
    runtime.dispose();
  }
});

// BUG-435 regression
test('ExpertToolCard uses valid DSH ui-primitives icons across all four roles', () => {
  const iconsSourcePath = path.resolve(process.cwd(), 'vendor/dsh/packages/client/ui-primitives/src/icons/index.tsx');
  const iconsSource = fs.readFileSync(iconsSourcePath, 'utf8');
  const exportedIcons = new Set(
    Array.from(iconsSource.matchAll(/export const (Icon[A-Za-z0-9]+)\b/g), (m) => m[1]),
  );
  assert.ok(exportedIcons.size > 20, 'vendor DSH ui-primitives icon index must parse real exported icons');

  const runtime = hooksRuntime();
  try {
    const mockPrimitives = {
      Tag: (props) => runtime.React.createElement('span', { className: 'dsh-tag' }, props.children),
      StateDot: (props) => runtime.React.createElement('span', { className: 'dsh-dot', 'data-state': props.state }),
      TextShimmer: (props) => runtime.React.createElement('span', { className: props.className }, props.children),
    };
    for (const iconName of exportedIcons) {
      mockPrimitives[iconName] = (props) => runtime.React.createElement('svg', {
        'data-dsh-icon': iconName,
        width: props && props.size,
      });
    }
    createClient(runtime.React, mockPrimitives);

    for (const role of EXPERT_TOOL_NAMES) {
      const tree = renderFull(runtime.render(ExpertToolCard, {
        t,
        toolName: role,
        block: { call: { args: { description: `Run ${role}` } }, kind: 'text', time: 1200 },
      }));
      const iconSvgs = findAll(tree, (n) => n.type === 'svg' && typeof n.props?.['data-dsh-icon'] === 'string');
      assert.equal(iconSvgs.length, 1, `ExpertToolCard role=${role} must render a valid exported DSH ui-primitives icon`);
      assert.equal(exportedIcons.has(iconSvgs[0].props['data-dsh-icon']), true);
    }
  } finally {
    runtime.dispose();
  }
});

test('ExpertToolCard resolves open artifact against cached runPath on workspace cwd', () => {
  resetStore();
  const runtime = hooksRuntime();
  createClient(runtime.React, {
    TextShimmer: (props) => runtime.React.createElement('span', null, props.children),
    Button: (props) => runtime.React.createElement('button', { type: 'button', title: props.title, onClick: props.onClick }, props.children),
    Tag: (props) => runtime.React.createElement('span', null, props.children),
    StateDot: (props) => runtime.React.createElement('span', null),
  });
  try {
    assert.equal(extractArtifactPath('Inspect runs/case-rich/basis/BASIS.md'), 'basis/BASIS.md');

    storeEntry('session:sess-cached-run').data = { run: { path: '/ws/runs/case-cached' } };
    const openedDocs = [];
    const cachedTree = withInertHooks(() => renderFull(ExpertToolCard({
      t,
      toolName: 'panelist',
      sessionId: 'sess-cached-run',
      cwd: '/ws',
      block: {
        kind: 'tool-result',
        isError: false,
        call: { args: { description: 'Panel', prompt: 'Inspect runs/case-cached/basis/BASIS.md' } },
        content: [{ type: 'text', text: 'started subagent child-cached' }],
      },
      openDocument: (sid, rPath, rel) => { openedDocs.push({ sid, rPath, rel }); return true; },
      openFile: () => { throw new Error('should prefer openDocument when runPath is available'); },
      openResource: () => {},
    })));
    const docButtons = findAll(cachedTree, (n) => n.type === 'button');
    assert.equal(docButtons.length, 2);
    docButtons[1].props.onClick();
    assert.deepEqual(openedDocs, [{ sid: 'sess-cached-run', rPath: '/ws/runs/case-cached', rel: 'basis/BASIS.md' }]);

    const openedFallback = [];
    const fallbackTree = withInertHooks(() => renderFull(ExpertToolCard({
      t,
      toolName: 'panelist',
      sessionId: 'sess-cached-run',
      cwd: '/ws',
      block: {
        kind: 'tool-result',
        isError: false,
        call: { args: { description: 'Panel', prompt: 'Write panel/verdicts/cfo.json' } },
        content: [{ type: 'text', text: 'started subagent child-cached' }],
      },
      openFile: (p) => openedFallback.push(p),
    })));
    findAll(fallbackTree, (n) => n.type === 'button')[0].props.onClick();
    assert.deepEqual(openedFallback, ['/ws/runs/case-cached/panel/verdicts/cfo.json']);
  } finally {
    resetStore();
    runtime.dispose();
  }
});

test('ExpertToolCard reads PartialArguments text fields during start phase without falling back to preparing', () => {
  const runtime = hooksRuntime();
  createClient(runtime.React, {
    TextShimmer: (props) => runtime.React.createElement('span', { className: 'mock-shimmer', 'data-active': props.active }, props.children),
    Button: (props) => runtime.React.createElement('button', { type: 'button', title: props.title, onClick: props.onClick }, props.children),
    Tag: (props) => runtime.React.createElement('span', null, props.children),
    StateDot: (props) => runtime.React.createElement('span', null),
  });
  try {
    const raw = JSON.stringify({ description: 'Verify cash runway', prompt: 'Write basis/BASIS.md carefully' });
    const startCall = {
      phase: 'start',
      callId: 'c-partial',
      name: 'analyst',
      args: PartialArguments.fromText(raw),
      argsRaw: raw,
    };
    const parsed = parseToolCallArgs(startCall);
    assert.equal(parsed.description, 'Verify cash runway');
    assert.equal(parsed.prompt, 'Write basis/BASIS.md carefully');

    const tree = renderFull(runtime.render(ExpertToolCard, {
      t,
      toolName: 'analyst',
      phase: 'start',
      block: startCall,
      openFile: () => {},
    }));
    const txt = textOf(tree);
    assert.match(txt, /Verify cash runway/);
    assert.match(txt, /tool\.artifact\.basis/);
    assert.match(txt, /basis\/BASIS\.md/);
    assert.doesNotMatch(txt, /tool\.preparing/);

    // Boundary: streaming partial JSON (not yet closed) still exposes streamed description string
    const streaming = new PartialArguments();
    streaming.append('{"description":"Streaming check"');
    const streamingTree = renderFull(runtime.render(ExpertToolCard, {
      t,
      toolName: 'analyst',
      phase: 'start',
      block: { phase: 'start', callId: 'c-stream', name: 'analyst', args: streaming, argsRaw: '{"description":"Streaming check"' },
    }));
    assert.match(textOf(streamingTree), /Streaming check/);
  } finally {
    runtime.dispose();
  }
});

test('ExpertToolCard reads useSessionStatus running true for unopened background subagent even when sessions summary running is false', () => {
  const runtime = hooksRuntime();
  createClient(runtime.React, {
    TextShimmer: (props) => runtime.React.createElement('span', { className: 'mock-shimmer', 'data-active': props.active }, props.children),
    Button: (props) => runtime.React.createElement('button', { type: 'button', title: props.title, onClick: props.onClick }, props.children),
    Tag: (props) => runtime.React.createElement('span', null, props.children),
    StateDot: (props) => runtime.React.createElement('span', { className: 'mock-dot', 'data-state': props.state }),
  });
  try {
    const statuses = new Map([['sub-bg-1', { running: true }]]);
    const runningTree = renderFull(runtime.render(ExpertToolCard, {
      t,
      toolName: 'analyst',
      phase: 'result',
      sessionId: 'sess-parent',
      block: {
        kind: 'tool-result',
        callId: 'c-bg',
        isError: false,
        time: 2000,
        callTime: 1000,
        call: { name: 'analyst', argsRaw: JSON.stringify({ description: 'Background audit' }) },
        content: [{ type: 'text', text: 'started subagent sub-bg-1' }],
      },
      useSessions: (sel) => sel({ byId: { 'sub-bg-1': { id: 'sub-bg-1', running: false } } }),
      useSessionStatus: (sel) => sel(statuses),
    }));
    assert.match(textOf(runningTree), /tool\.status\.running/);
    assert.doesNotMatch(textOf(runningTree), /tool\.status\.done/);
    assert.equal(findAll(runningTree, (n) => n.props?.className === 'mock-dot' && n.props['data-state'] === 'ongoing').length, 1);
    assert.equal(findAll(runningTree, (n) => n.props?.className === 'mock-shimmer' && n.props['data-active'] === true).length, 1);

    // Boundary: when useSessionStatus says running: false, card transitions to done
    const finishedStatuses = new Map([['sub-bg-1', { running: false }]]);
    const doneTree = renderFull(runtime.render(ExpertToolCard, {
      t,
      toolName: 'analyst',
      phase: 'result',
      sessionId: 'sess-parent',
      block: {
        kind: 'tool-result',
        callId: 'c-bg',
        isError: false,
        time: 2000,
        callTime: 1000,
        call: { name: 'analyst', argsRaw: JSON.stringify({ description: 'Background audit' }) },
        content: [{ type: 'text', text: 'started subagent sub-bg-1' }],
      },
      useSessions: (sel) => sel({ byId: { 'sub-bg-1': { id: 'sub-bg-1', running: false } } }),
      useSessionStatus: (sel) => sel(finishedStatuses),
    }));
    assert.match(textOf(doneTree), /tool\.status\.done/);
    assert.equal(findAll(doneTree, (n) => n.props?.className === 'mock-dot' && n.props['data-state'] === 'done').length, 1);
  } finally {
    runtime.dispose();
  }
});

test('ExpertToolCard renders elapsed duration from real ToolResultNode callTime', () => {
  const runtime = hooksRuntime();
  createClient(runtime.React, {
    TextShimmer: (props) => runtime.React.createElement('span', null, props.children),
    Button: (props) => runtime.React.createElement('button', { type: 'button', title: props.title, onClick: props.onClick }, props.children),
    Tag: (props) => runtime.React.createElement('span', null, props.children),
    StateDot: (props) => runtime.React.createElement('span', null),
  });
  try {
    const tree = renderFull(runtime.render(ExpertToolCard, {
      t,
      toolName: 'analyst',
      phase: 'result',
      block: {
        kind: 'tool-result',
        callId: 'c-time',
        isError: false,
        time: 1700000012500,
        callTime: 1700000000000,
        call: { name: 'analyst', argsRaw: JSON.stringify({ description: 'Timing check' }) },
        content: [{ type: 'text', text: 'started subagent child-time' }],
      },
    }));
    assert.match(textOf(tree), /tool\.elapsed 13s/);

    // Boundary: null callTime or inverted timestamps do not render NaN or negative numbers
    const nullTimeTree = renderFull(runtime.render(ExpertToolCard, {
      t,
      toolName: 'analyst',
      phase: 'result',
      block: {
        kind: 'tool-result',
        callId: 'c-null-time',
        isError: false,
        time: 1000,
        callTime: null,
        call: { name: 'analyst', argsRaw: JSON.stringify({ description: 'Null timing' }) },
        content: [],
      },
    }));
    assert.doesNotMatch(textOf(nullTimeTree), /tool\.elapsed/);
  } finally {
    runtime.dispose();
  }
});

test('ExpertToolCard attributes panelist verdict by artifact path and word boundary, uses continuable subagent mode, and omits preparing on truncated call null results', () => {
  const runtime = hooksRuntime();
  createClient(runtime.React, {
    TextShimmer: (props) => runtime.React.createElement('span', null, props.children),
    Button: (props) => runtime.React.createElement('button', { type: 'button', title: props.title, onClick: props.onClick }, props.children),
    Tag: (props) => runtime.React.createElement('span', { className: 'mock-tag', 'data-tone': props.tone }, props.children),
    StateDot: (props) => runtime.React.createElement('span', null),
  });
  try {
    const openedResources = [];
    const cfoTree = renderFull(runtime.render(ExpertToolCard, {
      t,
      toolName: 'panelist',
      phase: 'result',
      sessionId: 'sess-p',
      block: {
        kind: 'tool-result',
        callId: 'c-cfo',
        isError: false,
        time: 5000,
        callTime: 1000,
        call: {
          name: 'panelist',
          argsRaw: JSON.stringify({
            description: 'CFO pricing review',
            prompt: 'Evaluate pricing options and feedback loops; write panel/verdicts/cfo.json',
          }),
        },
        content: [{ type: 'text', text: 'started subagent child-cfo' }],
      },
      cachedVerdicts: [
        { lens: 'ops', verdict: 'oppose', confidence: 2 },
        { lens: 'cfo', verdict: 'strong_support', confidence: 5 },
      ],
      useSessions: (sel) => sel({
        byId: { 'child-cfo': { id: 'child-cfo', running: false } },
        projectionsBySession: {
          'sess-p': { values: { subagentCatalog: [{ id: 'child-cfo', mode: 'continuable' }] } },
        },
      }),
      openResource: (addr, opts) => openedResources.push({ addr, opts }),
    }));
    const cfoTxt = textOf(cfoTree);
    assert.match(cfoTxt, /verdict\.support/);
    assert.doesNotMatch(cfoTxt, /verdict\.oppose/);
    const subBtn = findAll(cfoTree, (n) => n.type === 'button')[0];
    subBtn.props.onClick();
    assert.equal(openedResources.length, 1);
    assert.match(openedResources[0].addr, /mode=continuable/);

    // Boundary: truncated ToolResultNode with call: null and isError: true does not render tool.preparing
    const truncErrTree = renderFull(runtime.render(ExpertToolCard, {
      t,
      toolName: 'analyst',
      phase: 'result',
      block: {
        kind: 'tool-result',
        callId: 'c-trunc',
        isError: true,
        call: null,
        callTime: null,
        content: [],
      },
    }));
    assert.match(textOf(truncErrTree), /tool\.status\.error/);
    assert.doesNotMatch(textOf(truncErrTree), /tool\.preparing/);
  } finally {
    runtime.dispose();
  }
});

test('BUG-566: CaseDocActions refuses 400 symlink or 500 error as copyFailed without copying stub and anchors matchCaseDocPath to innermost runs segment', async () => {
  resetStore();
  assert.deepEqual(matchCaseDocPath('<home>/runs/proj-a/runs/case-rich/deliverables/FINAL.md'), {
    runRoot: '<home>/runs/proj-a/runs/case-rich',
    isFinal: true,
  });
  const runtime = hooksRuntime();
  const copied = [];
  createClient(runtime.React, {
    Button: (props) => runtime.React.createElement('button', { type: 'button', title: props.title, onClick: props.onClick }, props.children),
    writeClipboard: async (value) => { copied.push(value); return true; },
  });
  storeEntry('session:case-sym').data = {
    run: { id: 'case-symlink', path: '/ws/runs/case-symlink' },
    brief: { call: { recommendation: 'conditional_go', confidence_reason: 'SHOULD NOT BE COPIED AS FINAL' } },
  };
  const origFetch = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: false,
    status: 400,
    text: async () => JSON.stringify({ error: 'symlink FINAL refused', code: 'symlink-final' }),
  });
  try {
    const props = {
      t,
      absolutePath: '/ws/runs/case-symlink/deliverables/FINAL.md',
      sidebarRight: { openTab: () => {} },
    };
    const tree1 = renderFull(runtime.render(CaseDocActions, props));
    const btns = findAll(tree1, (n) => n.type === 'button');
    assert.equal(btns.length, 2);
    await btns[1].props.onClick();
    await flush();
    await flush();
    const tree2 = renderFull(runtime.render(CaseDocActions, props));
    assert.deepEqual(copied, [], 'HTTP 400 symlink-final must never copy cached 3-line stub');
    assert.doesNotMatch(textOf(tree2), /docActions\.copied/);
    assert.match(textOf(tree2), /docActions\.copyFailed/);

    // HTTP 500 server error must also report copyFailed without copying stub
    globalThis.fetch = async () => ({ ok: false, status: 500, text: async () => '{"error":"boom"}' });
    await btns[1].props.onClick();
    await flush();
    await flush();
    const tree3 = renderFull(runtime.render(CaseDocActions, props));
    assert.deepEqual(copied, [], 'HTTP 500 must not copy cached stub');
    assert.match(textOf(tree3), /docActions\.copyFailed/);
  } finally {
    globalThis.fetch = origFetch;
    runtime.dispose();
    resetStore();
  }
});

test('BUG-570: openCockpitTab focuses existing BizSim pane before openTab across split panes and CockpitHub assigns unique ARIA ids per mount', async () => {
  const runtime = hooksRuntime();
  const regTabs = [];
  createClient(runtime.React, {
    SegmentedTabs: (p) => { regTabs.push(p); return runtime.React.createElement('div', { 'data-tabs': p.items.map((i) => i.id).join(',') }); },
  });
  const events = [];
  const sidebarRight = {
    mounted: { getSnapshot: () => 'sess-split' },
    tabsIn: () => [{ id: 'tab-bizsim-pane1', kind: 'bizsim-cockpit', contentId: 'dsh://page/bizsim-cockpit' }],
    focus: (tabId) => events.push({ op: 'focus', tabId }),
    openTab: (kind, opts) => events.push({ op: 'openTab', kind, opts }),
  };
  try {
    const tree = renderFull(runtime.render(CaseDocActions, {
      t,
      absolutePath: '/ws/runs/case-rich/deliverables/FINAL.md',
      sidebarRight,
    }));
    const btns = findAll(tree, (n) => n.type === 'button');
    btns[0].props.onClick();
    assert.equal(events[0]?.op, 'focus', 'must focus existing BizSim tab pane before openTab so split panes do not duplicate');
    assert.equal(events[0]?.tabId, 'tab-bizsim-pane1');
    assert.equal(events[1]?.op, 'openTab');

    // CockpitHub mounts assign unique tab/panel ARIA ids across dual mounts
    const { CockpitHub } = await import('../../packages/bizsim-pack/src/client/contract/cockpit-hub.tsx');
    const runtime2 = hooksRuntime();
    try {
      renderFull(runtime.render(CockpitHub, { sessionId: 's-1', t }));
      createClient(runtime2.React, {
        SegmentedTabs: (p) => { regTabs.push(p); return runtime2.React.createElement('div', { 'data-tabs': p.items.map((i) => i.id).join(',') }); },
      });
      renderFull(runtime2.render(CockpitHub, { sessionId: 's-2', t }));
    } finally {
      runtime2.dispose();
    }
    assert.equal(regTabs.length, 2);
    assert.notEqual(regTabs[0].items[0].id, regTabs[1].items[0].id, 'multiple CockpitHub instances must not share duplicate ARIA tab ids');
    assert.notEqual(regTabs[0].items[0].panelId, regTabs[1].items[0].panelId, 'multiple CockpitHub instances must not share duplicate ARIA panel ids');
  } finally {
    runtime.dispose();
  }
});

test('ExpertToolCard and helpers exercise PartialArguments value fallback, traversal guard, passive runPath, word-boundary verdict match, and slot wrapper', async () => {
  resetStore();
  const runtime = hooksRuntime();
  const prevFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (String(url).includes('bizsim/cases')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          cases: [{
            path: '/ws',
            isWorkspace: true,
            runs: [{ isRun: true, slug: 'c-passive', path: '/ws/runs/c-passive', sessionId: 's-tv', ready: 'ready' }],
          }],
        }),
      };
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({
        run: { id: 'c-passive', path: '/ws/runs/c-passive' },
        readiness: { state: 'ready' },
        brief: { call: { recommendation: 'go' } },
      }),
    };
  };
  try {
    createClient(runtime.React, null);
    // PartialArguments.value fallback + traversal rejection
    const partialValOnly = { keys: () => ['prompt'], text: () => undefined, value: (k) => (k === 'prompt' ? 'check basis/basis.json' : undefined) };
    assert.equal(parseToolCallArgs({ args: partialValOnly }).prompt, 'check basis/basis.json');
    assert.equal(extractArtifactPath('read basis/../secrets.json'), null);

    // Populate passiveBySession via /bizsim/cases so ExpertToolCard resolves cachedRunPathOf passive branch
    const { useCases } = await import('../../packages/bizsim-pack/src/client/contract/store.ts');
    const { settle } = await import('../helpers/client-hooks.mjs');
    const workspaces = { list: { getSnapshot: () => ({ items: [{ workspaceId: 'w1', path: '/ws' }] }), subscribe: () => () => {} } };
    const CasesTrigger = () => { useCases(workspaces, 1, 's-tv'); return null; };
    await settle(runtime, CasesTrigger, {});
    await new Promise((r) => setTimeout(r, 20));

    const opened = [];
    const cardTree = renderFull(runtime.render(ExpertToolCard, {
      t: (k) => k,
      toolName: 'panelist',
      sessionId: 's-tv',
      cachedVerdicts: [{ lens: 'ops', verdict: 'support', confidence: 4 }, { lens: 'cfo-lead', verdict: 'custom_unknown', confidence: 3 }],
      block: { phase: 'result', args: { description: 'Review cfo-lead position', prompt: 'Inspect basis/BASIS.md carefully' } },
      openDocument: (sid, rpath, rel) => { opened.push({ sid, rpath, rel }); return true; },
    }));
    const openBtn = findAll(cardTree, (n) => n.type === 'button')[0];
    if (openBtn) openBtn.props.onClick();

    // registerExpertToolViews slot component invocation
    const slotsReg = [];
    registerExpertToolViews({
      effect: (cb) => cb(),
      slots: { inject: (_n, cb) => cb(), register: (opts, comp) => { slotsReg.push({ opts, comp }); return () => {}; } },
    }, { ns: 'bizsim', t: (k) => k, openResource: () => {}, openDocument: () => {} });
    assert.equal(slotsReg.length, EXPERT_TOOL_NAMES.length);
    const renderedSlot = slotsReg[0].comp({ sessionId: 's-tv', block: { phase: 'result', args: { description: 'd' } } });
    assert.equal(renderedSlot.type, ExpertToolCard);
  } finally {
    globalThis.fetch = prevFetch;
    runtime.dispose();
    resetStore();
  }
});

test('UX v8 (3/3): ExpertToolCard renders commercial artifact labels in zh/en and keeps raw relative path on title', async () => {
  const { ZH } = await import('../../packages/bizsim-pack/src/client/contract/dictionaries-zh.ts');
  const { EN } = await import('../../packages/bizsim-pack/src/client/contract/dictionaries-en.ts');
  const runtime = hooksRuntime();
  createClient(runtime.React, {
    Button: (props) => runtime.React.createElement('button', { type: 'button', title: props.title, onClick: props.onClick }, props.children),
    Tag: (props) => runtime.React.createElement('span', null, props.children),
    StateDot: () => runtime.React.createElement('span', null),
    TextShimmer: (props) => runtime.React.createElement('span', null, props.children),
  });
  try {
    const opened = [];
    const zhCard = withInertHooks(() => renderFull(ExpertToolCard({
      t: (k) => ZH[k] ?? k,
      toolName: 'panelist',
      phase: 'result',
      sessionId: 'sess-art',
      runPath: '/ws/runs/case-art',
      block: {
        kind: 'tool_result',
        callId: 'c-art',
        isError: false,
        call: { name: 'panelist', argsRaw: JSON.stringify({ description: '财务视角复核', prompt: 'Write panel/verdicts/cfo.json' }) },
        content: [{ type: 'text', text: 'started subagent child-99' }],
      },
      openResource: () => {},
      openDocument: (sid, rp, rel) => { opened.push({ sid, rp, rel }); return true; },
    })));
    const btns = findAll(zhCard, (n) => n.type === 'button');
    assert.equal(btns.length, 2);
    assert.equal(sharedTextOf(btns[0], { separator: ' ', props: false }), '查看完整推理过程');
    assert.equal(sharedTextOf(btns[1], { separator: ' ', props: false }), '查阅评审意见', 'button hides raw JSON path from visible copy');
    assert.equal(btns[1].props.title, 'panel/verdicts/cfo.json', 'raw relative path stays inspectable on title tooltip');
    btns[1].props.onClick();
    assert.deepEqual(opened, [{ sid: 'sess-art', rp: '/ws/runs/case-art', rel: 'panel/verdicts/cfo.json' }]);

    const enCard = withInertHooks(() => renderFull(ExpertToolCard({
      t: (k) => EN[k] ?? k,
      toolName: 'analyst',
      phase: 'result',
      sessionId: 'sess-art',
      runPath: '/ws/runs/case-art',
      block: {
        kind: 'tool_result',
        callId: 'c-basis',
        isError: false,
        call: { name: 'analyst', argsRaw: JSON.stringify({ description: 'Check basis', prompt: 'Inspect basis/BASIS.md' }) },
        content: [],
      },
      openDocument: () => true,
    })));
    const enBtn = findAll(enCard, (n) => n.type === 'button')[0];
    assert.equal(sharedTextOf(enBtn, { separator: ' ', props: false }), 'Read basis');
    assert.equal(enBtn.props.title, 'basis/BASIS.md');

    const { artifactLabelKey } = await import('../../packages/bizsim-pack/src/client/expert/tool-views.tsx');
    assert.equal(artifactLabelKey('scenarios/SCENARIOS.md'), 'tool.artifact.scenarios');
    assert.equal(artifactLabelKey('assessment/ASSESSMENT.md'), 'tool.artifact.assessment');
    assert.equal(artifactLabelKey('panel/PANEL.md'), 'tool.artifact.panel');
    assert.equal(artifactLabelKey('deliverables/FINAL.md'), 'tool.artifact.deliverables');
    assert.equal(artifactLabelKey('candidates/C1/PLAN.md'), 'tool.artifact.candidates');
    assert.equal(artifactLabelKey('decisions/DECISIONS.md'), 'tool.artifact.decisions');
    assert.equal(artifactLabelKey('research/R1.md'), 'tool.artifact.research');
    assert.equal(artifactLabelKey('frame/GOAL.md'), 'tool.artifact.frame');
    assert.equal(artifactLabelKey('work/other.md'), 'tool.openArtifact');
    assert.equal(artifactLabelKey(''), 'tool.openArtifact');
  } finally {
    runtime.dispose();
  }
});

// BUG-626 regression
test('ExpertToolCard reactively reveals artifact open button and panelist verdict badge when projection and studio hydrate after mount', async () => {
  const { load: loadProjection } = await import('../../packages/bizsim-pack/src/client/contract/store.ts');
  const { useStudio } = await import('../../packages/bizsim-pack/src/client/contract/studio-store.ts');
  const { EN } = await import('../../packages/bizsim-pack/src/client/contract/dictionaries-en.ts');
  const { settle } = await import('../helpers/client-hooks.mjs');
  resetStore();
  const runtime = hooksRuntime();
  const origFetch = globalThis.fetch;
  createClient(runtime.React, {
    TextShimmer: (props) => runtime.React.createElement('span', null, props.children),
    Button: (props) => runtime.React.createElement('button', { type: 'button', title: props.title, onClick: props.onClick }, props.children),
    Tag: (props) => runtime.React.createElement('span', { className: 'mock-tag', 'data-tone': props.tone }, props.children),
    StateDot: (props) => runtime.React.createElement('span', null),
  });
  globalThis.fetch = async (url) => {
    const s = String(url);
    if (s.includes('detail=studio')) {
      return { ok: true, status: 200, json: async () => ({ verdicts: [{ lens: 'cfo', verdict: 'strong_support', confidence: 4 }] }) };
    }
    return { ok: true, status: 200, json: async () => ({ run: { id: 'case-late', path: '/ws/runs/case-late' }, readiness: { state: 'ready' } }) };
  };
  const openedDocs = [];
  const cardProps = {
    t: (k) => EN[k] ?? k,
    toolName: 'panelist',
    phase: 'result',
    sessionId: 'sess-hydrate',
    cwd: '/ws',
    block: {
      kind: 'tool-result',
      callId: 'c-late',
      isError: false,
      call: { name: 'panelist', argsRaw: JSON.stringify({ description: 'CFO review', prompt: 'Write panel/verdicts/cfo.json' }) },
      content: [],
    },
    openDocument: (sid, rPath, rel) => { openedDocs.push({ sid, rPath, rel }); return true; },
  };
  try {
    // 1. Before caches hydrate: no artifact button and no verdict badge.
    const initialTree = renderFull(runtime.render(ExpertToolCard, cardProps));
    runtime.clearDirty();
    assert.equal(findAll(initialTree, (n) => n.type === 'button').length, 0, 'before hydration, openDocument cannot fire without runPath');
    assert.doesNotMatch(textOf(initialTree), /Support|支持/);

    // 2. Hydrate projection and studio caches AFTER ExpertToolCard has mounted.
    await loadProjection('session:sess-hydrate');
    const studioRt = hooksRuntime();
    const StudioHydrator = () => { useStudio('session:sess-hydrate'); return null; };
    await settle(studioRt, StudioHydrator, {});
    studioRt.dispose();

    // Trigger check: ExpertToolCard must have subscribed and received update notification (dirty / re-render).
    assert.equal(runtime.dirty(), true, 'ExpertToolCard must subscribe so cache hydration schedules a re-render');
    const hydratedTree = renderFull(runtime.render(ExpertToolCard, cardProps));
    const btns = findAll(hydratedTree, (n) => n.type === 'button');
    assert.equal(btns.length, 1, 'hydrated ExpertToolCard reveals artifact open button');
    assert.match(textOf(hydratedTree), new RegExp(EN['verdict.support']), 'hydrated ExpertToolCard reveals panelist verdict badge');
    btns[0].props.onClick();
    assert.deepEqual(openedDocs, [{ sid: 'sess-hydrate', rPath: '/ws/runs/case-late', rel: 'panel/verdicts/cfo.json' }]);
  } finally {
    globalThis.fetch = origFetch;
    runtime.dispose();
    resetStore();
  }
});
