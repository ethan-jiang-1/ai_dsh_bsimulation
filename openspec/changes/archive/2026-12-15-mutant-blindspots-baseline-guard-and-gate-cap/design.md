# Design

## Context

- Checked rejected: `R-030`, `R-048`, `R-049`, `R-052`, `R-053` in `openspec/rejected/repo.md` and `R-046` in `openspec/rejected/cockpit.md` (`CHARTER.md` §§4, 11, 14, 15).
- Deterministic software plane only: shipped runtime files under `packages/bizsim-pack/src/` are frozen for this maintenance change (`skip_specs: true`).

## Goals / Non-Goals

- **Goals**:
  - Close high-risk `0-mutant` blindspots (`egress.ts`, `role-guard.ts`, `typed-tools.ts`, `retry-breaker.ts`, `state.ts`, `ledger.ts`) using strictly public-seam test suites (`seamProofErrors` clean) and re-record `checks/mutants/baseline.json` (`total >= 78`, `killed === total`, `survivors: []`).
  - Add opt-in `--files` and `--changed-since` selection flags to `checks/mutants/run.ts` (explicitly blocked with `--record-baseline`) without altering `tools/dev/pre-push.ts`.
  - Add `checks/quality/lint-ruleset.baseline.json` monotonic git-base comparison and non-waivable static guard against resurrecting the retired `no-unknown-casts.baseline.json` file in `checks/quality/baseline-guard.ts`.
  - Freeze `GATE_LIST.length <= 32` while explicitly asserting retention of `node-next-types` and `export-jsdoc`.
  - Add boundary/error-path tests for `ledger.ts`, `state.ts`, `case-ops.ts`, `role-guard.ts`, `case-anchor.ts`, `retry-breaker.ts`, ratchet down `checks/quality/coverage-baseline.json` total `maxUncovered`, and document `makePluginCtx` freeze + guard updates in `docs/engineering/testing.md`.
- **Non-Goals**:
  - No edits to `packages/bizsim-pack/src/`, `scripts/`, `presets/`, `scaffold/`, or `vendor/dsh/`.
  - No removal or downgrade of `node-next-types` or `export-jsdoc`.
  - No coupling of `checks/mutants/run.ts` `cleanTree()` into daily `pre-push.ts` (`R-053`).

## Decisions

1. **Public-seam mutant selection (`R-052`, `seamProofErrors`)**: Every new mutant targets observable CLI, host Cordis service/guard, or artifact gate behavior through existing `.spec.ts` / `.e2e.ts` / `.test.ts` suites outside internal helper directories.
2. **Opt-in `--files` & `--changed-since` CLI flags**: Implemented as pure, injectable selection functions (`selectMutants` / `defaultChangedFilesSince`) with fail-closed conflict checks (`--only` / `--files` / `--changed-since` mutually exclusive, all refused alongside `--record-baseline` exit 2). `--changed-since` matching zero mutated files exits 0 cleanly with an informational line instead of erroring on unrelated doc/test diffs, whereas `--files` matching zero mutants fails closed (exit 2) to catch typos.
3. **Rule-level monotonic `lint-ruleset.baseline.json` diff + non-waivable retired ledger check**: `baseline-guard.ts` parses `format: 1` `overrides` arrays from git base and working tree, comparing overrides and per-rule severity (`error > warn > off`) monotonically (allowing additions and tightening, rejecting deletions and downgrades with `RELAX_HINT`). Presence of the retired `no-unknown-casts.baseline.json` file under `checks/quality/` fails statically even before delta comparison so no `BSIM_ALLOW_BASELINE_RELAX` waiver can silently resurrect zero-debt baselines.
4. **Gate ceiling freeze (`<= 32`) instead of tearing out fast parallel gates**: Telemetry showed `verify:fast` completes in ~3.4s with `node-next-types` and `export-jsdoc` overlapped concurrently; capping `GATE_LIST.length <= 32` blocks future meta-gate bloat without regressing type/doc safety.

## Alternatives

- Removing `export-jsdoc` and downgrading `node-next-types`: rejected in issue second-pass review because concurrent overlap keeps wall-clock cost negligible while preserving package publication integrity.
- Running `--changed-since` automatically inside `tools/dev/pre-push.ts`: rejected under `R-053` because `cleanTree()` blocks uncommitted worktrees during routine pushes.
- Heuristic diff-deletion limits for anti-gaming: rejected because they cause false positives on valid test refactoring; rule-level monotonic `lint-ruleset` + mutant/coverage ratchets enforce real guard strength deterministically.
- Promote to openspec/rejected/: no (local quality-floor implementation detail; existing `R-052`/`R-053` already capture the underlying governance invariants)

## Risks / Trade-offs

- **Git worktree pool (`--record-baseline`)**: `checks/mutants/run.ts` executes mutants against `HEAD` inside detached worktrees and requires `cleanTree([])`. Phase 4 therefore lands code/tests/coverage-baseline in a clean checkpoint commit first, then runs `pnpm test:mutants -- --record-baseline`, commits `checks/mutants/baseline.json` (plus archive closeout), and re-runs full verification.
- **Unkillable mutant risk under `src/` freeze**: Each candidate mutant (`M63..M80`) must be confirmed killable via tests alone without changing shipped `src/`.

## Migration Plan

none
