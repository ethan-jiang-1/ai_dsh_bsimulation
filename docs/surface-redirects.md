# Surface redirects — where a retired path went

> Read when: an archived change or card names a path that no longer exists and you
> need the current one. This page is a lookup table, not a rule; the rule is
> [surface-contract](surface-contract.md).

The frozen layer is not rewritten. An archived change and an archived
intent card record what was true on the day they landed, and `snapshots/` is
recorded evidence — a session log that quotes an old layout stays
as it was recorded. So a historical reference to a moved path is **correct
history and a dead end at the same time**. This table is the bridge: read the old
path, look it up, open the new one.

Scope is the 2026-11-16 surface migration and the follow-up placements it
exposed on 2026-11-17. Older drift (the `.test.mjs` →
`.spec.mjs` lane rename, the `tests/lib/core/` flattening, and earlier retired
tooling) predates it and is out of scope here; those references are historical
source paths, which the link gate already exempts.

## Redirects

| Retired path | Current path |
|---|---|
| `dev/` | `tools/dev/` |
| `checks/audit/` | `probes/analyze/` |
| `checks/backlog/` | `tools/backlog/` |
| `checks/openspec/` | `tools/openspec/` |
| `checks/build/` | `tools/build/` |
| `checks/evidence/` | `tools/evidence/` |
| `checks/release/export-dist.mjs` | `tools/release/export-dist.mjs` |
| `checks/release/dist-refresh.mjs` | `tools/release/dist-refresh.mjs` |
| `checks/release/dist-cleanup.mjs` | `tools/release/dist-cleanup.mjs` |
| `checks/release/market-index.mjs` | `tools/release/market-index.mjs` |
| `checks/release/manual-facts.mjs` | `tools/release/manual-facts.mjs` |
| `checks/release/tag-archive.mjs` | `tools/release/tag-archive.mjs` |
| `checks/release/dirty-guard.mjs` | `tools/release/dirty-guard.mjs` |
| `tools/openspec/status-audit.mjs` | `checks/gates/archive-status.mjs` |
| `probes/e2e/acceptance-setup.mjs` | `tools/dev/acceptance-setup.mjs` |

A directory row covers everything under it: `checks/openspec/new-change.mjs` is
`tools/openspec/new-change.mjs`, and `dev/hooks/pre-commit` is
`tools/dev/hooks/pre-commit`. The `checks/release/` rows are per file because that
directory still exists — only its act half moved.

## How this stays true

The `surface` gate holds the same retired-prefix list as a gate input and checks
that every row's retired path is really gone, every row's current path really
exists, and every backticked file or directory token in the frozen layer that names
a retired path is covered by a row. The two lists must agree in both directions, so
a future move cannot quietly skip the ledger. Adding a move means adding a row here
**and** a prefix there, in the same diff.

Coverage is judged against the disk, not against the retired-prefix list: a
backticked path under a face root that no longer exists needs a row, which lets the
scan catch a path no prefix names. Paths retired by earlier eras are listed in the
gate as out of scope; they are history this ledger does not own.

A row no frozen document references produces a warning, not a failure — the move
still happened, it is just not quoted in history. Prose and Markdown links in the
frozen layer are out of scope: that layer is history, not a live carrier.

## See also

- The rule and the positioning: [surface-contract](surface-contract.md)
- Why the frozen layer is exempt from the link gate: [checks/README](../checks/README.md)
- Where each fact lives: [00-index](00-index.md)
