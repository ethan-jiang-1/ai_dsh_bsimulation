#!/usr/bin/env node
/**
 * Build the browser client artifact from the ES module graph using rolldown.
 *
 * `packages/bizsim-pack/src/client/` is a standard ES module graph; DSH's Web
 * client loader expects one classic script at `packages/bizsim-pack/client/client.js`
 * calling `window.__ModuleLoader__.load({ id, factory })`. We compile the graph
 * with the pinned workspace `rolldown` AST bundler (no regex stripping, no
 * manual file ordering, full multiline import/export & scope-collision safety).
 */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const ENTRY = path.join(ROOT, 'packages/bizsim-pack/src/client/index.mjs');
const OUT = path.join(ROOT, 'packages/bizsim-pack/client/client.js');

function loadRolldown() {
  const rootRequire = createRequire(path.join(ROOT, 'package.json'));
  try {
    return rootRequire('rolldown');
  } catch {
    const vendorRequire = createRequire(path.join(ROOT, 'vendor/dsh/package.json'));
    const tsdownRequire = createRequire(vendorRequire.resolve('tsdown/package.json'));
    return tsdownRequire('rolldown');
  }
}

/**
 * Compile the client ES module graph into the `window.__ModuleLoader__.load`
 * wrapper string. Pure: does not write to disk.
 *
 * @param {{ entryFile?: string }} [options]
 * @returns {Promise<string>}
 */
export async function buildClient({ entryFile = ENTRY } = {}) {
  if (!fs.existsSync(entryFile)) {
    throw new Error(`client entry module missing: ${entryFile}`);
  }
  const { rolldown } = loadRolldown();
  const bundle = await rolldown({
    input: entryFile,
    tsconfig: false,
    treeshake: true,
  });
  let body;
  try {
    const { output } = await bundle.generate({
      format: 'cjs',
      minify: false,
    });
    body = output[0].code.trimEnd();
  } finally {
    await bundle.close();
  }
  return [
    '// GENERATED FILE — do not edit. Source: src/client/**/*.mjs; run pnpm build:client.',
    'window.__ModuleLoader__.load({',
    "  id: 'dsh-bizsim-pack',",
    '  factory: function (require) {',
    '    var exports = {};',
    body,
    "    var _react = require('react');",
    '    var _dshPrimitives = null;',
    "    try { _dshPrimitives = require('@deepseek-ai/dsh-client-ui-primitives'); } catch (_e) { _dshPrimitives = null; }",
    '    return exports.createClient(_react, _dshPrimitives);',
    '  },',
    '});',
    '',
  ].join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const argv = process.argv.slice(2);
  const checkOnly = argv.includes('--check');
  const rootFlagIndex = argv.indexOf('--root');
  let targetRoot = ROOT;
  if (rootFlagIndex >= 0) {
    const rawRoot = argv[rootFlagIndex + 1];
    if (!rawRoot || rawRoot.startsWith('--')) {
      process.stderr.write('client: --root requires a directory path\n');
      process.exit(1);
    }
    targetRoot = path.resolve(rawRoot);
  }
  const targetEntry = path.join(targetRoot, 'packages/bizsim-pack/src/client/index.mjs');
  const targetOut = path.join(targetRoot, 'packages/bizsim-pack/client/client.js');
  const text = await buildClient({ entryFile: targetEntry });
  if (checkOnly) {
    let isFile = false;
    try {
      isFile = fs.statSync(targetOut).isFile();
    } catch {
      isFile = false;
    }
    if (!isFile) {
      process.stderr.write(`client: missing regular file ${path.relative(targetRoot, targetOut)}; run pnpm build:client\n`);
      process.exit(1);
    }
    const disk = fs.readFileSync(targetOut, 'utf8');
    if (disk !== text) {
      process.stderr.write(`client: ${path.relative(targetRoot, targetOut)} is stale against src/client/**; run pnpm build:client\n`);
      process.exit(1);
    }
    process.stdout.write(`client: fresh (${path.relative(targetRoot, targetOut)})\n`);
    process.exit(0);
  }
  fs.mkdirSync(path.dirname(targetOut), { recursive: true });
  fs.writeFileSync(targetOut, text);
  process.stdout.write(`client: wrote ${path.relative(targetRoot, targetOut)} via rolldown (${text.split('\n').length - 1} lines)\n`);
}
