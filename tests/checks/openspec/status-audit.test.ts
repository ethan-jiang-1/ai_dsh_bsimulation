import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { statusAuditErrors } from '../../../checks/gates/archive-status.ts'
import { ROOT } from '../../helpers/paths.ts'
import { tempRoot, write } from '../../helpers/paths.ts'

const BANNER = `> **Archive status: partially superseded (2026-10-30).** History, not current
> authority. The old clause moved; the surviving rule stays. See [STATUS.md](../STATUS.md).

`

function change(root: string, name: string, { specs = true, banner = true } = {}): void {
  write(root, `openspec/changes/archive/${name}/proposal.md`, `# Proposal: ${name}\n\n${banner ? BANNER : ''}## Why\n\nwhy\n`)
  if (specs) {
    write(
      root,
      `openspec/changes/archive/${name}/specs/run-protocol/spec.md`,
      '## ADDED Requirements\n\n### Requirement: x\nThe system SHALL x.\n\n#### Scenario: y\n- **WHEN** a\n- **THEN** b\n',
    )
  }
}

function status(root: string, extra = ''): void {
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
| \`2026-10-22-a\` | partial | R-001 | x | y |

## Load-bearing history — do not move

- \`2026-10-22-a\` — x
${extra}`,
  )
}

function fixture() {
  const root = tempRoot()
  write(
    root,
    'openspec/rejected/run.md',
    '# Rejected: run\n\n## Scope\n\nScope.\n\n## Active\n\n### <a id="r-001"></a>R-001 — A route\n- **Seam**: `protocol`\n- **Rejected**: x\n- **Why**: y\n- **Instead**: z\n- **Reopen when**: never: invariant\n- **Origin**: `2026-10-22-a`\n\n## Superseded\n\n- none\n',
  )
  change(root, '2026-10-22-a')
  change(root, '2026-10-22-p', { specs: false, banner: false })
  status(root)
  return root
}

test('the repository STATUS.md is consistent', () => {
  assert.deepEqual(statusAuditErrors(ROOT), [])
})

test('a change named in STATUS.md must exist in disk or ledger', () => {
  const root = fixture()
  status(root, '\nSee `2026-10-22-ghost`.\n')
  assert.match(statusAuditErrors(root).join('; '), /missing change: 2026-10-22-ghost/)
})

test('a hot superseded row must carry a proposal banner', () => {
  const root = fixture()
  change(root, '2026-10-22-a', { banner: false })
  assert.match(statusAuditErrors(root).join('; '), /no proposal banner: 2026-10-22-a/)
})

test('no-spec hot changes need no Process-only list and sealed ledger entries pass STATUS.md audit without disk proposal', () => {
  const root = fixture()
  change(root, '2026-10-22-q', { specs: false, banner: false })
  assert.deepEqual(statusAuditErrors(root), [])

  fs.rmSync(path.join(root, 'openspec/changes/archive/2026-10-22-a'), { recursive: true, force: true })
  write(root, 'openspec/changes/archive/ledger.json', JSON.stringify({
    schema: 1,
    epochs: [{
      id: '2026-12-13-01',
      date: '2026-12-13',
      parentSha: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      fromDate: '2026-10-22',
      toDate: '2026-10-22',
      count: 1,
    }],
    retiredRequirements: {},
    coveredRedirects: [],
    prunedChanges: {
      '2026-10-22-a': {
        epoch: '2026-12-13-01',
        class: 'contract',
        skipSpecs: false,
        hasDelta: true,
        guarded: false,
      },
    },
  }))
  assert.deepEqual(statusAuditErrors(root), [])
})

test('a successor rejected id must resolve and retired D-ids are refused', () => {
  const root = fixture()
  write(
    root,
    'openspec/changes/archive/STATUS.md',
    fs.readFileSync(path.join(root, 'openspec/changes/archive/STATUS.md'), 'utf8').replace('| R-001 |', '| R-099 |'),
  )
  assert.match(statusAuditErrors(root).join('; '), /missing rejected id: R-099/)

  const retired = fixture()
  write(
    retired,
    'openspec/changes/archive/STATUS.md',
    fs.readFileSync(path.join(retired, 'openspec/changes/archive/STATUS.md'), 'utf8').replace('| R-001 |', '| D99 |'),
  )
  assert.match(statusAuditErrors(retired).join('; '), /retired ledger id D99/)
})
