# Proposal: openspec-archive-metabolism

## Why

`@fission-ai/openspec` treats `openspec/changes/archive/` as append-only, so in 53 days it has grown to **557 archived change directories / 2,649 tracked files** (`7.03 MB` logical / `13 MB` on disk, over half of repo `git ls-files`), while `openspec/changes/archive/STATUS.md` swelled to `126 KiB` (`92.8%` from `## Process-only archive`) and `openspec/changes/archive/INDEX.md` grew to `167 KiB`. Meanwhile, `407/557` (`~73%`) changes were archived within the last 30 days, so a naive age cutoff cannot cap working-tree footprint, while naive deletion would break upstream OpenSpec CLI compatibility, `archive-status` banner/link audits, `resolveChange` / `changeFacts`, `removedRequirementErrors` (`35` `REMOVED` + `7` `RENAMED FROM` clauses across `8` capabilities), `surface` `--strict-warnings`, and duplicate change-name collision checks (`#2277`).

## 可观察断言

- 入口: `pnpm openspec:gc`, `pnpm openspec:history <id>`, `pnpm openspec:index`, `pnpm openspec:new`, `pnpm openspec:archive`, `./node_modules/.bin/openspec validate --all --strict`, `./node_modules/.bin/openspec validate --archived`, `./node_modules/.bin/openspec list --archived --json`, and `pnpm verify --strict-warnings`
- 看到: `openspec/changes/archive/` stays a real non-symlink directory bounded to the newest `50` archived changes (`<= 300` tracked files), `STATUS.md` drops to `<= 15 KiB` without `## Process-only archive`, `INDEX.md` (`<= 30 KiB`) covers the hot window plus `## Sealed epochs`, and `openspec/changes/archive/ledger.json` holds `epochs[]` (`parentSha`), `retiredRequirements`, `coveredRedirects`, and `prunedChanges` while upstream `openspec validate --archived` and `openspec list --archived --json` treat top-level `.md`/`.json` files cleanly and normal gates stay `--depth=1` shallow-clone independent.
- 反例: Making `openspec/changes/archive` a symlink, adding `_cold/` or `YYYY-MM/` subdirs, shrinking or deleting committed `ledger.json`, resurrecting a `retiredRequirements` entry in main specs, creating/archiving a name colliding with `prunedChanges`, or breaking `STATUS.md` / `surface` / GC fail-closed guards all fail deterministically (`tests/checks/openspec/openspec-gc.test.ts`, `status-audit.test.ts`, `surface.test.ts`).

## What Changes

- Add `tools/openspec/archive-ledger.ts`: schema v1 `openspec/changes/archive/ledger.json` parser, compact single-line-per-entry serializer, shared `extractRetiredRequirementsFromChange`, `lookupPrunedChange` / `findPrunedChangeCollision`, symlink (`#2052`) & non-change bucket subdir refusal, `HEAD` deletion guard, monotonic `prunedChanges`/`epochs`/`retiredRequirements` anti-regression guard (`openspecArchiveLedgerErrors`), and directory capacity counter (`OPENSPEC_CAPACITY_WARN_DIRS = 100`).
- Decouple the 6 custom repository seams and slim `STATUS.md`:
  - `checks/gates/archive-status.ts` + slim `openspec/changes/archive/STATUS.md` (remove `## Process-only archive` ~120 KiB, validate `dirSet ∪ ledgerSet`, restrict on-disk `proposal.md` banner check to hot window while keeping all 11 `Load-bearing history` entries discoverable);
  - `checks/gates/lib.ts` (`resolveChange` ledger fallback) & `tools/backlog/card.ts` (`extractChangeDirFacts` + `changeFacts` ledger fallback);
  - `checks/gates/openspec.ts` (`removedRequirementErrors` union over `ledger#retiredRequirements ∪ hot specs/**`, `openspecArchiveLedgerErrors`, and `> 100` dir capacity soft warning);
  - `tools/openspec/archive-index.ts` (hot-window table + generated `## Sealed epochs` section);
  - `checks/gates/surface.ts` (`ARCHIVE_LEDGER_PATHS` OpenSpec ledger redirect union);
  - `tools/openspec/new-change.ts` & `tools/openspec/archive-change.ts` (`#2277` collision refusal against `prunedChanges`);
  - `openspec/methods/bug-fix.md` (decouple the final 2 relative links into archived proposals).
- Add fail-closed `tools/openspec/gc.ts` (`pnpm openspec:gc`, default `--dry-run`, `--apply`, `--keep 50`, `--release-tag`) enforcing all 5 fail-closed guards before `git rm -r` and `INDEX.md` regeneration, plus read-only `probes/analyze/openspec-history.ts` (`pnpm openspec:history <id> [--file <rel>] [--list] [--json]`).
- Run initial cutover to converge `openspec/changes/archive/` to `50` hot directories (`<= 300` files), add `<= 400 B` `[外置]` context note in `openspec/config.yaml` (keeping double-quoted `#1984` YAML safety), sync `openspec/AGENTS.md` (`<= 60` non-empty lines), `openspec/changes/archive/README.md`, `tools/README.md`, `probes/analyze/README.md`, `tests/checks/README.md`, `docs/engineering/surfaces.md`, and mark `T-033` resolved in `openspec/triggers.md`, then verify upstream `openspec validate --archived` & `openspec list --archived --json`.
- 明确不做：Do not edit `vendor/dsh/`, `packages/bizsim-pack/**`, `openspec/specs/`, `openspec/schemas/`, or `CAPABILITIES.md`; do not add non-`x-` keys to `.openspec.yaml`, `v2.3.0+ lifecycle:` keys to `config.yaml`, `_cold/`/`YYYY-MM/` subdirs under `archive/`, symlinks on `archive/`, extra Git tags, or orphan branches; do not modify `_backlog/_archive/` ledger semantics landed in `471351e8`.

## Capabilities

### New Capabilities

- none: `skip_specs: true` repo-side OpenSpec archive lifecycle, gates, and tooling governance change; no product runtime behavior or `openspec/specs/` change.

### Modified Capabilities

- none: `skip_specs: true`; pure repo maintenance tooling, probes, gates, and OpenSpec archive organization.

## Impact

- Owner files: `tools/openspec/archive-ledger.ts`, `tools/openspec/gc.ts`, `tools/openspec/archive-index.ts`, `tools/openspec/new-change.ts`, `tools/openspec/archive-change.ts`, `tools/backlog/card.ts`, `probes/analyze/openspec-history.ts`, `checks/gates/archive-status.ts`, `checks/gates/lib.ts`, `checks/gates/openspec.ts`, `checks/gates/surface.ts`, `openspec/changes/archive/ledger.json`, `openspec/changes/archive/STATUS.md`, `openspec/changes/archive/INDEX.md`, `openspec/changes/archive/README.md`, `openspec/methods/bug-fix.md`, `openspec/config.yaml`, `openspec/AGENTS.md`, `openspec/triggers.md`, `docs/engineering/surfaces.md`, `tools/README.md`, `probes/analyze/README.md`, `tests/checks/README.md`, `package.json`, `tests/checks/openspec/openspec-gc.test.ts`, `tests/checks/openspec/status-audit.test.ts`, `tests/checks/openspec/archive-index.test.ts`, `tests/checks/analyze/openspec-history.test.ts`, `tests/checks/gates/surface.test.ts`.
- Compatibility: Shallow clones (`--depth=1`) run `openspec validate`, `pnpm verify`, `pnpm test`, `pnpm openspec:check`, `pnpm openspec:new`, and `pnpm openspec:archive` with zero deep Git history dependency; only `pnpm openspec:history` reads `git show` on demand. Works cleanly in isolated temp roots without an archive ledger.
- Acceptance: `2026-12-13-openspec-archive-metabolism` AC1–AC6; upstream `openspec validate --all --strict`, `openspec validate --archived`, and `openspec list --archived --json`; `pnpm openspec:check`, `pnpm verify --strict-warnings`, `pnpm test:checks`, `pnpm test:docs`, `pnpm test:spec`, `pnpm lint`, `pnpm typecheck`, and independent subagent review all PASS.

## Decomposition

- source_issue: `2026-12-13-openspec-archive-metabolism`
- change_count: 1
- this_change: openspec-archive-metabolism
- carried_issues: none
- why_this_many: Machine-readable ledger contract, `STATUS.md` slimming, 6 repo gate/tool decouplings, `#2277` collision guards, fail-closed GC, L2 history lookup, and initial cutover share `openspec/changes/archive/ledger.json` and must land atomically (`R-049`).
- not_split_because: Follows `R-049` (never split one contract by file or layer); ordered sequentially across Slices 1–3 inside one governance change.
- landing_order: 1) openspec-archive-metabolism (Slice 1 ledger + STATUS slimming + 6 decouplings -> Slice 2 GC + history probe + capacity warning -> Slice 3 cutover + docs sync + upstream CLI checks)

## Change Focus

- primary owner: `tools/openspec/archive-ledger.ts`, `tools/openspec/gc.ts`, `probes/analyze/openspec-history.ts`, `checks/gates/archive-status.ts`, `checks/gates/openspec.ts`, `checks/gates/lib.ts`, `tools/openspec/archive-index.ts`, `checks/gates/surface.ts`
- seam: gate
- bounded question: Can `openspec/changes/archive/` be bounded to a `<= 50` directory hot window (`~250` files) and a `~9 KB` `STATUS.md` while keeping 100% `removedRequirementErrors` accuracy, `STATUS.md` / `surface` / `resolveChange` / `changeFacts` invariants, `#2277` collision prevention, and native `@fission-ai/openspec` CLI compatibility without touching `vendor/dsh/` or `openspec/specs/`?
- adjacent contracts: `openspec/AGENTS.md` (60 non-empty line budget), `openspec/config.yaml` (YAML double-quote `#1984` rule + `< 8192` context budget), `openspec/rejected/repo.md` (`R-047`..`R-058`), `docs/engineering/surfaces.md` (judge/show/operate separation), `openspec/triggers.md` (`T-033`)
- evidence seam: `tests/checks/openspec/openspec-gc.test.ts`, `tests/checks/openspec/status-audit.test.ts`, `tests/checks/openspec/archive-index.test.ts`, `tests/checks/analyze/openspec-history.test.ts`, `tests/checks/gates/surface.test.ts`, upstream `openspec validate --archived` & `openspec list --archived --json`, `pnpm verify --strict-warnings`
- not in scope: `_backlog/_archive/` metabolism (`2026-12-13-backlog-archive-metabolism`), `packages/bizsim-pack/**`, `vendor/dsh/`, `openspec/specs/`
- triggered policies: `openspec/policies/simple-reliable-control.md`, `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface (repo-side OpenSpec archive governance, tooling, gates, and probes; `openspec/specs/`, `CHARTER.md`, and `packages/bizsim-pack/` stay untouched; guarded seam `gate` requires independent `subagent` review)

## Routing

- class: contract
- single home: `openspec/changes/openspec-archive-metabolism/` and `tools/openspec/archive-ledger.ts`
- discovery entry: `openspec/AGENTS.md`, `openspec/config.yaml`, `openspec/changes/archive/README.md`, `tools/README.md`, `probes/analyze/README.md`
- earliest capture layer: `tests/checks/openspec/openspec-gc.test.ts`, `tests/checks/openspec/status-audit.test.ts`, `tests/checks/openspec/archive-index.test.ts`, `tests/checks/analyze/openspec-history.test.ts`, `tests/checks/gates/surface.test.ts` (`checks` lane)
