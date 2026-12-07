# Surface redirects — where a retired path went

> Read when: an archived change or card names a path that no longer exists and you
> need the current one. This page is a lookup table, not a rule; the rule is
> [surfaces](../engineering/surfaces.md).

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
| `checks/gates/ledger-routing.mjs` | `checks/gates/rejected.mjs` (replaced; run `pnpm verify:fast`) |
| `checks/types/tsconfig.client-bridge.json` | `checks/verify/typecheck.mjs` (replaced; run `pnpm typecheck`) |
| `checks/types/dsh-client-bridge.d.ts` | `checks/verify/typecheck.mjs` (replaced; run `pnpm typecheck`) |
| `checks/test/whole-client.vitest.config.ts` | `checks/test/run-whole-client.mjs` (replaced; run `pnpm test:client:whole`) |
| `checks/release/export-dist.mjs` | `tools/release/export-dist.mjs` |
| `checks/release/market-index.mjs` | `tools/release/market-index.mjs` |
| `checks/release/manual-facts.mjs` | `tools/release/manual-facts.mjs` |
| `probes/cdp/` | `probes/e2e/` |
| `probes/session/preset-mount-probe.mjs` | `probes/e2e/dsh-page.mjs` (replaced; run `pnpm test:page:dsh`) |

A directory row covers everything under it: `checks/openspec/new-change.mjs` is
`tools/openspec/new-change.mjs`, and `dev/hooks/pre-commit` is
`tools/dev/hooks/pre-commit`. The `checks/release/` rows are per file because that
directory still exists — only its act half moved.

## How this stays true

A row is a **move**, not a wish. A directory row must point at a directory the
[surface contract](../engineering/surfaces.md) declares as a **group** (or a directory under
one): `tools/dev/` is a product, `tools/` is only a face root. A file row must point at
a file that keeps the retired name; a file row that changes the name is a
**replacement**, and it must say so (`retired` or `replaced`) and name the command that
does the work now — `pnpm <script>` must exist in `package.json` and, through its
`node <entry>` command and static relative imports, actually reach the target. That is
the status-audit case: the CLI was retired and its predicate became a library the
`openspec` gate imports, so the row names `pnpm openspec:check` instead of a module with
no CLI. The gate proves kind, name, group, and reach — not byte identity: a reviewer
confirms a move's content.

The `surface` gate holds the same retired-prefix list as a gate input, plus a declared target for every file row that keeps its basename (`RETIRED_TARGETS`), and checks
that every row's retired path is really gone, every row's current product is here
(kind and name, or a declared replacement with a live command), and every backticked
file or directory token in the frozen layer that names a retired path is covered by a
row. The two lists must agree in both directions, so a future move cannot quietly
skip the ledger. Adding a move means adding a row here **and** a prefix there, in the
same diff.

Coverage asks the tree's history, not only its disk: a backticked path under a face
root that was once tracked and is now gone needs a row, which lets the scan catch a
path no prefix names. A token that was **never** tracked is an example — a probe
fixture or a wrong-target sample quoted in a frozen card — so it is not a retired
path and needs no row. Paths retired before the current history are listed in the
gate as out of scope; they are history this ledger does not own.

A row no frozen document references produces a warning, not a failure — the move
still happened, it is just not quoted in history. Prose and Markdown links in the
frozen layer are out of scope: that layer is history, not a live carrier.

## Retired document ledgers

- `docs/reference/decisions.md` and `docs/reference/decision-homes.md` were retired in favor of the four-quadrant OpenSpec single authority: positive contracts live in `openspec/specs/`, rejected routes and forbidden seams live in [openspec/rejected/](../../openspec/rejected/README.md) (`R-001..R-NNN`), deferred scope lives in [openspec/triggers.md](../../openspec/triggers.md), and cross-cutting invariants live in [CHARTER.md](../../CHARTER.md) + `openspec/policies/`. Resurrecting either file fails the `rejected` gate (`checks/gates/rejected.mjs`).

## See also

- The rule and the positioning: [surfaces](../engineering/surfaces.md)
- Why the frozen layer is exempt from the link gate: [checks/README](../../checks/README.md)
- Where each fact lives: [README](../README.md)
