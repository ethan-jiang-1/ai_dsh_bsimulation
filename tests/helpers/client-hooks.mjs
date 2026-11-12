import fs from 'node:fs';
import { at } from './paths.mjs';

export const BUNDLE = at('packages/bizsim-pack/src/client/client.js');

/**
 * A minimal function-component runtime: enough of `useState`/`useEffect`/
 * `useMemo`/`useRef` to mount a client part outside a browser and let its
 * effects run. It is deliberately small: one mounted component, initial state,
 * dependency-checked effects, and a render loop that settles promise-driven
 * state updates. It is not React and proves no rendering fidelity — only that
 * the component's data flow runs.
 */
export function hooksRuntime() {
  const slotsByComponent = new Map();
  const queue = [];
  let slots = [];
  let cursor = 0;
  let dirty = false;
  const React = {
    createElement: (type, props, ...kids) => ({ type, props: props ?? {}, kids }),
    useState(initial) {
      const index = cursor;
      cursor += 1;
      if (slots[index] === undefined) {
        slots[index] = { value: typeof initial === 'function' ? initial() : initial };
      }
      const slot = slots[index];
      const set = (next) => {
        const value = typeof next === 'function' ? next(slot.value) : next;
        if (value !== slot.value) {
          slot.value = value;
          dirty = true;
        }
      };
      return [slot.value, set];
    },
    useEffect(fn, deps) {
      const index = cursor;
      cursor += 1;
      const slot = slots[index] ?? (slots[index] = {});
      const previous = slot.deps;
      const changed = previous === undefined || deps === undefined
        || deps.some((dep, offset) => dep !== previous[offset]);
      if (changed) queue.push({ slot, fn, deps });
    },
    useMemo(fn) { return fn(); },
    useCallback(fn) { return fn; },
    useRef(value) {
      const index = cursor;
      cursor += 1;
      if (slots[index] === undefined) slots[index] = { current: value };
      return slots[index];
    },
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
      const tree = Component(props);
      runQueue();
      return tree;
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

/** Render one component with `settleAll`. */
export async function settle(runtime, Component, props, options) {
  const [tree] = await settleAll(runtime, [{ Component, props }], options);
  return tree;
}

/** Evaluate the browser loader wrapper with a supplied React and fake fetch. */
export function loadBundle(React) {
  const source = fs.readFileSync(BUNDLE, 'utf8');
  let exported = null;
  const window = { __ModuleLoader__: { load: ({ factory }) => { exported = factory(() => React); } } };
  // eslint-disable-next-line no-new-func -- the bundle is a browser loader wrapper
  new Function('window', source)(window);
  return exported;
}

/** A response stub for the bounded routes the settings store calls. */
export function stubFetch({ settings, calls = [] }) {
  return async function fetchStub(url, options = {}) {
    const method = options.method ?? 'GET';
    calls.push({ url: String(url), method, body: options.body ? JSON.parse(options.body) : null });
    const ok = (body) => ({ ok: true, status: 200, json: async () => body });
    if (method === 'GET' && String(url).startsWith('/bizsim/run-settings?workspace=')) {
      return ok({ settings });
    }
    if (method === 'POST' && String(url) === '/bizsim/run-settings') {
      const body = JSON.parse(options.body);
      return ok({ settings: body.settings });
    }
    throw new Error(`unexpected fetch: ${method} ${url}`);
  };
}
