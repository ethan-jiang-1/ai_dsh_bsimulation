# _backlog/_archive — frozen history & cold ledger rules

History only, never current authority.

## Layout & L0 / L1 / L2

- **L0 hot window**: `bugs/` (`<= 60` newest by ID), `issues/` (`<= 30` newest), `research/` (`<= 30d` archived), plus any item still referenced by live code/docs or local gitignored artifacts.
- **L1 core ledger (`ledger.json`)**: stores monotonic `nextBugIdFloor`, `coveredRedirects`, and parent-SHA `epochs[]`; `prunedIds` is derived in memory from `epochs[]` so disk avoids duplicate ID lists.
- **L1 escape snapshot (`escape-stats.json`)**: stores `historicalRollup` and `<= 90d` `recentDailyBuckets` solely for `pnpm probe:escape-rate`.
- **L2 git history (`pnpm backlog:history <id> [--pool bugs|issues|research] [--file <rel>] [--list]`)**: reads verbatim pruned cards/research from `epochs[].parentSha`. Daily gates (`verify`, `test`, `backlog:new`, `escape-rate`) never shell out to L2, so `--depth=1` clones stay green.

## Guardrails & fault tolerance

- Never hand-edit or hand-delete `ledger.json`, `escape-stats.json`, or archived files: `openspec`/`docs-links` enforce JSON schema, `nextBugIdFloor` monotonicity, deletion safety against `HEAD`, and disk disjointness.
- Compact expired records only via `pnpm backlog:gc [--dry-run | --apply] [--include-research]`. Live Markdown/inline pointers, active backlog/OpenSpec stems, and non-hidden gitignored artifacts are pinned automatically; dirty/uncommitted archive files abort `--apply`.
- Use `--pool bugs|issues|research` (or pass a path) in `pnpm backlog:history` when an `issues` stem collides with a `research` slug.
