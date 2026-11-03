#!/usr/bin/env node
/**
 * Build the DSH client bundle from `src/client/parts/*.js`.
 *
 * The runtime artifact stays one `client.js` (the loader contract), but the
 * source is split into readable parts. The freshness test compares the parts
 * with the generated file; edit a part, then run `pnpm build:client`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const dir = path.join(root, 'packages/bizsim-pack/src/client/parts');
const out = path.join(root, 'packages/bizsim-pack/src/client/client.js');
const parts = fs.readdirSync(dir).filter((name) => name.endsWith('.js')).sort();
const text = parts.map((name) => fs.readFileSync(path.join(dir, name), 'utf8')).join('');
fs.writeFileSync(out, text);
process.stdout.write(`client: wrote ${path.relative(root, out)} from ${parts.length} parts (${text.split('\n').length - 1} lines)\n`);
