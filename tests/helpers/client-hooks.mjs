import * as ReactModule from 'react';
import { loadClientBundle } from './client-bundle.mjs';

const React = ReactModule.default ?? ReactModule;
const ReactInternals = React.__SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED;

/** @typedef {import('./client-bundle.mjs').TestNode} TestNode */
/** @typedef {{ React: typeof React; render: <P = Record<string, unknown>>(Component: (props: P) => unknown, props?: P) => TestNode; dirty: () => boolean; clearDirty: () => void; dispose: () => void }} HooksRuntime */

/**
 * Flatten React children (arrays, booleans, null/undefined) into a linear list.
 * @param {unknown} raw
 * @returns {unknown[]}
 */
export function toChildArray(raw) {
  const out = [];
  const push = (item) => {
    if (item === null || item === undefined || typeof item === 'boolean') return;
    if (Array.isArray(item)) {
      for (const inner of item) push(inner);
    } else {
      out.push(item);
    }
  };
  push(raw);
  return out;
}

/**
 * Read element children from either `.kids` or `.props.children` without double-counting.
 * @param {unknown} node
 * @returns {unknown[]}
 */
export function childrenOf(node) {
  if (node === null || node === undefined || typeof node !== 'object') return [];
  if (Array.isArray(node)) return toChildArray(node);
  if (Array.isArray(node.kids) && node.kids.length > 0) return toChildArray(node.kids);
  return toChildArray(node.props?.children);
}

/**
 * Adapt React JSX elements `{ type, props }` so `.kids`, `.tag`, and `.props` coexist cleanly.
 * @param {unknown} node
 * @returns {TestNode}
 */
export function normalizeTree(node) {
  if (node === null || node === undefined || typeof node === 'boolean') return node;
  if (typeof node === 'string' || typeof node === 'number') return node;
  if (Array.isArray(node)) return node.map(normalizeTree);
  if (typeof node !== 'object') return node;
  const kids = childrenOf(node).map(normalizeTree);
  const props = node.props && typeof node.props === 'object' ? node.props : {};
  return {
    ...node,
    ...(typeof node.type === 'string' ? { tag: node.type } : {}),
    props,
    kids,
  };
}

function areDepsEqual(prev, next) {
  if (prev === undefined || next === undefined) return false;
  if (prev.length !== next.length) return false;
  return next.every((dep, idx) => Object.is(dep, prev[idx]));
}

const INERT_DISPATCHER = {
  readContext: (ctx) => ctx?._currentValue,
  useContext: (ctx) => ctx?._currentValue,
  useState: (initial) => [typeof initial === 'function' ? initial() : initial, () => {}],
  useReducer: (reducer, initialArg, init) => [
    typeof init === 'function' ? init(initialArg) : initialArg,
    () => {},
  ],
  useEffect: () => {},
  useLayoutEffect: () => {},
  useInsertionEffect: () => {},
  useMemo: (fn) => fn(),
  useCallback: (fn) => fn,
  useRef: (initial) => ({ current: initial }),
  useId: () => 'r-inert',
  useSyncExternalStore: (_subscribe, getSnapshot) => getSnapshot(),
  useTransition: () => [false, (cb) => cb()],
  useDeferredValue: (value) => value,
  useImperativeHandle: () => {},
  useDebugValue: () => {},
};

/**
 * Install a temporary React 18 dispatcher on ReactCurrentDispatcher around `fn`.
 * @template T
 * @param {Record<string, unknown>} dispatcher
 * @param {() => T} fn
 * @returns {T}
 */
export function withHookDispatcher(dispatcher, fn) {
  const holder = ReactInternals?.ReactCurrentDispatcher;
  if (!holder) return fn();
  const prev = holder.current;
  holder.current = dispatcher;
  try {
    return fn();
  } finally {
    holder.current = prev;
  }
}

/**
 * Run `fn` with inert React hooks unless a stateful dispatcher is already active.
 * @template T
 * @param {() => T} fn
 * @returns {T}
 */
export function withInertHooks(fn) {
  const holder = ReactInternals?.ReactCurrentDispatcher;
  if (!holder || holder.current) return fn();
  return withHookDispatcher(INERT_DISPATCHER, fn);
}

let nextHookIdSeq = 0;

/**
 * A minimal React 18 dispatcher runtime: enough of `useState`/`useReducer`/
 * `useEffect`/`useMemo`/`useRef`/`useId`/`useSyncExternalStore` to mount TSX
 * components outside a full ReactDOM root and settle promise-driven updates.
 * Real rendering fidelity lives in `dsh-whole-client*.vitest.ts` and
 * `probes/e2e/dom-replay.mjs`.
 * @param {{ onUseRef?: (index: number, ref: { current: unknown }) => void }} [opts]
 * @returns {HooksRuntime}
 */
export function hooksRuntime({ onUseRef } = {}) {
  const slotsByComponent = new Map();
  const queue = [];
  let slots = [];
  let cursor = 0;
  let refCursor = 0;
  let dirty = false;

  const scheduleEffect = (fn, deps) => {
    const index = cursor;
    cursor += 1;
    const slot = slots[index] ?? (slots[index] = {});
    if (!areDepsEqual(slot.deps, deps)) {
      queue.push({ slot, fn, deps });
    }
  };

  const dispatcher = {
    readContext: (ctx) => ctx?._currentValue,
    useContext: (ctx) => ctx?._currentValue,
    useState(initial) {
      const index = cursor;
      cursor += 1;
      if (slots[index] === undefined) {
        slots[index] = { value: typeof initial === 'function' ? initial() : initial };
      }
      const slot = slots[index];
      const set = (next) => {
        const value = typeof next === 'function' ? next(slot.value) : next;
        if (!Object.is(value, slot.value)) {
          slot.value = value;
          dirty = true;
        }
      };
      return [slot.value, set];
    },
    useReducer(reducer, initialArg, init) {
      const index = cursor;
      cursor += 1;
      if (slots[index] === undefined) {
        slots[index] = {
          value: typeof init === 'function' ? init(initialArg) : initialArg,
        };
      }
      const slot = slots[index];
      const dispatch = (action) => {
        const value = reducer(slot.value, action);
        if (!Object.is(value, slot.value)) {
          slot.value = value;
          dirty = true;
        }
      };
      return [slot.value, dispatch];
    },
    useEffect: scheduleEffect,
    useLayoutEffect: scheduleEffect,
    useInsertionEffect: scheduleEffect,
    useMemo(fn, deps) {
      const index = cursor;
      cursor += 1;
      const slot = slots[index];
      if (!slot || !areDepsEqual(slot.deps, deps)) {
        const value = fn();
        slots[index] = { value, deps };
        return value;
      }
      return slot.value;
    },
    useCallback(fn, deps) {
      return dispatcher.useMemo(() => fn, deps);
    },
    useRef(value) {
      const index = cursor;
      cursor += 1;
      const refIndex = refCursor;
      refCursor += 1;
      if (slots[index] === undefined) {
        slots[index] = { current: value };
        if (typeof onUseRef === 'function') onUseRef(refIndex, slots[index]);
      }
      return slots[index];
    },
    useId() {
      const index = cursor;
      cursor += 1;
      if (slots[index] === undefined) {
        nextHookIdSeq += 1;
        slots[index] = { id: `:r${nextHookIdSeq}:` };
      }
      return slots[index].id;
    },
    useSyncExternalStore(subscribe, getSnapshot) {
      const index = cursor;
      cursor += 1;
      const slot = slots[index] ?? (slots[index] = {});
      if (slot.subscribe !== subscribe) {
        if (typeof slot.cleanup === 'function') slot.cleanup();
        slot.subscribe = subscribe;
        const cleanup = typeof subscribe === 'function'
          ? subscribe(() => { dirty = true; })
          : undefined;
        slot.cleanup = typeof cleanup === 'function' ? cleanup : undefined;
      }
      return getSnapshot();
    },
    useTransition: () => [false, (cb) => cb()],
    useDeferredValue: (value) => value,
    useImperativeHandle: () => {},
    useDebugValue: () => {},
  };

  const runQueue = () => {
    while (queue.length > 0) {
      const { slot, fn, deps } = queue.shift();
      if (typeof slot.cleanup === 'function') slot.cleanup();
      slot.deps = deps;
      const cleanup = fn();
      slot.cleanup = typeof cleanup === 'function' ? cleanup : undefined;
    }
  };

  return {
    React,
    render(Component, props) {
      if (!slotsByComponent.has(Component)) slotsByComponent.set(Component, []);
      slots = slotsByComponent.get(Component);
      cursor = 0;
      refCursor = 0;
      const raw = withHookDispatcher(dispatcher, () => Component(props ?? {}));
      runQueue();
      return normalizeTree(raw);
    },
    dirty: () => dirty,
    clearDirty: () => { dirty = false; },
    dispose() {
      for (const list of slotsByComponent.values()) {
        for (const slot of list) {
          if (slot && typeof slot.cleanup === 'function') slot.cleanup();
        }
      }
    },
  };
}

/**
 * Render every mounted component, let promise chains resolve, and re-render the
 * whole set while any state changed. `entries` is `[{ Component, props }]`; hook
 * state is kept per component, so a page and a composer entry can share a bundle
 * (and its store) without sharing their state slots.
 * @param {HooksRuntime} runtime
 * @param {Array<{ Component: (props: Record<string, unknown>) => unknown; props?: Record<string, unknown> }>} entries
 * @param {{ steps?: number }} [opts]
 * @returns {Promise<TestNode[]>}
 */
export async function settleAll(runtime, entries, { steps = 16 } = {}) {
  let trees = entries.map(({ Component, props }) => runtime.render(Component, props));
  for (let step = 0; step < steps; step += 1) {
    await new Promise((resolve) => setImmediate(resolve));
    if (!runtime.dirty()) continue;
    runtime.clearDirty();
    trees = entries.map(({ Component, props }) => runtime.render(Component, props));
  }
  return trees;
}

/**
 * Render one component with `settleAll`.
 * @template P
 * @param {HooksRuntime} runtime
 * @param {(props: P) => unknown} Component
 * @param {P} [props]
 * @param {{ steps?: number }} [options]
 * @returns {Promise<TestNode>}
 */
export async function settle(runtime, Component, props, options) {
  const [tree] = await settleAll(runtime, [{ Component, props }], options);
  return tree;
}

/**
 * Evaluate the bundle with the shared loader and a caller-supplied React stub.
 * @param {unknown} [React]
 */
export function loadBundle(React) {
  return loadClientBundle({ react: React, assertReactId: false }).exported;
}

/**
 * A response stub for the bounded routes the settings store calls.
 * @param {{ settings: Record<string, unknown>; calls?: Array<{ url: string; method: string; body: unknown }> }} opts
 * @returns {(url: unknown, options?: { method?: string; body?: string }) => Promise<{ ok: boolean; status: number; json: () => Promise<Record<string, unknown>> }>}
 */
export function stubFetch({ settings, calls = [] }) {
  return async function fetchStub(url, options = {}) {
    const method = options.method ?? 'GET';
    calls.push({ url: String(url), method, body: options.body ? JSON.parse(options.body) : null });
    const ok = (body) => ({ ok: true, status: 200, json: async () => body });
    if (method === 'GET' && String(url).startsWith('bizsim/run-settings?workspace=')) {
      return ok({ settings });
    }
    if (method === 'POST' && String(url) === 'bizsim/run-settings') {
      const body = JSON.parse(options.body);
      return ok({ settings: body.settings });
    }
    throw new Error(`unexpected fetch: ${method} ${url}`);
  };
}

/**
 * Wrap a mock Cordis `ctx` in a strict inject Proxy matching Cordis's real
 * `without inject` guard (`vendor/dsh/vendor/cordis/src/utils.ts:180-182`):
 *
 * - Direct property reads (`ctx[name]`) and associated `remote.<subservice>`
 *   reads throw `Error: cannot get property "<name>" without inject` unless
 *   `<name>` is in the current scope's `inject` list.
 * - `ctx.get(name)` resolves registered services (including dotted sub-services
 *   like `'remote.agentPresets'`) without throwing, matching Cordis
 *   `reflect.get(name)`, while still returning traceable proxies for associated
 *   parents (`remote`).
 * - `ctx.inject(deps, fn)` invokes `fn(childScope)` only when every dependency
 *   in `deps` is provided, granting `childScope` inject permission for `deps`.
 * @param {Record<string, unknown>} baseCtx
 * @param {{ declaredInject?: string[]; services?: Record<string, unknown>; associated?: Record<string, string[]> }} [opts]
 * @returns {Record<string, unknown>}
 */
export function guardCordisCtx(baseCtx, {
  declaredInject = [],
  services = {},
  associated = { remote: ['agentPresets', 'workspaceFiles'] },
} = {}) {
  const registry = new Map(Object.entries(services));
  for (const key of Object.keys(baseCtx)) {
    if (!['effect', 'on', 'get', 'inject'].includes(key) && !registry.has(key)) {
      registry.set(key, baseCtx[key]);
    }
  }
  const associatedSetByParent = new Map(
    Object.entries(associated).map(([parent, subs]) => [parent, new Set(subs)]),
  );

  function wrapAssociated(parentName, value, allowed) {
    const subSet = associatedSetByParent.get(parentName);
    if (!subSet || !value || typeof value !== 'object') return value;
    return new Proxy(value, {
      get(target, prop, receiver) {
        if (typeof prop === 'string' && subSet.has(prop)) {
          const full = `${parentName}.${prop}`;
          if (!allowed.has(full)) {
            throw new Error(`cannot get property "${full}" without inject`);
          }
          return registry.has(full) ? registry.get(full) : Reflect.get(target, prop, receiver);
        }
        return Reflect.get(target, prop, receiver);
      },
    });
  }

  function makeScope(allowed) {
    const scopeTarget = {
      effect: baseCtx.effect,
      on: baseCtx.on,
      get(name) {
        if (!registry.has(name)) return undefined;
        return wrapAssociated(name, registry.get(name), allowed);
      },
      inject(deps, cb) {
        const list = Array.isArray(deps) ? deps : [];
        if (!list.every((dep) => registry.has(dep) && registry.get(dep) !== undefined)) {
          return () => {};
        }
        const nextAllowed = new Set([...allowed, ...list]);
        return cb(makeScope(nextAllowed));
      },
    };
    return new Proxy(scopeTarget, {
      get(target, prop, receiver) {
        if (typeof prop !== 'string' || prop in target) {
          return Reflect.get(target, prop, receiver);
        }
        if (registry.has(prop)) {
          if (!allowed.has(prop)) {
            throw new Error(`cannot get property "${prop}" without inject`);
          }
          return wrapAssociated(prop, registry.get(prop), allowed);
        }
        return undefined;
      },
    });
  }

  return makeScope(new Set(declaredInject));
}
