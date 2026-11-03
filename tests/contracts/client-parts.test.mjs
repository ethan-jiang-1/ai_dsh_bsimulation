import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { at } from '../helpers/paths.mjs';

const DIR = at('packages/bizsim-pack/src/client/parts');
const GENERATED = at('packages/bizsim-pack/src/client/client.js');

test('client.js is the concatenation of the parts, in order', () => {
  const parts = fs.readdirSync(DIR).filter((name) => name.endsWith('.js')).sort();
  assert.ok(parts.length >= 10, 'the client source must stay split');
  const text = parts.map((name) => fs.readFileSync(path.join(DIR, name), 'utf8')).join('');
  assert.equal(fs.readFileSync(GENERATED, 'utf8'), text, 'client.js is stale; run pnpm build:client');
  assert.match(text, /^\/\/ GENERATED FILE/);
});

test('each client part stays under the reading budget and is named in the map', () => {
  const parts = fs.readdirSync(DIR).filter((name) => name.endsWith('.js')).sort();
  const map = fs.readFileSync(path.join(DIR, 'README.md'), 'utf8');
  for (const name of parts) {
    const lines = fs.readFileSync(path.join(DIR, name), 'utf8').split('\n').length;
    assert.ok(lines <= 400, `${name} is ${lines} lines (budget 400)`);
    assert.ok(map.includes(`\`${name}\``), `${name} is not in parts/README.md`);
  }
});

test('every part is syntactically self-contained except the factory wrapper', () => {
  // The 400-line budget above rewards splitting by line count, which is how
  // `Cases()` came to open in 51 and close on line 1 of 52: an agent editing that
  // function had to open a second file, and "Read one part" stopped being true.
  // The seam rule is brace balance. Only the two files that wrap the bundle's
  // single factory closure may be unbalanced: 00-head opens it, 60-registration
  // closes it.
  const parts = fs.readdirSync(DIR).filter((name) => name.endsWith('.js')).sort();
  const balance = (name) => {
    // Strip comments and string literals first: this bundle carries CSS inside
    // template strings, and a brace in copy must not be read as code.
    const text = fs.readFileSync(path.join(DIR, name), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/[^\n]*/g, '')
      .replace(/'(?:[^'\\\n]|\\.)*'/g, "''")
      .replace(/"(?:[^"\\\n]|\\.)*"/g, '""')
      .replace(/`(?:[^`\\]|\\.)*`/g, '``');
    const opens = (text.match(/\{/g) ?? []).length;
    const closes = (text.match(/\}/g) ?? []).length;
    return opens - closes;
  };
  const problems = [];
  for (const name of parts) {
    const delta = balance(name);
    if (name === '00-head.js') {
      if (delta !== 2) problems.push(`${name} must open the factory wrapper (+2), got ${delta}`);
    } else if (name === '60-registration.js') {
      if (delta !== -2) problems.push(`${name} must close the factory wrapper (-2), got ${delta}`);
    } else if (delta !== 0) {
      problems.push(`${name} is unbalanced (${delta > 0 ? '+' : ''}${delta}): a function body is split across files`);
    }
  }
  assert.deepEqual(problems, [], problems.join('\n'));
});
