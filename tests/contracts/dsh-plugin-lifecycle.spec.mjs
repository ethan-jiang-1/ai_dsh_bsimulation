import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import * as cordisMod from '@deepseek-ai/cordis';
import { at } from '../helpers/paths.mjs';
import { apply as applyHost } from '../../packages/bizsim-pack/src/index.js';
import { apply as applyClient, inject as injectClient } from '../../packages/bizsim-pack/src/client/index.ts';

const { Context } = cordisMod;
const req = createRequire(at('package.json'));

function resolveReactBundle() {
  const pnpmDirs = [at('node_modules/.pnpm'), at('vendor/dsh/node_modules/.pnpm')];
  const find = (prefix) => {
    for (const dir of pnpmDirs) {
      if (!fs.existsSync(dir)) continue;
      const entry = fs.readdirSync(dir).find((name) => name.startsWith(prefix));
      if (entry) return path.join(dir, entry, 'node_modules', prefix.replace(/@.*$/, ''));
    }
    throw new Error(`package ${prefix} not found in workspace pnpm store`);
  };
  const reactDir = find('react@18.');
  const reactDomDir = find('react-dom@18.');
  return {
    react: req(reactDir),
    reactJsx: req(path.join(reactDir, 'jsx-runtime')),
    reactDom: req(reactDomDir),
    reactDomClient: req(path.join(reactDomDir, 'client')),
  };
}

/**
 * Exact upstream DSH slot kinds for every host slot BizSim registers into.
 * Real `SlotCore` rejects any kind/id/key mismatch immediately on register().
 */
const DSH_HOST_SLOTS = {
  'sidebar.brand.mark': { kind: 'single' },
  'sidebar.brand.name': { kind: 'single' },
  'conversation.hero.brand.mark': { kind: 'single' },
  'sidebar.right.pane.tab': { kind: 'keyed' },
  'sidebar.right.pane.tab.title': { kind: 'keyed' },
  'sidebar.panellist': { kind: 'list' },
  main: { kind: 'keyed' },
  'conversation.input.left': { kind: 'list' },
  'conversation.view': { kind: 'list' },
  'conversation.session.header.utilities': { kind: 'list' },
  'conversation.input.dock': { kind: 'list' },
  'tool.call.toolview': { kind: 'keyed' },
  'sidebar.right.tab.document.actions': { kind: 'list' },
  'sidebar.session.row.leading': { kind: 'list' },
  'sidebar.session.row.hover': { kind: 'list' },
  'conversation.chat.turnTail': { kind: 'list' },
};

async function createRealDshClientBench({ loadBundle = true } = {}) {
  const { JSDOM } = await import(req.resolve('jsdom', { paths: [at('.'), at('vendor/dsh')] }));
  const uiSlots = await import(at('vendor/dsh/packages/client/ui-slots/lib/index.js'));
  const rpkg = resolveReactBundle();

  const dom = new JSDOM('<!doctype html><html><head></head><body><div id="root"></div></body></html>', {
    url: 'http://127.0.0.1:3132/',
  });
  const saved = {
    window: globalThis.window,
    document: globalThis.document,
    HTMLElement: globalThis.HTMLElement,
    Node: globalThis.Node,
  };
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  globalThis.HTMLElement = dom.window.HTMLElement;
  globalThis.Node = dom.window.Node;

  const restoreGlobals = () => {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
    dom.window.close();
  };

  // Load production DSH ui-renderer bundle (`SlotRegistry`) via __ModuleLoader__.
  let uiRenderer;
  dom.window.__ModuleLoader__ = {
    load: ({ factory }) => {
      uiRenderer = factory((id) => {
        if (id === 'react') return rpkg.react;
        if (id === 'react/jsx-runtime') return rpkg.reactJsx;
        if (id === 'react-dom') return rpkg.reactDom;
        if (id === 'react-dom/client') return rpkg.reactDomClient;
        if (id === '@deepseek-ai/dsh-client-ui-slots') return uiSlots;
        if (id === '@deepseek-ai/cordis') return cordisMod;
        throw new Error(`unexpected ui-renderer require: ${id}`);
      });
    },
  };
  new Function('window', fs.readFileSync(at('vendor/dsh/packages/client/ui-renderer/lib/client.js'), 'utf8'))(dom.window);

  // Load our shipped client bundle (`packages/bizsim-pack/client/client.js`).
  let bizsimClient = null;
  if (loadBundle) {
    dom.window.__ModuleLoader__ = {
      load: ({ factory }) => {
        bizsimClient = factory((id) => {
          if (id === 'react') return rpkg.react;
          if (id === 'react/jsx-runtime') return rpkg.reactJsx;
          if (id === '@deepseek-ai/dsh-client-ui-primitives') return null;
          throw new Error(`unexpected bizsim client require: ${id}`);
        });
      },
    };
    new Function('window', fs.readFileSync(at('packages/bizsim-pack/client/client.js'), 'utf8'))(dom.window);
  }

  const ctx = new Context();
  await ctx.plugin(uiRenderer.SlotRegistry).await();
  let disposeRootSlots = ctx.slots.register({ name: 'root', children: DSH_HOST_SLOTS }, () => null);
  const collapseRootSlots = () => {
    if (disposeRootSlots) {
      disposeRootSlots();
      disposeRootSlots = null;
    }
  };
  const redeclareRootSlots = () => {
    if (!disposeRootSlots) {
      disposeRootSlots = ctx.slots.register({ name: 'root', children: DSH_HOST_SLOTS }, () => null);
    }
  };

  const tabs = new Map();
  const locales = new Map();
  const commands = new Map();
  const shortcuts = new Map();

  ctx.provide('sessions', {
    list: { getSnapshot: () => ({ byId: {}, ids: [] }), subscribe: () => () => {} },
    create: async () => 's-test',
  });
  ctx.provide('sidebarRightTabs', {
    register: (def) => {
      tabs.set(def.id, def);
      return () => { tabs.delete(def.id); };
    },
  });
  ctx.provide('sidebarRight', {
    openTab: () => {},
    openDocument: () => {},
    openResource: () => {},
    mounted: { getSnapshot: () => true },
  });
  ctx.provide('locale', {
    register: (ns, dicts) => {
      locales.set(ns, dicts);
      return () => { locales.delete(ns); };
    },
    bind: (ns) => (key, fallback) => {
      const dict = locales.get(ns)?.zh;
      if (dict && key in dict) return dict[key];
      return fallback ?? key;
    },
    getLocale: () => ({ active: 'zh', locales: ['zh', 'en'], revision: 1 }),
    subscribe: () => () => {},
  });
  ctx.provide('workspaces', {
    list: { getSnapshot: () => ({ items: [] }), subscribe: () => () => {} },
  });
  ctx.provide('commandUi', {
    register: (cmd) => {
      commands.set(cmd.name, cmd);
      return () => { commands.delete(cmd.name); };
    },
  });
  ctx.provide('shortcuts', {
    register: (sc) => {
      shortcuts.set(sc.id, sc);
      return () => { shortcuts.delete(sc.id); };
    },
  });

  return { ctx, dom, rpkg, bizsimClient, tabs, locales, commands, shortcuts, collapseRootSlots, redeclareRootSlots, restoreGlobals };
}

test('client slot contributions withdraw cleanly on host slot collapse and re-register on redeclaration', async () => {
  const bench = await createRealDshClientBench();
  try {
    const fiber = bench.ctx.plugin(bench.bizsimClient);
    await fiber.await();
    const countAll = () => Object.keys(DSH_HOST_SLOTS).reduce((acc, s) => acc + bench.ctx.slots.entries(s).length, 0);
    assert.equal(countAll(), 21);

    // Host slot tree collapses (e.g. DSH layout/sidebar HMR reload): every BizSim slot must withdraw cleanly.
    bench.collapseRootSlots();
    assert.equal(countAll(), 0, 'all 21 slot entries must collapse when host slot declarations withdraw');

    // Host slot tree redeclares: every ctx.slots.inject(...) contribution must automatically re-mount.
    bench.redeclareRootSlots();
    assert.equal(countAll(), 21, 'all 21 slot entries must re-register after host slot redeclaration');

    await fiber.dispose();
    assert.equal(countAll(), 0);
  } finally {
    bench.restoreGlobals();
  }
});

test('source client module mounts cleanly into real DSH SlotRegistry and removes surface styles on HMR dispose', async () => {
  const bench = await createRealDshClientBench({ loadBundle: false });
  try {
    const sourceClient = { apply: applyClient, inject: injectClient };
    const fiber = bench.ctx.plugin(sourceClient);
    await fiber.await();
    assert.equal(bench.dom.window.document.head.querySelectorAll('#bizsim-surface').length, 1);
    assert.equal(bench.ctx.slots.entries('tool.call.toolview').length, 4);
    await fiber.dispose();
    assert.equal(bench.dom.window.document.head.querySelectorAll('style[data-plugin="dsh-bizsim-pack"], #bizsim-surface').length, 0, 'dispose must remove injected surface <style>');
    assert.equal(bench.ctx.slots.entries('tool.call.toolview').length, 0, 'dispose must clear toolview slots');
  } finally {
    bench.restoreGlobals();
  }
});

test('shipped client bundle mounts all 21 entries into real DSH SlotRegistry and cleans up completely on HMR dispose + remount', async () => {
  const bench = await createRealDshClientBench();
  try {
    const fiber1 = bench.ctx.plugin(bench.bizsimClient);
    await fiber1.await();

    // Every declared DSH host slot must receive its expected BizSim contribution(s).
    for (const slotName of Object.keys(DSH_HOST_SLOTS)) {
      const count = bench.ctx.slots.entries(slotName).length;
      const expected = slotName === 'tool.call.toolview' ? 4 : ((slotName === 'conversation.input.dock' || slotName === 'conversation.input.left') ? 2 : 1);
      assert.equal(count, expected, `slot "${slotName}" expected ${expected} entry(ies), got ${count}`);
    }
    assert.deepEqual([...bench.tabs.keys()], ['dsh-bizsim-pack']);
    assert.deepEqual([...bench.locales.keys()], ['bizsim']);
    assert.deepEqual([...bench.commands.keys()].sort(), ['bizsim', 'pace']);
    assert.deepEqual([...bench.shortcuts.keys()], ['bizsim.cockpit.open']);
    assert.equal(bench.dom.window.document.head.querySelectorAll('#bizsim-surface').length, 1);
    assert.equal(bench.dom.window.document.head.querySelectorAll('style[data-plugin="dsh-bizsim-pack"]').length, 2);

    // DSH HMR safety rule: disposing the plugin fiber must leave zero dangling registrations or styles.
    await fiber1.dispose();
    for (const slotName of Object.keys(DSH_HOST_SLOTS)) {
      assert.equal(bench.ctx.slots.entries(slotName).length, 0, `HMR leak: slot "${slotName}" retained entry after dispose`);
    }
    assert.equal(bench.tabs.size, 0, 'HMR leak: sidebarRightTabs retained entry after dispose');
    assert.equal(bench.locales.size, 0, 'HMR leak: locale dictionary retained after dispose');
    assert.equal(bench.commands.size, 0, 'HMR leak: commandUi retained command after dispose');
    assert.equal(bench.shortcuts.size, 0, 'HMR leak: shortcuts retained binding after dispose');
    assert.equal(bench.dom.window.document.head.querySelectorAll('style[data-plugin="dsh-bizsim-pack"], #bizsim-surface').length, 0, 'HMR leak: <style> node retained after dispose');

    // Second HMR cycle: remounting after dispose must cleanly restore every contribution and both style tags without duplicates.
    const fiber2 = bench.ctx.plugin(bench.bizsimClient);
    await fiber2.await();
    const totalAfterRemount = Object.keys(DSH_HOST_SLOTS).reduce((acc, s) => acc + bench.ctx.slots.entries(s).length, 0);
    assert.equal(totalAfterRemount, 21, 'remount must restore exact 21 slot entries');
    assert.equal(bench.dom.window.document.head.querySelectorAll('#bizsim-surface').length, 1);
    assert.equal(bench.dom.window.document.head.querySelectorAll('style[data-plugin="dsh-bizsim-pack"]').length, 2);
    assert.deepEqual([...bench.tabs.keys()], ['dsh-bizsim-pack']);
    await fiber2.dispose();
  } finally {
    bench.restoreGlobals();
  }
});

test('host plugin mounts all 9 /bizsim/* routes on a real Cordis Context and unregisters all routes and hooks on dispose', async () => {
  const ctx = new Context();
  const routes = new Map();
  ctx.provide('webServer', {
    register: (def) => {
      routes.set(def.path, def);
      return () => { routes.delete(def.path); };
    },
  });

  const fiber = ctx.plugin({ apply: applyHost });
  await fiber.await();

  const expectedRoutes = [
    '/bizsim/projection',
    '/bizsim/final',
    '/bizsim/cases',
    '/bizsim/cases/new',
    '/bizsim/run-settings',
    '/bizsim/workspace',
    '/bizsim/workspace/default',
    '/bizsim/session/enter',
    '/bizsim/intake/import',
  ];
  assert.deepEqual([...routes.keys()].sort(), expectedRoutes.slice().sort());

  // Disposing the host fiber must cleanly remove all 9 HTTP routes (HMR/reload safety).
  await fiber.dispose();
  assert.equal(routes.size, 0, `HMR leak: host routes retained after dispose: ${[...routes.keys()].join(', ')}`);

  // Remount cycle must cleanly re-register all 9 routes.
  const fiber2 = ctx.plugin({ apply: applyHost });
  await fiber2.await();
  assert.equal(routes.size, expectedRoutes.length);
  await fiber2.dispose();
  assert.equal(routes.size, 0);
});
