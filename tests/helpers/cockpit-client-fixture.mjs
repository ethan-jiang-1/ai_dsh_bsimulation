import assert from 'node:assert/strict';
import fs from 'node:fs';
import { at } from './paths.mjs';
import { hookedReact, loadClientBundle } from './client-bundle.mjs';
import { childrenOf, hooksRuntime, normalizeTree, settle, withInertHooks } from './client-hooks.mjs';
import { resetStore } from '../../packages/bizsim-pack/src/client/contract/store.ts';

/** @typedef {import('./client-bundle.mjs').TestNode} TestNode */
/** @typedef {import('./client-hooks.mjs').HooksRuntime} HooksRuntime */
/**
 * @typedef {object} BootTypeDef
 * @property {string} id
 * @property {string} kind
 * @property {(locale: string) => string} title
 * @property {Array<{ title: () => string; description: () => string; icon: (props: { size: number }) => TestNode; [key: string]: unknown }>} guide
 * @property {unknown} [key: string]
 */
/**
 * @typedef {object} BootRegistration
 * @property {string} name
 * @property {string} [id]
 * @property {string} [key]
 * @property {() => string} [label]
 * @property {(props?: Record<string, unknown>) => TestNode} component
 * @property {unknown} [key: string]
 */

/**
 * Flush the promise microtasks a fetch/response chain schedules.
 * @returns {Promise<void>}
 */
export async function flushMicro() {
  for (let i = 0; i < 6; i += 1) await new Promise((resolve) => setImmediate(resolve));
}

export const PACKAGE = at('packages/bizsim-pack/package.json');
export const BUNDLE = at('packages/bizsim-pack/lib/client.js');

/**
 * Find the first matching node in a rendered element tree.
 * @param {unknown} node
 * @param {(node: TestNode) => boolean} predicate
 * @returns {TestNode | null}
 */
export function findNode(node, predicate) {
  if (node === null || node === undefined || typeof node !== 'object') return null;
  if (Array.isArray(node)) {
    for (const child of node) {
      const hit = findNode(child, predicate);
      if (hit) return hit;
    }
    return null;
  }
  if (predicate(node)) return node;
  for (const kid of childrenOf(node)) {
    const hit = findNode(kid, predicate);
    if (hit) return hit;
  }
  return null;
}

/**
 * Expand function components into the element tree they return. TSX elements
 * store children under `props.children` and hooks inside child components run
 * under inert hook slots so pure tree assertions remain synchronous.
 * @param {unknown} node
 * @returns {TestNode}
 */
export function expand(node) {
  const walk = (item) => {
    if (item === null || item === undefined || typeof item === 'boolean') return item;
    if (typeof item === 'string' || typeof item === 'number') return item;
    if (Array.isArray(item)) return item.map(walk);
    if (typeof item.type === 'function') return walk(item.type(item.props ?? {}));
    return {
      ...item,
      ...(typeof item.type === 'string' ? { tag: item.type } : {}),
      props: item.props ?? {},
      kids: childrenOf(item).map(walk),
    };
  };
  return withInertHooks(() => walk(node));
}

export const loadBundle = () => loadClientBundle({ react: hookedReact }).exported;

/**
 * Boot the real client plugin against an in-memory DSH context.
 * @param {string} [active]
 */
export function boot(active = 'zh') {
  const exported = loadBundle();
  const source = fs.readFileSync(BUNDLE, 'utf8');
  /** @type {Array<{ id: string; kind: string; title: (locale: string) => string; guide: Array<{ title: () => string; description: () => string; icon: (props: { size: number }) => TestNode; [k: string]: unknown }>; [k: string]: unknown }>} */
  const types = [];
  /** @type {Array<{ name: string; id?: string; key?: string; label?: () => string; component: (props?: Record<string, unknown>) => TestNode; [k: string]: unknown }>} */
  const registrations = [];
  /** @type {Array<{ label?: unknown; dispose?: unknown }>} */
  const effects = [];
  /** @type {string[]} */
  const cleaned = [];
  /** @type {Record<string, Record<string, string>> | null} */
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

/**
 * Concatenate text children across an element tree separated by spaces.
 * @param {unknown} node
 * @returns {string}
 */
export function flatText(node) {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(flatText).join(' ');
  return childrenOf(node).map(flatText).join(' ');
}

/**
 * Find the first matching element node in an element tree.
 * @param {unknown} node
 * @param {(node: TestNode) => boolean} predicate
 * @returns {TestNode | null}
 */
export function findElement(node, predicate) {
  if (!node || typeof node !== 'object') return null;
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findElement(child, predicate);
      if (found) return found;
    }
    return null;
  }
  if (predicate(node)) return node;
  for (const kid of childrenOf(node)) {
    const found = findElement(kid, predicate);
    if (found) return found;
  }
  return null;
}

/**
 * Boot the client harness with a stateful hooks runtime.
 * @param {{ items?: unknown[]; byId?: Record<string, unknown>; create?: ((options: unknown) => Promise<string>) | null }} [opts]
 */
export function clientHarness({ items = [], byId = {}, create = null } = {}) {
  resetStore();
  const runtime = hooksRuntime();
  const { exported } = loadClientBundle({ react: runtime.React });
  /** @type {Array<{ name: string; id?: string; key?: string; label?: () => string; component: (props?: Record<string, unknown>) => TestNode; [k: string]: unknown }>} */
  const registrations = [];
  /** @type {{ created: unknown[]; opened: string[] }} */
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

/**
 * Mount a registered tab from a client harness and settle state updates.
 * @param {{ runtime: HooksRuntime; registrations: Array<{ key?: string; component: (props?: Record<string, unknown>) => TestNode }> }} harness
 * @param {string} key
 * @param {Record<string, unknown>} [props]
 * @returns {Promise<TestNode>}
 */
export function mountTab(harness, key, props) {
  const registration = harness.registrations.find((entry) => entry.key === key);
  assert.ok(registration, `tab ${key} is not registered`);
  const element = registration.component(props);
  if (key === 'dsh-bizsim-pack') {
    const Unwrapped = function UnwrappedHubTab(p) {
      const hubTree = normalizeTree(element.type(p));
      const findEmbedded = (node) => {
        if (!node || typeof node !== 'object') return null;
        if (Array.isArray(node)) {
          for (const item of node) { const hit = findEmbedded(item); if (hit) return hit; }
          return null;
        }
        if (typeof node.type === 'function' && node.props && node.props.embedded) return node;
        return findEmbedded(childrenOf(node));
      };
      const target = findEmbedded(hubTree);
      return target ? normalizeTree(target.type(target.props ?? {})) : hubTree;
    };
    return settle(harness.runtime, Unwrapped, element.props);
  }
  return settle(harness.runtime, element.type, element.props);
}

/**
 * Collect rendered case-card nodes from a tree.
 * @param {unknown} node
 * @param {TestNode[]} [out]
 * @returns {TestNode[]}
 */
export function cardNodes(node, out = []) {
  if (!node || typeof node !== 'object') return out;
  if (Array.isArray(node)) { node.forEach((child) => cardNodes(child, out)); return out; }
  if (node.props && node.props.row && node.props.workspace) out.push(node);
  for (const kid of childrenOf(node)) cardNodes(kid, out);
  return out;
}

export const CASE_ROWS = [
  { path: '/ws/runs/case-a', isRun: true, slug: 'case-a', question: 'Q1', phase: 'reviewed', ready: 'ready', session: 'unlinked', sessionId: null, pending: null, updatedAt: '2026-11-13T00:00:00.000Z', error: null },
  { path: '/ws/runs/case-b', isRun: true, slug: 'case-b', question: 'Q2', phase: 'reviewed', ready: 'ready', session: 'linked', sessionId: 'session-x', pending: null, updatedAt: '2026-11-13T00:00:00.000Z', error: null },
];

/**
 * Fake fetch handler returning canonical `CASE_ROWS` for `bizsim/cases`.
 * @returns {(url: unknown) => Promise<{ ok: boolean; status: number; json: () => Promise<Record<string, unknown>> }>}
 */
export function casesFetch() {
  return async (url) => {
    if (String(url) === 'bizsim/cases') {
      return { ok: true, status: 200, json: async () => ({ cases: [{ path: '/ws', isWorkspace: true, runs: CASE_ROWS }] }) };
    }
    return { ok: true, status: 200, json: async () => ({}) };
  };
}

/**
 * A client context that only registers the slots the Decision view needs.
 * @param {Array<Record<string, unknown>>} registrations
 */
export function decisionContext(registrations) {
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
