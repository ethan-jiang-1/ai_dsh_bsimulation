# Proposal: backlog-archive-metabolism

## Why

`_backlog/_archive/` is a non-authoritative process intent pool with zero upstream OpenSpec CLI coupling, yet in 53 days it has grown to **1,141 tracked files** (`710` bugs, `149` issues, `83` research threads / `284` files, occupying `23.8%` of `git ls-files`). `95.4%` of archived bugs were opened within the last 30 days, so a naive 30-day age cutoff removes only `33/710` (`4.6%`). Meanwhile, removing old archived cards directly would break five repository gates and tools: `tools/backlog/new.ts` bug ID allocation, `checks/gates/docs-links.ts` `archivePointerErrors`, `checks/gates/surface.ts` `FROZEN_ROOTS` and `ledgerUseErrors`, `probes/analyze/escape-rate.ts` `All History` + `Recent 30 Days` metrics, and `checks/gates/research.ts` index checks.

## 可观察断言

- 入口: `pnpm backlog:gc -- --pool all --include-research`, `pnpm backlog:history <id> [--pool bugs|issues|research]`, `pnpm probe:escape-rate`, `pnpm backlog:new`, `pnpm backlog:status`, and `pnpm verify --strict-warnings`
- 看到: Working tree `_backlog/_archive/` is bounded to a hot window (`<= 250` tracked files: `<= 60` newest bugs, `<= 30` newest issues, research threads archived `<= 30d`), while `_backlog/_archive/ledger.json` (24 lines, 9.8 KB) stores monotonic `nextBugIdFloor`, `coveredRedirects`, and parent-SHA `epochs[]` (deriving `prunedIds` in memory), and `_backlog/_archive/escape-stats.json` (33 lines, 18.7 KB) stores separated 90-day daily escape buckets + historical rollup (`escape-rate` deep-equal before/after GC). Normal gates are `--depth=1` shallow-clone independent.
- 反例: Lowering `watermark.nextBugIdFloor` or deleting committed `_backlog/_archive/ledger.json` / `escape-stats.json` fails `backlogArchiveLedgerErrors`; lowering `Next BUG ID` below floor fails `openspec`; pruning `<30d` bugs without updating `escape-stats.json` alters `escape-rate`; citing an unpruned typo ID fails `docs-links`; dirty/uncommitted/gitignored local files or missing live links fail GC's fail-closed guards (`tests/checks/backlog/backlog-gc.test.ts`); colliding `issues`/`research` stems disambiguate cleanly via `--pool` (`tests/checks/analyze/backlog-history.test.ts`).

## What Changes

- Add `tools/backlog/archive-ledger.ts`: schema v1 slim core ledger (`_backlog/_archive/ledger.json`) + separated escape-rate snapshot (`_backlog/_archive/escape-stats.json`) progressive disclosure, in-memory `derivePrunedIds(epochs)`, bug interval compression, 90-day bucket folding, capacity inspection, commutative `firstAsset`, deletion-bypass guard against `HEAD`, and monotonic `backlogArchiveLedgerErrors`, plus wire monotonic `nextBugId` in `tools/backlog/new.ts`.
- Wire `tools/backlog/new.ts`, `checks/gates/docs-links.ts`, `checks/gates/surface.ts` (with shared `extractRedirectHits` + multi-ledger `ARCHIVE_LEDGER_PATHS` extension point), `probes/analyze/escape-rate.ts` (reading `_backlog/_archive/escape-stats.json`), `checks/gates/research.ts`, `checks/gates/openspec.ts`, and `probes/analyze/backlog.ts`.
- Clean the 20-link historical prose wall in `_backlog/research/README.md`, add local archive rules in `_backlog/_archive/AGENTS.md`, and sync `_backlog/AGENTS.md`, `_backlog/README.md`, `_backlog/_archive/README.md`, and `_backlog/bugs/README.md`.
- Add `tools/backlog/gc.ts` (`pnpm backlog:gc`, default `--dry-run`, `--apply`, `--pool bugs|issues|research|all`, `--include-research`) with fail-closed guards (HEAD-committed check, gitignored local artifact skip, live Markdown & inline pointer preservation, active card / active OpenSpec change reference preservation, research thread cold summary update, `git rm -q -f` chunked deletions after sealing ledgers) and `probes/analyze/backlog-history.ts` (`pnpm backlog:history <id> [--pool bugs|issues|research] [--file <rel>] [--list] [--json]`).
- Run first-round pool-by-pool GC (`bugs` -> `issues` -> `research`) confirming `escape-rate` zero-drift and `_backlog/_archive/` <= 250 tracked files, add comprehensive unit/negative/equivalence/collision tests (`tests/checks/backlog/backlog-gc.test.ts`, `tests/checks/analyze/backlog-history.test.ts`, `escape-rate.test.ts`, `surface.test.ts`), and sync entry READMEs plus `openspec/triggers.md` `T-033`.
- 明确不做：Do not touch `vendor/dsh/`, `packages/bizsim-pack/**`, `openspec/specs/`, active `_backlog/{issues,bugs,research}/` pool layouts, or `openspec/changes/archive/` lifecycle/gates (the OpenSpec half of `T-033` ships separately under `2026-12-13-openspec-archive-metabolism`); do not create working-tree `_cold/` or `YYYY-MM/` subdirectories, extra Git tags, or orphan branches.

## Capabilities

### New Capabilities

- none: skip_specs repo governance/tooling change; no product runtime behavior or `openspec/specs/` capability changes.

### Modified Capabilities

- none: `skip_specs: true`; pure repo-side backlog archive lifecycle tooling, gates, and probes.

## Impact

- Owner files: `tools/backlog/archive-ledger.ts`, `tools/backlog/gc.ts`, `tools/backlog/new.ts`, `tools/lib/cli-flags.ts`, `probes/analyze/backlog-history.ts`, `probes/analyze/escape-rate.ts`, `probes/analyze/backlog.ts`, `checks/gates/docs-links.ts`, `checks/gates/surface.ts`, `checks/gates/research.ts`, `checks/gates/openspec.ts`, `_backlog/_archive/AGENTS.md`, `_backlog/_archive/ledger.json`, `_backlog/_archive/escape-stats.json`, `_backlog/_archive/README.md`, `_backlog/_archive/research/README.md`, `_backlog/research/README.md`, `_backlog/AGENTS.md`, `_backlog/README.md`, `_backlog/bugs/README.md`, `tools/README.md`, `probes/README.md`, `probes/analyze/README.md`, `tests/checks/README.md`, `docs/engineering/repo-hygiene.md`, `openspec/triggers.md`, `package.json`, `openspec/changes/archive/STATUS.md`, `tests/checks/backlog/backlog-gc.test.ts`, `tests/checks/analyze/backlog-history.test.ts`, `tests/checks/analyze/escape-rate.test.ts`, `tests/checks/gates/surface.test.ts`.
- Compatibility: Shallow clones (`--depth=1`) run `pnpm verify`, `pnpm test`, `pnpm backlog:new`, and `pnpm probe:escape-rate` without deep Git history; only `pnpm backlog:history` invokes `git show` on demand. Absent ledger stays valid in isolated test temp roots.
- Acceptance: `2026-12-13-backlog-archive-metabolism` AC1–AC6; `pnpm verify --strict-warnings`, `pnpm test:checks`, `pnpm test:docs`, `pnpm test:spec`, `pnpm lint`, `pnpm typecheck`, and `pnpm openspec:check` all green.

## Decomposition

- source_issue: `2026-12-13-backlog-archive-metabolism`
- change_count: 1
- this_change: backlog-archive-metabolism
- carried_issues: none
- why_this_many: Machine-readable ledger schema, monotonic bug ID watermark, 5 gate/probe readers, fail-closed GC, L2 history probe, and initial pool-by-pool cutover share one contract (`_backlog/_archive/ledger.json`) and cannot be landed or verified piecemeal.
- not_split_because: Follows R-049 (never split one contract by file or layer); ordered across Slices 1–3 inside one atomic governance change.
- landing_order: 1) backlog-archive-metabolism (Slice 1 ledger + 5 readers -> Slice 2 GC + history probe + capacity advisory -> Slice 3 initial cutover + docs sync)

## Change Focus

- primary owner: `tools/backlog/archive-ledger.ts`, `tools/backlog/gc.ts`, `probes/analyze/backlog-history.ts`, `checks/gates/surface.ts`, `checks/gates/docs-links.ts`, `probes/analyze/escape-rate.ts`
- seam: gate
- bounded question: Can `_backlog/_archive/` shrink to a bounded L0 hot window (`<= 250` tracked files) backed by an $O(1)$ L1 `ledger.json` and L2 Git object history without relaxing monotonic bug IDs, `docs-links` integrity, `surface` `--strict-warnings`, or exact `escape-rate` metrics?
- adjacent contracts: `_backlog/AGENTS.md` (55 non-empty line budget), `checks/gates/research.ts` (`indexedThreads` + shelf taxonomy), `tests/contracts/doc-contract.spec.ts` (no `_backlog/_archive/` cites in `docs/**`), `docs/engineering/surfaces.md` (judge/show/operate separation), `openspec/triggers.md` (`T-033`)
- evidence seam: `tests/checks/backlog/backlog-gc.test.ts`, `tests/checks/analyze/backlog-history.test.ts`, `tests/checks/analyze/escape-rate.test.ts`, `tests/checks/gates/surface.test.ts`, pre/post-GC `pnpm probe:escape-rate -- --json` byte-for-byte comparison, `pnpm verify --strict-warnings`
- not in scope: `openspec/changes/archive/` metabolism (`2026-12-13-openspec-archive-metabolism`), `packages/bizsim-pack/**`, `vendor/dsh/`
- triggered policies: `openspec/policies/simple-reliable-control.md`, `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface (repo-side non-authoritative `_backlog` governance/tooling/gate alignment; independent review via `subagent` satisfies `seam: gate` / `checks/gates/` rule)

## Routing

- class: contract
- single home: `openspec/changes/backlog-archive-metabolism/` and `tools/backlog/archive-ledger.ts`
- discovery entry: `_backlog/AGENTS.md` (`Commands` + `Archive and pointers`), `tools/README.md`, `probes/analyze/README.md`
- earliest capture layer: `tests/checks/backlog/backlog-gc.test.ts`, `tests/checks/analyze/backlog-history.test.ts`, `tests/checks/analyze/escape-rate.test.ts`, `tests/checks/gates/surface.test.ts` (`checks` lane)
