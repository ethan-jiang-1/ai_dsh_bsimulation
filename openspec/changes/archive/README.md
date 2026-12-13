# Archived changes

History, not current authority. Archived changes are dated by the OpenSpec CLI
and never edited to change their conclusion; durable rejected routes live in
`openspec/rejected/` and current behavior lives in `openspec/specs/`.

## Three-layer archive layout (L0 / L1 / L2)

- **L0 (working-tree hot window)**: `openspec/changes/archive/` stays a real,
  non-symlink directory containing only the newest ~50 archived change
  directories (`YYYY-MM-DD-<id>/`). Never create `_cold/` or `YYYY-MM/` bucket
  subdirectories here — `@fission-ai/openspec` enumerates every non-hidden child
  directory as an archived change.
- **L1 (top-level summaries & cold ledger)**:
  - [STATUS.md](STATUS.md) — reading map (`Run-schema eras`, `Superseded or amended`,
    `Load-bearing history`, and `Current-spec debt`; `## Process-only archive` is
    retired). `pnpm openspec:check` audits it against `dirSet ∪ ledger.json`.
  - [INDEX.md](INDEX.md) — generated solely by `pnpm openspec:index` ([R-056](../../rejected/repo.md#r-056)),
    covering the hot window plus `## Sealed epochs`. Never hand-edited.
  - [ledger.json](ledger.json) — schema v1 monotonic cold ledger (`epochs[]`
    anchored to trunk `parentSha`, capability-scoped `retiredRequirements`,
    `coveredRedirects`, and `prunedChanges` metadata). Normal gates and shallow
    clones (`--depth=1`) read L0 + L1 only.
- **L2 (on-demand Git history)**: run `pnpm openspec:history <id> [--file <rel>] [--list]`
  to read any sealed proposal, design, tasks, or delta directly from its epoch
  `parentSha` via `git show`.

Run `pnpm openspec:gc` (`--dry-run` default; `--apply` to seal and `git rm -r`
surplus oldest directories) when the hot window exceeds capacity (`> 100`
directories triggers a soft capacity warning in `pnpm openspec:check`).

## Lifecycle & shape boundaries

The first eleven archives predate the born-in-git rule (2026-10-22) and the 40
changes archived before `2026-10-24-shape-v2-closeout` carry the original
`Routing.level` shape (v1). Active changes follow `schema: bizsim` (`x-schema-rev: 4`),
and older archived revisions remain frozen history that is **not** re-graded.
`pnpm openspec:audit` audits active/hot closeouts (`v1` warning, `v2+` error).
