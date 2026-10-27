import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));

function read(rel) {
  return fs.readFileSync(path.join(root, rel), 'utf8');
}

function docsPages() {
  const pages = [];
  const walk = (rel) => {
    for (const entry of fs.readdirSync(path.join(root, rel), { withFileTypes: true })) {
      const child = path.join(rel, entry.name);
      if (entry.isDirectory()) walk(child);
      else if (entry.name.endsWith('.md')) pages.push(child);
    }
  };
  walk('docs');
  return pages;
}

/** A table row is any line whose first non-space character is `|`. */
const isRow = (line) => line.trim().startsWith('|');
const isHeading = (line) => /^##\s+/.test(line);

/**
 * The footer is a structural promise in docs/00-index: every docs page links
 * its neighbours in a final `## See also` block. A section appended below it
 * renders as a second ending and hides the new content from a reader who stops
 * at the footer; this test makes the promise executable.
 */
test('every docs page ends with one See also block', () => {
  const failures = [];
  for (const rel of docsPages()) {
    const lines = read(rel).split('\n');
    const headings = lines.map((line, index) => ({ line, index })).filter(({ line }) => isHeading(line));
    const seeAlso = headings.filter(({ line }) => /^##\s+See also\s*$/i.test(line));
    if (seeAlso.length !== 1) {
      failures.push(`${rel}: expected exactly one '## See also', found ${seeAlso.length}`);
      continue;
    }
    const { index } = seeAlso[0];
    const later = headings.filter((heading) => heading.index > index);
    if (later.length > 0) failures.push(`${rel}: '## See also' is followed by ${later.map((h) => h.line).join(', ')}`);
    const links = lines.slice(index + 1).filter((line) => /\]\([^)]+\)/.test(line));
    if (links.length === 0) failures.push(`${rel}: '## See also' has no link`);
  }
  assert.deepEqual(failures, [], failures.join('\n'));
});

/**
 * One table, no blank/prose lines inside. A row appended after a footer (or
 * after a paragraph) still parses as cells but renders outside the table, so
 * the requirement→proof map loses its shape without any test noticing.
 */
function tableInterruptions(lines) {
  const first = lines.findIndex(isRow);
  const last = lines.length - 1 - [...lines].reverse().findIndex(isRow);
  if (first < 0) return { first, last, interruptions: [] };
  const interruptions = [];
  for (let index = first; index <= last; index += 1) {
    if (!isRow(lines[index])) interruptions.push({ line: index + 1, text: lines[index].trim() });
  }
  return { first, last, interruptions };
}

test('governance tables stay contiguous', () => {
  const failures = [];
  for (const rel of ['docs/spec-trace.md', 'docs/decisions.md', '_backlog/triggers.md']) {
    const lines = read(rel).split('\n');
    const { interruptions } = tableInterruptions(lines);
    for (const item of interruptions) {
      failures.push(`${rel}:${item.line}: non-table line inside the table: ${JSON.stringify(item.text)}`);
    }
    const seeAlso = lines.findIndex((line) => /^##\s+See also\s*$/i.test(line));
    if (seeAlso >= 0 && lines.slice(seeAlso + 1).some(isRow)) {
      failures.push(`${rel}: table rows appear after '## See also'`);
    }
  }
  assert.deepEqual(failures, [], failures.join('\n'));
});

/** The src map is only useful if a new module cannot silently fall out of it. */
test('the src map names every source module', () => {
  const source = 'packages/bizsim-pack/src';
  const files = [];
  const walk = (rel) => {
    for (const entry of fs.readdirSync(path.join(root, rel), { withFileTypes: true })) {
      const child = path.join(rel, entry.name);
      if (entry.isDirectory()) walk(child);
      else if (/\.(mjs|js)$/.test(entry.name)) files.push(child);
    }
  };
  walk(source);
  const map = read(`${source}/README.md`);
  const missing = files
    .map((file) => file.slice(source.length + 1))
    .filter((inner) => {
      if (inner.startsWith('lib/gates/') && map.includes('gates/*.mjs')) return false;
      return !map.includes(inner) && !map.includes(path.basename(inner));
    });
  assert.deepEqual(missing, [], `modules missing from ${source}/README.md: ${missing.join(', ')}`);
});

/** The grouped lib suite stays discoverable only if every file is on the map. */
test('the tests/lib map names every suite', () => {
  const dir = 'tests/lib';
  const files = [];
  for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    for (const name of fs.readdirSync(path.join(root, dir, entry.name))) {
      if (name.endsWith('.test.mjs')) files.push(name.replace(/\.test\.mjs$/, ''));
    }
  }
  const map = read(`${dir}/README.md`);
  const missing = files.filter((name) => !map.includes(`\`${name}\``));
  assert.deepEqual(missing, [], `suites missing from ${dir}/README.md: ${missing.join(', ')}`);
});

test('the tests/helpers map names every bundle module', () => {
  const dir = 'tests/helpers/bundle';
  const files = fs.readdirSync(path.join(root, dir)).filter((name) => name.endsWith('.mjs'));
  const map = read('tests/helpers/README.md');
  const missing = files.filter((name) => !map.includes(`bundle/${name}`));
  assert.deepEqual(missing, [], `bundle modules missing from tests/helpers/README.md: ${missing.join(', ')}`);
});

test('tests/lib has no flat suites and only the declared concern groups', () => {
  const dir = 'tests/lib';
  const entries = fs.readdirSync(path.join(root, dir), { withFileTypes: true });
  const flat = entries.filter((entry) => entry.isFile() && entry.name.endsWith('.test.mjs')).map((entry) => entry.name);
  const groups = entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
  assert.deepEqual(flat, [], `flat suites under ${dir}/: ${flat.join(', ')}`);
  assert.deepEqual(groups, ['case', 'cockpit', 'core', 'evidence', 'gates', 'host', 'state']);
});
