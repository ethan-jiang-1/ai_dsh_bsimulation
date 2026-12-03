# Design

## Context

- Deterministic software/governance plane only (zero changes to `vendor/dsh/`, model prompts, or protected case-state semantics).
- Git history showed three repo-health baselines drifting out of sync between `11-29` (`1eb3be34` coverage) and `12-03` (`221ba18c` HEAD, `187` commits ahead of `origin`) because `pre-commit` skips pack gates, `openspec:archive` checks only `openspec` + `doc-maps`, and `pre-push` ran `pnpm test` (without `--coverage`) rather than `pnpm test:coverage`.

## Goals / Non-Goals

- Goals:
  - Restore 0-error, 0-warning `pnpm verify`, full `pnpm test:coverage` + `pnpm posttest:coverage` without loosening `coverage-baseline.json`, and synced `artifact-manifest` / `mutants/baseline`.
  - Anchor preventive checks at the real settlement boundaries (`verify --strict-warnings`, `pre-push` using `test:coverage`, `archive-change` checking `hygiene`/`terms`/`ledger-routing` + pack-settlement guidance) without slowing down inner-loop `pre-commit`.
- Non-Goals:
  - Do not run `pnpm pack` or `pnpm test:coverage` on every draft commit in `pre-commit`.
  - Do not import `checks/gates/index.mjs` or `checks/verify/` inside `tools/openspec/` (respect `tests/checks/gates/dependency-direction.test.mjs`).

## Decisions

- Keep `verify` backward-compatible by default for `--skip-pack` commits while always printing explicit warning counts (`PASS (N gates, K warning(s)...)`) and enforcing `--strict-warnings` (`VERIFY_STRICT_WARNINGS=1`) in `pre-push` and CI.
- Upgrade `tools/dev/hooks/pre-push` from `pnpm test` to `pnpm test:coverage` so local pushes exercise the exact same single-pass coverage + `posttest:coverage` dual-scope floor as CI.
- In `tools/openspec/archive-change.mjs`, wire narrow gate functions (`checkHygiene`, `checkTerms`, `checkLedgerRouting`) via an injectable `structureFn` (so fixture `tempRoot()` unit tests remain clean) and emit an explicit settlement notice whenever `diffFiles` touches shipped `packages/bizsim-pack/**` files.
- Remove unreachable `emptyCase` helper + dead guards in `packages/bizsim-pack/src/cockpit/cases.mjs` (already pre-filtered by `readWorkspace`'s `.filter(isRunDir)`) rather than relaxing `coverage-baseline.json`.

## Alternatives

- Blocking `pre-commit` with `export-dist` and full `test:coverage`: rejected because `export-dist` refuses dirty trees (`commit` chicken-and-egg) and would add minutes to every WIP commit.
- Keeping dead `emptyCase` and raising `maxUncovered` in `coverage-baseline.json`: rejected because `baseline-guard` explicitly forbids loosening baselines and dead code misleads maintainers.

## Risks / Trade-offs

- Adding `--strict-warnings` to `pre-push` means pushes will pause if someone introduces a new warning (e.g., `decisions.md` > 15,360B or stale `hygiene`); this is intentional to prevent yellow debt accumulation.
- `tools/openspec/archive-change.mjs` settlement check reminds rather than hard-blocks on `export-dist` during archive because `export-dist` requires a clean git tree (achieved only after the archive commit lands).

## Migration Plan

- none (existing runs, profiles, and main specs are unchanged; one clean baseline refresh via `export-dist` and `test:mutants --record-baseline`).
