import fs from 'node:fs';
import * as ReactModule from 'react';

import { at } from './paths.mjs';
import { apply, inject } from '../../packages/bizsim-pack/src/client/index.ts';
import { hasDshPrimitives, sessionFileAddress, setDshPrimitives } from '../../packages/bizsim-pack/src/client/contract/dsh-primitives.tsx';
import { openCase } from '../../packages/bizsim-pack/src/client/contract/actions.ts';
import { CockpitShell, SHELL, SURFACE_CSS } from '../../packages/bizsim-pack/src/client/contract/shell.tsx';
import { askOptions, projectionState, relativeTime } from '../../packages/bizsim-pack/src/client/contract/format.ts';
import { groupCases } from '../../packages/bizsim-pack/src/client/contract/cases.ts';
import { settingsForSave, settingsLocalePatch } from '../../packages/bizsim-pack/src/client/contract/settings-sync.ts';
import { settingsEntryLabel } from '../../packages/bizsim-pack/src/client/contract/settings-labels.ts';
import { resetSettings } from '../../packages/bizsim-pack/src/client/contract/settings.ts';
import { resetStore } from '../../packages/bizsim-pack/src/client/contract/store.ts';
import { resetDecisionViews, setTabActiveViewer } from '../../packages/bizsim-pack/src/client/contract/viewer-tabs.ts';
import { resetIntakeState } from '../../packages/bizsim-pack/src/client/contract/intake-actions.tsx';
import { resetQuickstartState } from '../../packages/bizsim-pack/src/client/intake/quickstart.tsx';
import { resetAmbientState } from '../../packages/bizsim-pack/src/client/ambient/ambient.tsx';
import { briefDocument } from '../../packages/bizsim-pack/src/client/decision/brief.tsx';
import { briefNotReady } from '../../packages/bizsim-pack/src/client/decision/brief-not-ready.tsx';
import { decisionDocument } from '../../packages/bizsim-pack/src/client/decision/decision-studio.tsx';
import { processDocument } from '../../packages/bizsim-pack/src/client/process/process.tsx';

/**
 * @typedef {Record<string, unknown> & {
 *   onClick?: (...args: unknown[]) => unknown;
 *   onChange?: (...args: unknown[]) => unknown;
 *   onSubmit?: (...args: unknown[]) => unknown;
 *   onOpen?: (...args: unknown[]) => unknown;
 *   disabled?: boolean;
 *   className?: string;
 *   children?: unknown;
 *   style?: Record<string, string | number>;
 *   title?: string;
 *   label?: string;
 *   value?: string | number;
 *   defaultValue?: string | number;
 *   role?: string;
 *   id?: string;
 *   href?: string;
 *   type?: string;
 *   placeholder?: string;
 *   width?: number | string;
 *   height?: number | string;
 *   embedded?: boolean;
 *   readOnly?: boolean;
 *   open?: boolean;
 *   name?: string;
 *   tabIndex?: number;
 *   'aria-checked'?: boolean | string;
 *   'aria-selected'?: boolean | string;
 *   'aria-expanded'?: boolean | string;
 *   'aria-label'?: string;
 *   'aria-disabled'?: boolean | string;
 *   'data-field'?: string;
 *   'data-value'?: string;
 *   'data-testid'?: string;
 *   row?: Record<string, unknown>;
 *   workspace?: Record<string, unknown>;
 * }} TestProps
 */
/** @typedef {{ type?: string | ((props?: Record<string, unknown>) => unknown); tag?: string; props: TestProps; kids: TestNode[]; [k: string]: unknown }} TestNode */

const React = ReactModule.default ?? ReactModule;

/**
 * The generated browser bundle every client contract suite reads as text.
 * @type {string}
 */
export const BUNDLE = at('packages/bizsim-pack/lib/client.js');

/** Real React reference (kept for bundle IIFE callers that pass `{ react }` stubs). */
export const elementReact = React;

/** Real React reference (kept for callers transitioning off fake hookedReact stubs). */
export const hookedReact = React;

/**
 * Build a `react/jsx-runtime` shim backed by the supplied `react` object (for bundle IIFE evaluation).
 * @param {{ createElement?: typeof React.createElement; Fragment?: typeof React.Fragment }} [react]
 * @returns {{ Fragment: typeof React.Fragment; jsx: (type: unknown, props?: Record<string, unknown>, key?: string | number) => unknown; jsxs: (type: unknown, props?: Record<string, unknown>, key?: string | number) => unknown }}
 */
export function jsxRuntimeFor(react = React) {
  const createEl = typeof react?.createElement === 'function' ? react.createElement : React.createElement;
  const Fragment = react?.Fragment ?? React.Fragment;
  const jsx = (type, props, key) => {
    const nextProps = key === undefined ? (props ?? {}) : { ...(props ?? {}), key };
    return createEl(type, nextProps);
  };
  return Object.freeze({ Fragment, jsx, jsxs: jsx });
}

/**
 * @param {unknown} node
 * @returns {unknown[]}
 */
function rawChildren(node) {
  if (node === null || node === undefined || typeof node !== 'object') return [];
  if (Array.isArray(node.kids) && node.kids.length > 0) return node.kids;
  const children = node.props?.children;
  if (children === null || children === undefined || typeof children === 'boolean') return [];
  return Array.isArray(children) ? children : [children];
}

/**
 * Configure host primitive bindings in the client module and return `{ apply, inject }`
 * alongside the refactored client modules that keyless contract suites exercise,
 * plus the generated bundle text for suites that assert on the shipped source.
 * @param {{ primitives?: Record<string, unknown> | null; reset?: boolean; react?: unknown; assertReactId?: boolean }} [opts]
 */
export function loadClientBundle({ primitives = null, reset = true } = {}) {
  const source = fs.readFileSync(BUNDLE, 'utf8');
  if (reset !== false) {
    resetStore();
    resetSettings();
    resetDecisionViews();
    setTabActiveViewer('');
    resetIntakeState();
    resetQuickstartState();
    resetAmbientState();
  }
  setDshPrimitives(primitives);
  const exported = {
    apply,
    inject,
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
 * @param {unknown} node
 * @param {{ separator?: string; props?: boolean }} [opts]
 * @returns {string}
 */
export function textOf(node, { separator = '', props = false } = {}) {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) {
    return node.map((child) => textOf(child, { separator, props })).join(separator);
  }
  const extra = props
    ? [node.props?.label, node.props?.value, node.props?.title]
      .filter((child) => typeof child === 'string' || typeof child === 'number')
    : [];
  return [...rawChildren(node), ...extra]
    .map((child) => textOf(child, { separator, props }))
    .join(separator);
}
