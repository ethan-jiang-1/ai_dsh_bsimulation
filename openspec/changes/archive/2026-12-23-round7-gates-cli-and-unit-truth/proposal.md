# Proposal: round7-gates-cli-and-unit-truth

## Why

Round 7 bug hunting (`BUG-1075..BUG-1102`, `BUG-1128..BUG-1129`) identified 30 verified defects (3 P0, 27 P1) across the CLI/profile-patch/workspace boundary, versioned artifact gates, `publish` containment, decision/ledger semantics, digest/brief validation, case export/import modes, and shared formula unit parsing.

## 可观察断言

- 入口: `bsim` CLI (`brief`, `trace`, `research`, `feedback`, `doctor`, `start`, `migrate-case`, `uninstall`) and gate/unit helpers (`runGate`, `publishRun`, `formulaUnitError`, `unitVocabularyError`).
- 看到: malformed/spoofed inputs fail closed with coded errors and non-zero exit codes (JSON errors on stdout under `--json`), legitimate cases and `adopt`/`migrate-case` flows remain accepted, and `bin/bsim` stays executable after `importCase`.
- 反例: reverting any single bug's fix turns its paired test in `tests/cli/round7-cli-truth.e2e.ts` or `tests/lib/gates/round7-gates-and-unit.spec.ts` red.

## What Changes

- Harden `profile-patch.ts` (`BUG-1075..1077`), `workspace.ts` (`BUG-1078`), `runs.ts`/`lifecycle.ts`/`adopt.ts`/`ingest.ts` (`BUG-1079`), `doctor.ts`/`start.ts` (`BUG-1080`, `BUG-1087`, `BUG-1088`), `setup-record.ts` (`BUG-1081`), `migrate.ts` (`BUG-1082`), `args.ts`/`cli-main.ts` (`BUG-1083`), `brief.ts` (`BUG-1084`), `commands/ledger.ts` (`BUG-1085`, `BUG-1091`), and `research.ts` (`BUG-1086`).
- Close versioned-gate legacy bypass (`BUG-1089`), harden `publish` migration-source containment (`BUG-1090`), stop `pendingBlockRequest` spoofing (`BUG-1091`), resolve `d-id` column by header (`BUG-1092`), guard prototype keys (`BUG-1093`), validate `RUN_RECORD.md` schema versions (`BUG-1094`), ignore empty PEV retry dirs (`BUG-1095`), clear candidate-bound H2 after `finalize` (`BUG-1096`), reject draft/stop/TBD settlement rows (`BUG-1097`), canonicalize backticked `SRC-*` in `basisDigest` (`BUG-1098`), preserve `bin/bsim` `0o755` on `importCase` (`BUG-1099`), validate `decisions_recorded` before sync (`BUG-1100`), reject duplicate crux ids and non-array refs (`BUG-1101`), and filter `archivedDecisionLines` to `frame_run confirm` (`BUG-1102`).
- Close residual `calc.runway.v1` / `calc.ltv.v1` unit checks (`BUG-1128`) and reject suffix-scaled currencies, invalid slash denominators, and conflicting periods (`BUG-1129`).
- 明确不做：不修改 `vendor/dsh/`，不改动 `src/client/` 或 `src/cockpit/`（由 Change 4 承担）。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/scripts/bsim/{args,cli-main,profile-patch}.ts`, `packages/bizsim-pack/scripts/bsim/commands/{adopt,brief,doctor,ingest,ledger,lifecycle,migrate,research,runs,start}.ts`, `packages/bizsim-pack/src/lib/{brief-core,brief-readiness,brief-render,case-export,decisions,digest,ledger,publish,setup-record,state,workspace}.ts`, `packages/bizsim-pack/src/lib/gates/{assessment,brief,frame,phase-gates,read-state,sources}.ts`, `packages/bizsim-pack/src/shared/what-if.ts`.
- Compatibility: strictly fail-closed on invalid/spoofed inputs; updates 4 legacy/stale tests that previously asserted buggy behavior (`brief --json` exit 0, `RUN_RECORD`-backed deleted `state.run_schema_version`, and `cash: 'EUR/month'` on `calc.runway.v1`).
- Acceptance: `tests/cli/round7-cli-truth.e2e.ts`, `tests/lib/gates/round7-gates-and-unit.spec.ts`, `pnpm build:pack`, `pnpm test:spec`, `pnpm test:e2e`, `pnpm verify:fast`, and per-card `pnpm backlog:prove-red`.

## Decomposition

- source_issue: `BUG-1075-profile-patch-comments-only-empty-patch`
- change_count: 1
- this_change: none
- carried_issues: `BUG-1076-profile-patch-inline-indent-and-nested-docs-dir`, `BUG-1077-profile-patch-flow-array-and-multiline-row-bypass`, `BUG-1078-workspace-boundary-allows-home-inside-workspace`, `BUG-1079-runs-resolve-workspace-blank-bsim-home-leaks-global`, `BUG-1080-doctor-start-dshargs-flag-exec-confusion`, `BUG-1081-setup-record-invalid-profile-key-crashes-doctor`, `BUG-1082-migrate-case-unrestricted-target-name-and-unlocked-source`, `BUG-1083-cli-allow-flag-like-swallows-inline-flag`, `BUG-1084-brief-json-exits-zero-on-missing-decision`, `BUG-1085-trace-json-empty-stdout-on-error`, `BUG-1086-research-record-weak-url-and-timestamp-validation`, `BUG-1087-doctor-bundle-patch-string-drift`, `BUG-1088-doctor-data-dangling-symlink-reports-missing`, `BUG-1089-versioned-gate-legacy-bypass-on-missing-state-schema`, `BUG-1090-publish-trusts-unverified-migration-json-root`, `BUG-1091-feedback-cli-spoofs-system-clears-pending-block`, `BUG-1092-sources-check-decision-refs-hardcodes-col-zero`, `BUG-1093-prototype-key-bare-bracket-lookup-phase-gates-decisions`, `BUG-1094-record-schema-version-empty-coercion-and-dup-shadow`, `BUG-1095-pev-attempts-empty-iter-masks-duplicate-numeric-fail`, `BUG-1096-disposition-in-force-leaks-validated-h2-after-finalize-switch`, `BUG-1097-assessment-settlement-accepts-draft-stop-reviewer-and-tbd`, `BUG-1098-basis-digest-fails-to-blank-backticked-src-readiness`, `BUG-1099-import-case-strips-executable-mode-on-bin-bsim`, `BUG-1100-write-brief-masks-invalid-decisions-recorded-type`, `BUG-1101-validate-crux-skips-non-array-refs-and-dup-ids`, `BUG-1102-rerun-marks-frame-confirm-pending-on-revise-row`, `BUG-1128-formula-unit-error-residual-runway-ltv-guards`, `BUG-1129-unit-parser-drops-suffix-scale-and-allows-conflicting-periods`
- why_this_many: All 30 cards belong to the deterministic CLI/gates/unit-truth plane with disjoint files from Change 1 (harness), Change 2 (host/HITL), and Change 4 (cockpit/client).
- not_split_because: Keeping the CLI and gate/unit truth fixes in one OpenSpec change minimizes change-orchestration overhead while preserving clean file ownership and independent per-card `prove-red` verification.
- landing_order: 3 of 4 in Round 7 bug-fix wave.

## Change Focus

- primary owner: `packages/bizsim-pack/scripts/bsim/` and `packages/bizsim-pack/src/lib/` / `src/shared/what-if.ts`
- seam: gate
- bounded question: Do every CLI entry, artifact gate, state/publish check, and formula unit parser fail closed on malformed/spoofed inputs while preserving valid case workflows?
- adjacent contracts: `platform/host-boundary`, `run/protocol`, `artifacts/gates`
- evidence seam: `tests/cli/round7-cli-truth.e2e.ts` and `tests/lib/gates/round7-gates-and-unit.spec.ts`
- not in scope: `vendor/dsh/`, `src/cockpit/`, `src/client/`
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/changes/round7-gates-cli-and-unit-truth/`
- discovery entry: `_backlog/bugs/BUG-1075..1102,1128..1129`
- earliest capture layer: in-process unit/gate specs and CLI subprocess/command e2e tests
