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

test('a current archive index passes and names the change, capability, why, and rejected R-NNN', () => {
  const root = tempRoot();
  archive(root, '2026-10-22-a', 'one');
  fs.mkdirSync(path.join(root, 'openspec/rejected'), { recursive: true });
  fs.writeFileSync(
    path.join(root, 'openspec/rejected/run.md'),
    [
      '# Rejected: run',
      '',
      '## Scope',
      '',
      'Run scope.',
      '',
      '## Active',
      '',
      '### <a id="r-007"></a>R-007 — Other route',
      '- **Seam**: `protocol`',
      '- **Rejected**: x',
      '- **Why**: y',
      '- **Instead**: z',
      '- **Reopen when**: never: invariant',
      '- **Origin**: `2026-10-22-other`',
      '',
      '### <a id="r-008"></a>R-008 — Matched route',
      '- **Seam**: `protocol`',
      '- **Rejected**: x',
      '- **Why**: y',
      '- **Instead**: z',
      '- **Reopen when**: never: invariant',
      '- **Origin**: `2026-10-22-a`',
      '',
      '## Superseded',
      '',
      '- none',
      '',
    ].join('\n'),
    'utf8',
  );
  const rendered = renderArchiveIndex(root);
  assert.match(rendered, /2026-10-22-a/);
  assert.match(rendered, /run-protocol/);
  assert.match(rendered, /\| 1 \| 0 \| 0 \| one \| R-008 \|/);
  assert.doesNotMatch(rendered, /R-007/);
  fs.writeFileSync(path.join(root, INDEX), rendered, 'utf8');
  assert.deepEqual(archiveIndexErrors(root), []);
});

test('superseded rejected entries still map to their superseding archived change', () => {
  const root = tempRoot();
  archive(root, '2026-10-22-a', 'one');
  fs.mkdirSync(path.join(root, 'openspec/rejected'), { recursive: true });
  fs.writeFileSync(
    path.join(root, 'openspec/rejected/run.md'),
    [
      '# Rejected: run',
      '',
      '## Scope',
      '',
      'Run scope.',
      '',
      '## Active',
      '',
      '- none',
      '',
      '## Superseded',
      '',
      '| ID | Rejected route | Superseded by |',
      '|---|---|---|',
      '| <a id="r-008"></a>R-008 | old | superseded by `2026-10-22-a`: replaced |',
      '',
    ].join('\n'),
    'utf8',
  );
  const rendered = renderArchiveIndex(root);
  assert.match(rendered, /\| 1 \| 0 \| 0 \| one \| R-008 \|/);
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

test('archive index does not false-match prefix change names or doc filenames in Origin', () => {
  const root = tempRoot();
  archive(root, '2026-11-01-workspace-session', 'short');
  archive(root, '2026-11-01-workspace-session-identity', 'long');
  archive(root, '2026-10-26-pack-conformance', 'doc-like');
  fs.mkdirSync(path.join(root, 'openspec/rejected'), { recursive: true });
  fs.writeFileSync(
    path.join(root, 'openspec/rejected/run.md'),
    [
      '# Rejected: run',
      '',
      '## Scope',
      '',
      'Run scope.',
      '',
      '## Active',
      '',
      '### <a id="r-009"></a>R-009 — Identity rule',
      '- **Seam**: `protocol`',
      '- **Rejected**: x',
      '- **Why**: y',
      '- **Instead**: z',
      '- **Reopen when**: never: invariant',
      '- **Origin**: `2026-11-01-workspace-session-identity`, `docs/distribution/pack-conformance.md`',
      '',
      '## Superseded',
      '',
      '- none',
      '',
    ].join('\n'),
    'utf8',
  );
  const rendered = renderArchiveIndex(root);
  assert.match(rendered, /\[2026-11-01-workspace-session\].*\| short \| — \|/);
  assert.match(rendered, /\[2026-11-01-workspace-session-identity\].*\| long \| R-009 \|/);
  assert.match(rendered, /\[2026-10-26-pack-conformance\].*\| doc-like \| — \|/);
});
