import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { archiveIndexErrors, renderArchiveIndex } from '../../../tools/openspec/archive-index.mjs';
import { tempRoot } from '../../helpers/paths.mjs';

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
  fs.mkdirSync(path.join(root, 'docs/reference'), { recursive: true });
  fs.writeFileSync(
    path.join(root, 'docs/reference/decisions.md'),
    '## Active decisions\n\n| ID | One-line decision | Home |\n|---|---|---|\n| <a id="d7"></a>D7 | x | [other](../other.md) |\n| <a id="d8"></a>D8 | y | [change](../../openspec/changes/archive/2026-10-22-a/proposal.md) |\n',
    'utf8',
  );
  const rendered = renderArchiveIndex(root);
  assert.match(rendered, /2026-10-22-a/);
  assert.match(rendered, /run-protocol/);
  assert.match(rendered, /\| 1 \| 0 \| 0 \| one \| D8 \|/);
  assert.doesNotMatch(rendered, /D7/);
  fs.writeFileSync(path.join(root, INDEX), rendered, 'utf8');
  assert.deepEqual(archiveIndexErrors(root), []);
});

test('the home index keeps the D mapping after the routing table is split', () => {
  const root = tempRoot();
  archive(root, '2026-10-22-a', 'one');
  fs.mkdirSync(path.join(root, 'docs/reference'), { recursive: true });
  fs.writeFileSync(
    path.join(root, 'docs/reference/decisions.md'),
    '## Active decisions\n\n| ID | One-line decision | Home |\n|---|---|---|\n| <a id="d7"></a>D7 | other | [h](decision-homes.md#d7) |\n| <a id="d8"></a>D8 | change | [h](decision-homes.md#d8) |\n',
    'utf8',
  );
  fs.writeFileSync(
    path.join(root, 'docs/reference/decision-homes.md'),
    '# Decision home index\n\n| ID | Home |\n|---|---|\n| <a id="d7"></a>D7 | [other](../other.md) |\n| <a id="d8"></a>D8 | [change](../../openspec/changes/archive/2026-10-22-a/proposal.md) |\n',
    'utf8',
  );
  const rendered = renderArchiveIndex(root);
  assert.match(rendered, /\| 1 \| 0 \| 0 \| one \| D8 \|/);
  assert.doesNotMatch(rendered, /D7/);
});

test('a stale archive index is reported', () => {
  const root = tempRoot();
  archive(root, '2026-10-22-a', 'one');
  fs.writeFileSync(path.join(root, INDEX), renderArchiveIndex(root), 'utf8');
  archive(root, '2026-10-23-b', 'two');
  assert.match(archiveIndexErrors(root).join('; '), /stale/);
});

test('the index shows added, modified, and removed separately', () => {
  const root = tempRoot();
  const dir = path.join(root, 'openspec/changes/archive/2026-10-24-move');
  fs.mkdirSync(path.join(dir, 'specs/run-protocol'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'proposal.md'), '# Proposal: move\n\n## Why\n\nmove\n', 'utf8');
  fs.writeFileSync(
    path.join(dir, 'specs/run-protocol/spec.md'),
    `## ADDED Requirements

### Requirement: a

Text.

## MODIFIED Requirements

### Requirement: b

Text.

## REMOVED Requirements

### Requirement: c

Text.

### Requirement: d

Text.
`,
    'utf8',
  );
  const rendered = renderArchiveIndex(root);
  assert.match(rendered, /\| 1 \| 1 \| 2 \| move \|/);
});
