import assert from 'node:assert/strict';
import fs from 'node:fs';

import { at } from './paths.mjs';

/** The generated browser bundle every client contract suite evaluates. */
export const BUNDLE = at('packages/bizsim-pack/src/client/client.js');

/** Element-only React stub: enough to build a tree, no state or effects. */
export const elementReact = Object.freeze({
  createElement: (type, props, ...kids) => ({ type, props: props ?? {}, kids }),
});

/**
 * The inert hook surface `cockpit-client` needs to render a form once: state
 * keeps its initial value, effects never run, and memo just evaluates. This is
 * not a renderer; it exists so a pure component's returned tree can be asserted.
 */
export const hookedReact = Object.freeze({
  ...elementReact,
  useState: (initial) => [typeof initial === 'function' ? initial() : initial, () => {}],
  useEffect: () => {},
  useMemo: (fn) => fn(),
  useCallback: (fn) => fn,
  useRef: () => ({ current: null }),
});

/**
 * Evaluate the browser loader wrapper with a supplied React stub. Returns the
 * factory's export plus the source, so a suite can both render and regex the
 * bundle without reading the file twice.
 *
 * `assertReactId` is on by default; the documents suite's stub never asserted
 * the id, so it passes `false` to keep its old behavior.
 */
export function loadClientBundle({ react = elementReact, assertReactId = true } = {}) {
  const source = fs.readFileSync(BUNDLE, 'utf8');
  let exported;
  const fakeWindow = {
    __ModuleLoader__: {
      load: ({ factory }) => {
        exported = factory((id) => {
          if (assertReactId) assert.equal(id, 'react');
          return react;
        });
      },
    },
  };
  // eslint-disable-next-line no-new-func -- the bundle is a browser loader wrapper
  new Function('window', source)(fakeWindow);
  return { exported, source };
}

/**
 * Text of an element tree. The default matches the surface/client/settings
 * extractor (children only, no separator); the documents suite passes
 * `{ separator: ' ', props: true }` for its label/value/title shape.
 */
export function textOf(node, { separator = '', props = false } = {}) {
  if (node === null || node === undefined) return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) {
    return node.map((child) => textOf(child, { separator, props })).join(separator);
  }
  const extra = props
    ? [node.props?.children, node.props?.label, node.props?.value, node.props?.title]
      .filter((child) => typeof child === 'string' || typeof child === 'number')
    : [];
  return [...(node.kids ?? []), ...extra]
    .map((child) => textOf(child, { separator, props }))
    .join(separator);
}
