import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../helpers/run.mjs';

/**
 * A live page may cite a decision (`docs/decisions.md`) or a current spec. An
 * archived card or research note is history; it can hold evidence that a live
 * page labels as history, but it must not be the reason for current behavior.
 */
const EVIDENCE_PAGES = new Set([
  'docs/evaluation.md',
  'docs/design/40-cockpit.md',
  'docs/decisions.md',
  'docs/home.md',
  'docs/00-index.md',
  '_backlog/triggers.md',
  'packages/bizsim-pack/src/client/README.md',
]);

function livePages() {
  const pages = ['README.md', 'AGENTS.md', 'CHARTER.md', 'CONTEXT-MAP.md', 'packages/bizsim-pack/README.md'];
  const walk = (rel) => {
    for (const entry of fs.readdirSync(path.join(ROOT, rel), { withFileTypes: true })) {
      const child = path.join(rel, entry.name);
      if (entry.isDirectory()) walk(child);
      else if (entry.name.endsWith('.md')) pages.push(child);
    }
  };
  walk('docs');
  walk('openspec/specs');
  for (const name of fs.readdirSync(path.join(ROOT, '_dist'))) {
    if (name.endsWith('.md')) pages.push(path.join('_dist', name));
  }
  return pages;
}

test('a live page cites a decision, not an archived card, as the reason', () => {
  const offenders = [];
  for (const rel of livePages()) {
    if (EVIDENCE_PAGES.has(rel)) continue;
    const text = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    text.split('\n').forEach((line, index) => {
      if (line.includes('_backlog/_archive/')) offenders.push(`${rel}:${index + 1}: ${line.trim()}`);
    });
  }
  assert.deepEqual(offenders, [], `archive cited as current authority:\n${offenders.join('\n')}`);
});

test('the retired authority phrases are gone', () => {
  const files = livePages().filter((rel) => !EVIDENCE_PAGES.has(rel));
  for (const rel of files) {
    const text = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.doesNotMatch(text, /the model and its landing order/i, `${rel} still points at the retired model`);
    assert.doesNotMatch(text, /the gap is tracked in/i, `${rel} claims open tracking in a closed record`);
  }
});
