import fs from 'node:fs';

import { at } from './paths.mjs';
import { createClient } from '../../packages/bizsim-pack/src/client/index.mjs';

/** The generated browser bundle every client contract suite reads as text. */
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
 * Install a React stub in the real client module and return its exports, plus
 * the generated bundle text for the suites that assert on the shipped source.
 *
 * The module is imported, not evaluated: `new Function` over the bundle is what
 * let 13 effect/lifecycle bugs pass the contract suites (2026-11-12 wave).
 * `assertReactId` is kept for the documents suite's old signature and is unused:
 * the module receives the stub directly instead of a `require('react')` call.
 */
export function loadClientBundle({ react = elementReact } = {}) {
  const source = fs.readFileSync(BUNDLE, 'utf8');
  const exported = createClient(react);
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
