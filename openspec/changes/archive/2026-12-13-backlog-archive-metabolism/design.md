# Design

## Context

- Touched plane: deterministic software plane only (repo maintenance tools, read-only probes, and repository gates; zero edits to `packages/bizsim-pack/**` or `vendor/dsh/`).
- Checked rejected: R-047 (no parallel decision ledger or `notes/`; `_backlog/_archive/ledger.json` stores purely machine-readable historical IDs, pre-aggregated bug metrics, redirect tokens, and parent SHA pointers), R-049 (single change `backlog-archive-metabolism`, not split across files/layers), R-050 (archived cards are never rewritten in place; instead sealed verbatim in Git history and `git rm`'d), R-051 (clean judge/show/operate split: validation in `checks/gates/`, GC in `tools/backlog/gc.ts`, history/escape probes in `probes/analyze/`), R-053 (deterministic sealed metrics and monotonic watermark, never stale result caching or baseline relaxation), R-057 (research shelves remain strict 1-level dirs; pruned research rows become linkless entries in `## 冷史摘要`).
- Active triggers: implements the `_backlog/_archive/` half of `T-033` in `openspec/triggers.md` while keeping `T-033` active for the sibling `2026-12-13-openspec-archive-metabolism` change.

## Goals / Non-Goals

**Goals**
1. Keep `_backlog/{issues,bugs,research}/` live structure unchanged while capping `_backlog/_archive/` working tree at a bounded hot window (`<= 60` bugs by numeric ID, `<= 30` issues, `<= 30d` research threads -> `<= 250` tracked files total).
2. Store a compact $O(1)$ machine-readable ledger (`_backlog/_archive/ledger.json`, schema v1) so `pnpm verify --strict-warnings`, `pnpm test:checks`, `pnpm backlog:new`, and `pnpm probe:escape-rate` are 100% shallow-clone (`--depth=1`) independent.
3. Guarantee fail-closed invariants: monotonic bug ID allocation, exact field-by-field equivalence for `escape-rate` (`All History` and `--days <= 90`), zero unguarded dangling references from live carriers, and zero CI `--strict-warnings` false positives in `surface`.
4. Provide deterministic `--dry-run`-first `pnpm backlog:gc` (`operate`) and read-only `pnpm backlog:history` (`show`) restoring any pruned bug/issue/research file directly from Git history via `epochs[].parentSha`.

**Non-Goals**
- Modifying `openspec/changes/archive/` lifecycle, `STATUS.md`, or `INDEX.md` (handled independently by `2026-12-13-openspec-archive-metabolism`).
- Creating working-tree `_cold/` or `YYYY-MM/` archive subdirectories.
- Minting extra `refs/tags/` or creating orphan archive branches.

## Decisions

**D1 · Three-layer L0 / L1 / L2 physical progressive disclosure (consumer-split `_backlog/_archive/ledger.json` + `_backlog/_archive/escape-stats.json`).**
`tools/backlog/archive-ledger.ts` owns the canonical schema v1 types, 90-day bucket folding, interval compression for bug IDs (`[[1, 660], ...]`), compact single-line-per-epoch/bucket writers, fail-closed deletion/monotonic validators (`backlogArchiveLedgerErrors`), and `_backlog/_archive/AGENTS.md` codifies archive rules locally. For true progressive disclosure without duplicate lists: `ledger.json` persists ONLY `{ schema: 1, watermark: { nextBugIdFloor }, coveredRedirects, epochs }` (with `epochs[].research` storing slug strings only, while `derivePrunedIds(epochs)` computes cumulative `prunedIds` in memory and `_backlog/_archive/research/README.md` `## 冷史摘要` holds Chinese conclusions); `_backlog/_archive/escape-stats.json` isolates `historicalRollup` + `recentDailyBuckets` solely for `escape-rate.ts` and `gc.ts`. Deleting committed `ledger.json` or `escape-stats.json` (when bugs were pruned) fails closed against `git HEAD`. Empty test roots without any `HEAD` ledger stay valid.

**D2 · Exact `escape-rate` equivalence across arbitrary cutoffs via 90-day daily buckets + `historicalRollup`.**
Because `95.4%` of archived bugs were opened within 30 days, keeping the newest 60 bugs prunes many `< 30d` bugs. Storing pre-aggregated counts in `_backlog/_archive/escape-stats.json#recentDailyBuckets[YYYY-MM-DD]` (auto-folding dates `> 90` days into `historicalRollup`, using commutative lexicographical min `firstAsset`) ensures `analyzeBugEscapes` yields exact field-by-field equality on `All History` and any `Recent <days>` window (`days <= 90`) in $O(1)$ space. `tools/backlog/gc.ts` reuses `loadFamilyLedger`, `parseBugRecord`, and `addBugRecordToBucket` directly from `probes/analyze/escape-rate.ts`.

**D3 · Single-source surface redirect matching & multi-ledger seam.**
`checks/gates/surface.ts` exports `extractRedirectHits(text, redirectOlds)` reusing `FILE_TOKEN`/`DIR_TOKEN` and reads `coveredRedirects` via `ARCHIVE_LEDGER_PATHS` (currently `_backlog/_archive/ledger.json`; ready for Wave 2 to register OpenSpec's ledger in one line). `frozenTokens` permits a frozen root with zero Markdown files only if its paired ledger exists and parses cleanly.

**D4 · Fail-closed GC ordering & live pointer preservation.**
`tools/backlog/gc.ts` defaults to `--dry-run`. Before pruning any file on `--apply`, it verifies every non-hidden candidate file is clean and committed in `HEAD`, automatically skips candidates with non-hidden local gitignored artifacts (`git status --ignored`), live Markdown relative links or inline backticked paths (`carrierFiles(root)`), active `_backlog/{issues,bugs,research}/`, or active `openspec/changes/*`, writes `_backlog/_archive/{ledger,escape-stats}.json` + updates `_backlog/_archive/research/README.md` (`## 冷史摘要` without directory links, neutralizing cross-links in kept rows), runs chunked `git rm -q -f` + `rmSync` for empty dirs/dotfiles, and exits 0-op cleanly on repeat.

**D5 · Parent SHA anchoring + on-demand `pnpm backlog:history`.**
Each GC epoch records `parentSha = git rev-parse HEAD` immediately before cutover. `probes/analyze/backlog-history.ts` resolves bugs (by numeric prefix or stem), issues, and research threads across active -> hot archive -> L2 `ledger.json` `parentSha` + `git show`, supports `--pool bugs|issues|research`, path-prefix hints, `--file` (with `..` escape guard), `--list`, and `--json`.

## Alternatives

- **`_cold/` subdirectory + `.rgignore` in working tree** — Rejected: fails long-term hygiene as `_cold/` grows without bound in GitHub Web/IDE/`git ls-files` (`R-057`/owner directive), forces double migration later, and breaks `research` shelf flatness.
- **`YYYY-MM/` monthly subdirectories** — Rejected: `95.4%` of bugs share one 30-day window so monthly splits fail to bound hot bugs and churn 6 existing path contracts.
- **Additional `refs/tags/` or orphan branch per GC batch** — Rejected: creates tag clutter colliding with `checks/gates/release.ts` conventions or hurts Git packfile delta compression.
- Promote to openspec/rejected/: no (repository maintenance choice aligned with existing R-047, R-050, R-051, and R-057)

## Risks / Trade-offs

- **Shallow clones and L2 history**: `--depth=1` clones run all tests, `verify`, `backlog:new`, and `probe:escape-rate` cleanly via L0 + L1; only historical inspection of a pruned card via `pnpm backlog:history` needs commit history covering `epochs[].parentSha` (the tool surfaces a clear git error if shallow).
- **`docs/` prohibition on `_backlog/_archive/`**: `tests/contracts/doc-contract.spec.ts` rejects mentioning `_backlog/_archive/` inside `docs/**`; all `ledger.json` and `_backlog/_archive/` documentation stays in `_backlog/`, `tools/`, `probes/`, and `tests/checks/`.
- **Temporary `STATUS.md` row**: Because Wave 2 hasn't retired `## Process-only archive` yet, archiving this change adds one line to `openspec/changes/archive/STATUS.md` until Wave 2 cleans it.

## Migration Plan

Run first-round GC pool-by-pool (`bugs` -> `issues` -> `research`) with `--now 2026-12-13`, assert `pnpm probe:escape-rate -- --json --now 2026-12-13` matches pre-GC JSON field-for-field, and confirm idempotency on repeat execution.
