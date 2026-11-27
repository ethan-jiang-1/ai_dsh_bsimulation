import fs from 'node:fs';

import { at } from './paths.mjs';
import { createClient } from '../../packages/bizsim-pack/src/client/index.mjs';
import { hasDshPrimitives, sessionFileAddress } from '../../packages/bizsim-pack/src/client/dsh-primitives.mjs';
import { openCase } from '../../packages/bizsim-pack/src/client/surfaces/actions.mjs';
import { CockpitShell, SHELL, SURFACE_CSS } from '../../packages/bizsim-pack/src/client/shell.mjs';
import { askOptions, projectionState, relativeTime } from '../../packages/bizsim-pack/src/client/helpers.mjs';
import { groupCases } from '../../packages/bizsim-pack/src/client/cases.mjs';
import { settingsForSave, settingsLocalePatch } from '../../packages/bizsim-pack/src/client/settings.mjs';
import { settingsEntryLabel } from '../../packages/bizsim-pack/src/client/surfaces/settings.mjs';
import { briefDocument, briefNotReady, decisionDocument } from '../../packages/bizsim-pack/src/client/surfaces/brief.mjs';
import { processDocument } from '../../packages/bizsim-pack/src/client/surfaces/process.mjs';

/** The generated browser bundle every client contract suite reads as text. */
export const BUNDLE = at('packages/bizsim-pack/client/client.js');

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
 * Install a React stub in the real client module and return `{ apply, inject }`
 * alongside the internal client modules that keyless contract suites exercise,
 * plus the generated bundle text for suites that assert on the shipped source.
 */
export function loadClientBundle({ react = elementReact, primitives = null } = {}) {
  const source = fs.readFileSync(BUNDLE, 'utf8');
  const plugin = createClient(react, primitives);
  const exported = {
    ...plugin,
    openCase,
    CockpitShell,
    SHELL,
    SURFACE_CSS,
    askOptions,
    projectionState,
    settingsLocalePatch,
    settingsForSave,
    settingsEntryLabel,
    relativeTime,
    groupCases,
    briefDocument,
    briefNotReady,
    decisionDocument,
    processDocument,
    hasDshPrimitives,
    sessionFileAddress,
  };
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
