import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { statusAuditErrors } from '../../checks/openspec/status-audit.mjs';
import { ROOT } from '../helpers/paths.mjs';

function tempRoot() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-status-audit-'));
}

function write(root, rel, text) {
  const file = path.join(root, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text, 'utf8');
}

const BANNER = `> **Archive status: partially superseded (2026-10-30).** History, not current
> authority. The old clause moved; the surviving rule stays. See [STATUS.md](../STATUS.md).

`;

function change(root, name, { specs = true, banner = true } = {}) {
  write(root, `openspec/changes/archive/${name}/proposal.md`, `# Proposal: ${name}\n\n${banner ? BANNER : ''}## Why\n\nwhy\n`);
  if (specs) {
    write(
      root,
      `openspec/changes/archive/${name}/specs/run-protocol/spec.md`,
      '## ADDED Requirements\n\n### Requirement: x\nThe system SHALL x.\n\n#### Scenario: y\n- **WHEN** a\n- **THEN** b\n',
    );
  }
}

function status(root, extra = '') {
  write(
    root,
    'openspec/changes/archive/STATUS.md',
    `# Archive status

## Run-schema eras

| Era | Landed | Representative change | What it added |
|---|---|---|---|
| v1 | 2026-10-22 | \`2026-10-22-a\` | x |

## Superseded or amended

| Change | Status | Superseded / amended by | What no longer holds | What still holds |
|---|---|---|---|---|
| \`2026-10-22-a\` | partial | D1 | x | y |

## Process-only archive

- \`2026-10-22-p\` — x

## Load-bearing history — do not move

- \`2026-10-22-a\` — x
${extra}`,
  );
}

function fixture() {
  const root = tempRoot();
  write(root, 'docs/decisions.md', '| D1 | a decision | 2026-10-30 | x |\n');
  change(root, '2026-10-22-a');
  change(root, '2026-10-22-p', { specs: false, banner: false });
  status(root);
  return root;
}

test('the repository STATUS.md is consistent', () => {
  assert.deepEqual(statusAuditErrors(ROOT), []);
});

test('a change named in STATUS.md must exist', () => {
  const root = fixture();
  status(root, '\nSee `2026-10-22-ghost`.\n');
  assert.match(statusAuditErrors(root).join('; '), /missing change: 2026-10-22-ghost/);
});

test('a superseded row must carry a proposal banner', () => {
  const root = fixture();
  change(root, '2026-10-22-a', { banner: false });
  assert.match(statusAuditErrors(root).join('; '), /no proposal banner: 2026-10-22-a/);
});

test('a no-spec change must be in the process-only list', () => {
  const root = fixture();
  change(root, '2026-10-22-q', { specs: false, banner: false });
  assert.match(statusAuditErrors(root).join('; '), /not in the process-only list: 2026-10-22-q/);
});

test('a successor decision must resolve', () => {
  const root = fixture();
  write(
    root,
    'openspec/changes/archive/STATUS.md',
    fs.readFileSync(path.join(root, 'openspec/changes/archive/STATUS.md'), 'utf8').replace('| D1 |', '| D99 |'),
  );
  assert.match(statusAuditErrors(root).join('; '), /missing decision: D99/);
});
