import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { archiveIndexErrors, renderArchiveIndex } from '../../checks/openspec/archive-index.mjs';

function tempRoot() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-archive-index-'));
}

function archive(root, name, why) {
  const dir = path.join(root, 'openspec/changes/archive', name);
  fs.mkdirSync(path.join(dir, 'specs/run-protocol'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'proposal.md'), `# Proposal: ${name}\n\n## Why\n\n${why}\n`, 'utf8');
  fs.writeFileSync(
    path.join(dir, 'specs/run-protocol/spec.md'),
    '## ADDED Requirements\n\n### Requirement: x\nThe system SHALL x.\n\n#### Scenario: y\n- **WHEN** a\n- **THEN** b\n',
    'utf8',
  );
}

const INDEX = 'openspec/changes/archive/INDEX.md';

test('a missing archive index is reported', () => {
  const root = tempRoot();
  archive(root, '2026-10-22-a', 'one');
  assert.match(archiveIndexErrors(root).join('; '), /missing .*INDEX\.md/);
});

test('a current archive index passes and names the change, capability, and why', () => {
  const root = tempRoot();
  archive(root, '2026-10-22-a', 'one');
  fs.mkdirSync(path.join(root, 'docs'), { recursive: true });
  fs.writeFileSync(
    path.join(root, 'docs/decisions.md'),
    '| D7 | x | 2026-10-22 | `other` |\n| D8 | y | 2026-10-22 | [change](../openspec/changes/archive/2026-10-22-a/proposal.md) |\n',
    'utf8',
  );
  const rendered = renderArchiveIndex(root);
  assert.match(rendered, /2026-10-22-a/);
  assert.match(rendered, /run-protocol/);
  assert.match(rendered, /\| 1 \| one \| D8 \|/);
  assert.doesNotMatch(rendered, /D7/);
  fs.writeFileSync(path.join(root, INDEX), rendered, 'utf8');
  assert.deepEqual(archiveIndexErrors(root), []);
});

test('a stale archive index is reported', () => {
  const root = tempRoot();
  archive(root, '2026-10-22-a', 'one');
  fs.writeFileSync(path.join(root, INDEX), renderArchiveIndex(root), 'utf8');
  archive(root, '2026-10-23-b', 'two');
  assert.match(archiveIndexErrors(root).join('; '), /stale/);
});
