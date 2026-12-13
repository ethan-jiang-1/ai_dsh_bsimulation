# Archive

Closed issues, fixed bugs, and retired research. History, not current authority.

| Dir | Holds |
|---|---|
| `issues/` | issues that graduated into a change or were settled |
| `bugs/` | defects whose fix criteria were met |
| `research/` | analyses whose last consumer closed; [research index](research/README.md) |

## Bounded hot window & cold ledger (L0 / L1 / L2)

See [AGENTS.md](AGENTS.md) for the local archive & ledger rules. `_backlog/_archive/` uses three physical tiers:

- **L0 (hot working tree)**: keeps a bounded hot window (`<= 60` bugs by numeric ID, `<= 30` issues, `<= 30` days of archived research threads, plus any card cited by a live carrier or holding local gitignored artifacts).
- **L1 core ([`ledger.json`](ledger.json)) & stats ([`escape-stats.json`](escape-stats.json))**: `ledger.json` seals monotonic `nextBugIdFloor`, `coveredRedirects`, and parent-SHA `epochs[]` (`prunedIds` derived from `epochs[]`); `escape-stats.json` holds pre-aggregated `historicalRollup` + `<= 90d` `recentDailyBuckets` for `pnpm probe:escape-rate` (progressive disclosure, zero deep Git dependency).
- **L2 (`pnpm backlog:history <id> [--pool bugs|issues|research] [--file <rel>] [--list]`)**: reads verbatim pruned Markdown from Git history via `ledger.json`.

Prune deterministically via `pnpm backlog:gc` (`--dry-run` default; `--apply` seals JSON and runs `git rm`; `--include-research` opts in to research pruning). Historical `2026-11-02 pruning` entries live in Git history prior to commit `c3896ef0` (and retired decisions moved to `openspec/` per `R-047`).

Move a card with `git mv` (or `mv` for an untracked card) into the directory that
matches its pool. Do not rewrite an archived card to make a past decision look
better; add a new card that references it.

References use the card's **stem** as its id (`2026-10-22-close-path-impossible`),
not a path, so the move does not break them. Cards archived before this layout
lived in the flat `_archive/` root; a historical note may still name that path.
