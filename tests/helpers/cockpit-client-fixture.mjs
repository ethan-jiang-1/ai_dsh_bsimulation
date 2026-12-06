import assert from 'node:assert/strict';
import fs from 'node:fs';
import { at } from './paths.mjs';
import { hookedReact, loadClientBundle } from './client-bundle.mjs';
import { hooksRuntime, settle } from './client-hooks.mjs';
import { resetStore } from '../../packages/bizsim-pack/src/client/store.mjs';

/** Flush the promise microtasks a fetch/response chain schedules. */
export async function flushMicro() {
  for (let i = 0; i < 6; i += 1) await new Promise((resolve) => setImmediate(resolve));
}

export const PACKAGE = at('packages/bizsim-pack/package.json');
export const BUNDLE = at('packages/bizsim-pack/client/client.js');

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
export function expand(node) {
  if (node === null || node === undefined) return node;
  if (typeof node === 'string' || typeof node === 'number') return node;
  if (Array.isArray(node)) return node.map(expand);
  if (typeof node.type === 'function') return expand(node.type(node.props));
  return { ...node, kids: (node.kids ?? []).map(expand) };
}

export const loadBundle = () => loadClientBundle({ react: hookedReact }).exported;

export function boot(active = 'zh') {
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

export function flatText(node) {
  if (node === null || node === undefined) return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(flatText).join(' ');
  const children = node.props && node.props.children;
  const kids = [...(node.kids ?? []), ...(Array.isArray(children) ? children : children ? [children] : [])];
  return kids.map(flatText).join(' ');
}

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
  const children = node.props && node.props.children;
  const kids = [...(node.kids ?? []), ...(Array.isArray(children) ? children : children ? [children] : [])];
  for (const kid of kids) {
    const found = findElement(kid, predicate);
    if (found) return found;
  }
  return null;
}

export function clientHarness({ items = [], byId = {}, create = null } = {}) {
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

export function mountTab(harness, key, props) {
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

export function cardNodes(node, out = []) {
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

export const CASE_ROWS = [
  { path: '/ws/runs/case-a', isRun: true, slug: 'case-a', question: 'Q1', phase: 'reviewed', ready: 'ready', session: 'unlinked', sessionId: null, pending: null, updatedAt: '2026-11-13T00:00:00.000Z', error: null },
  { path: '/ws/runs/case-b', isRun: true, slug: 'case-b', question: 'Q2', phase: 'reviewed', ready: 'ready', session: 'linked', sessionId: 'session-x', pending: null, updatedAt: '2026-11-13T00:00:00.000Z', error: null },
];

export function casesFetch() {
  return async (url) => {
    if (String(url) === '/bizsim/cases') {
      return { ok: true, status: 200, json: async () => ({ cases: [{ path: '/ws', isWorkspace: true, runs: CASE_ROWS }] }) };
    }
    return { ok: true, status: 200, json: async () => ({}) };
  };
}

/** A client context that only registers the slots the Decision view needs. */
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
