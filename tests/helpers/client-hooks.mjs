import { loadClientBundle } from './client-bundle.mjs';

/**
 * A minimal function-component runtime: enough of `useState`/`useEffect`/
 * `useMemo`/`useRef` to mount a client part outside a browser and let its
 * effects run. It is deliberately small: one mounted component, initial state,
 * dependency-checked effects, and a render loop that settles promise-driven
 * state updates. It is not React and proves no rendering fidelity — only that
 * the component's data flow runs. Its tests are `accepted-contract consistency`,
 * not the `ui` seam's deterministic proof; that proof is
 * `probes/e2e/dom-replay.mjs`.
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

/** Evaluate the bundle with the shared loader and a caller-supplied React stub. */
export function loadBundle(React) {
  return loadClientBundle({ react: React, assertReactId: false }).exported;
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
