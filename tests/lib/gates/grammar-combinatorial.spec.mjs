import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { parseDocument, findSection } from '../../../packages/bizsim-pack/src/lib/document.mjs';
import { runGate } from '../../../packages/bizsim-pack/src/lib/check.mjs';
import { freshRun, writeBasis } from '../../helpers/run.mjs';

/**
 * Combinatorial grammar properties across the interacting constructs the
 * previous line-scanner treated independently: fenced code, HTML comments,
 * inline backtick code, headings, escaped pipes, and tables.
 */
function rulesOf(text) {
  return parseDocument(text).issues.map((issue) => issue.rule).sort();
}

test('an HTML comment takes precedence over a fence marker inside it', () => {
  // A fence marker on a comment line is comment content, not a fence opener, so
  // neither an unclosed G4 nor a swallowed G21 is reported.
  assert.deepEqual(rulesOf('## S\n<!--\n```\n-->\n\nOk.\n'), []);
});

test('a fence inside a comment does not hide the comment close', () => {
  const doc = parseDocument('## S\n<!--\n```\nreal text\n-->\n');
  assert.deepEqual(doc.issues, []);
  // The line after --> is visible prose, not fenced.
  assert.equal(doc.fences[4], false);
});

test('inline backtick code does not open an HTML comment', () => {
  assert.deepEqual(rulesOf('## S\nUse `<!--` here.\n'), []);
  assert.deepEqual(rulesOf('## S\nUse `-->` here.\n'), []);
});

test('a comment marker inside a fence is literal, not a comment', () => {
  const doc = parseDocument('## S\n```\n<!-- not a comment -->\n```\n');
  assert.deepEqual(doc.issues, []);
  assert.equal(doc.comments[2], false, 'a fenced comment marker must not open G21');
  assert.equal(doc.fences[2], true, 'the line is fenced');
});

test('an unclosed comment and an unclosed fence still fail independently', () => {
  assert.deepEqual(rulesOf('## S\n<!--\n'), ['G21']);
  assert.deepEqual(rulesOf('## S\n```\n'), ['G4']);
});

test('a comment and a fence on adjacent lines close independently', () => {
  assert.deepEqual(rulesOf('## S\n<!-- c -->\n```\n```\n'), []);
});

test('an inline-code comment marker inside a table cell is not a comment', () => {
  const doc = parseDocument('## S\n| a | b |\n|---|---|\n| x \\| y | `<!--` |\n');
  assert.deepEqual(doc.issues, []);
  const section = findSection(doc, 'S');
  assert.ok(section, 'the heading is visible');
  assert.equal(section.tables.length, 1, 'the table is visible');
  assert.deepEqual(section.tables[0].data[0], ['x \\| y', '`<!--`']);
});

test('a heading and its table inside a comment-wrapped fence do not satisfy a gate', () => {
  const run = freshRun();
  writeBasis(run);
  const file = path.join(run, 'basis/BASIS.md');
  const original = fs.readFileSync(file, 'utf8');
  const wrapped = original.replace(
    '## Basis Items\n',
    '<!--\n```\n## Basis Items\n',
  ).replace('## Readiness Summary\n', '```\n-->\n## Readiness Summary\n');
  fs.writeFileSync(file, wrapped, 'utf8');
  const result = runGate(run, 'basis');
  assert.equal(result.ok, false, 'a comment-wrapped Basis Items table satisfied the basis gate');
});

test('the combinatorial cases parse without phantom G4/G21', () => {
  const cases = [
    '## S\n<!-- a\n```\nb\n```\n-->\n',
    '## S\n`<!--` `-->`\n',
    '## S\n<!-- ``` -->\n',
    '## S\n```\n<!--\n```\n',
    '## S\n| a | b |\n|---|---|\n| `<!--` | \\| |\n',
  ];
  for (const text of cases) {
    assert.deepEqual(rulesOf(text), [], `unexpected issues for: ${JSON.stringify(text)}`);
  }
});
