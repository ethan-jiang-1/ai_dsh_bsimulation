#!/usr/bin/env node
/**
 * Build the browser client artifact from the client modules.
 *
 * The source is a real ES module graph under `src/client/`; the browser still
 * needs one classic script that calls the DSH client loader. This build emits
 * that wrapper by concatenating the modules in a fixed order and stripping the
 * `import`/`export` syntax. The order is the old parts order (constants →
 * dictionaries → style → stores → components → surfaces → registration →
 * entry), so hoisted function declarations keep the same behaviour; the guard
 * in `tests/contracts/client-modules.spec.mjs` proves the artifact is fresh.
 *
 * A real bundler would resolve the graph itself. This repo has no registry
 * access at build time, so the order is declared and verified here; the module
 * graph is still what tests import and what `static-shapes` checks.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DIR = path.join(ROOT, 'packages/bizsim-pack/src/client');
const OUT = path.join(DIR, 'client.js');

/** The concatenation order; every module in `src/client/` must appear once. */
export const ORDER = [
  'react.mjs',
  'dsh-primitives.mjs',
  'constants.mjs',
  'dictionaries-zh.mjs',
  'dictionaries-en.mjs',
  'style.mjs',
  'async-guard.mjs',
  'store.mjs',
  'cases.mjs',
  'settings.mjs',
  'primitives.mjs',
  'shell.mjs',
  'helpers.mjs',
  'surfaces/brief.mjs',
  'surfaces/cases.mjs',
  'surfaces/actions.mjs',
  'surfaces/process.mjs',
  'surfaces/settings.mjs',
  'surfaces/cockpit-hub.mjs',
  'surfaces/ambient.mjs',
  'enhancements.mjs',
  'registration.mjs',
  'index.mjs',
];

const IMPORT_LINE = /^import\s[^\n]*;\s*$/;
const EXPORT_DECL = /^(\s*)export (function|var|const|let|class) /gm;

function moduleText(rel) {
  const file = path.join(DIR, rel);
  if (!fs.existsSync(file)) throw new Error(`client module missing: ${rel}`);
  return fs.readFileSync(file, 'utf8')
    .split('\n')
    .filter((line) => !IMPORT_LINE.test(line))
    .join('\n')
    .replace(EXPORT_DECL, '$1$2 ')
    .trimEnd();
}

/**
 * The generated artifact text. Pure: no writes, so a test can compare it with
 * the committed file.
 */
export function buildClient() {
  const body = ORDER.map(moduleText).join('\n\n');
  return [
    '// GENERATED FILE — do not edit. Source: src/client/**/*.mjs; run pnpm build:client.',
    'window.__ModuleLoader__.load({',
    "  id: 'dsh-bizsim-pack',",
    '  factory: function (require) {',
    body,
    "    var _react = require('react');",
    '    var _dshPrimitives = null;',
    "    try { _dshPrimitives = require('@deepseek-ai/dsh-client-ui-primitives'); } catch (_e) { _dshPrimitives = null; }",
    '    return createClient(_react, _dshPrimitives);',
    '  },',
    '});',
    '',
  ].join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const text = buildClient();
  fs.writeFileSync(OUT, text);
  process.stdout.write(`client: wrote ${path.relative(ROOT, OUT)} from ${ORDER.length} modules (${text.split('\n').length - 1} lines)\n`);
}
