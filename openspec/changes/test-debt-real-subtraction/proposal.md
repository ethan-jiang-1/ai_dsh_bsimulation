# Proposal: test-debt-real-subtraction

## Why

After Round 4 Track 1–2 retired 3 of the 31 allowlisted `roundN-*` wave tests, 28 legacy `roundN-*` files remain frozen in `checks/gates/hygiene.ts`, and 6 non-`checks/` V8 coverage/internals/edge-path padding suites (4,034 LOC) remain after V8 coverage was disabled in CI (`R-053`). Completing `Replace, Don't Layer` subtraction retires 17 `roundN-*` files (31 → 11, -64.5%) and all 6 core padding suites after migrating every unique reachable public-seam assertion into its owning domain suite, and institutionalizes `T-028` periodic subtraction in `docs/engineering/dev-loop.md`.

## 可观察断言

- 入口: `checks/gates/hygiene.ts` (`ROUND_TEST_ALLOWLIST`), `docs/engineering/dev-loop.md` (`T-028`), `pnpm verify:fast`, `pnpm test:mutants`
- 看到: `ROUND_TEST_ALLOWLIST` shrinks from 28 to 11 files (`<= 12`, -64.5% from 31); the 6 core non-`checks/` padding suites are deleted after migrating unique public-seam assertions (`tests/` net LOC cut >= 2,000); `docs/engineering/dev-loop.md` defines `T-028` periodic subtraction cadence; `pnpm verify:closeout` and `pnpm test:mutants` pass with zero baseline loosening.
- 反例: Introducing a retired `roundN-*` filename fails `hygieneViolations` (`R-063`); dropping a mutant-killing assertion or loosening `checks/mutants/baseline.json` / `checks/quality/coverage-baseline.json` / `checks/quality/complexity-budget.json` fails `pnpm test:mutants` / `baseline-guard`.

## What Changes

- Migrate unique public-seam assertions from 17 retiring `roundN-*` files (2,411 gross LOC) into their owning domain suites (strictly preserving Vitest `node` vs `client` project assignments), `git rm` all 17 files, and shrink `ROUND_TEST_ALLOWLIST` in `checks/gates/hygiene.ts` from 28 to 11 entries.
- Migrate unique public-seam assertions from the 6 core non-`checks/` coverage/internals/edge-path padding suites (4,034 gross LOC) into their owning domain suites and `git rm` all 6 files (`>= 2,000` LOC net cut).
- Repoint cross-references in `tests/checks/gates/repo-gates.test.ts`, `docs/engineering/testing.md`, `probes/analyze/defect-families.json`, `tests/checks/README.md`, `tests/contracts/README.md`, and `tests/lib/README.md`.
- Add the `T-028` periodic subtraction sweep cadence to `docs/engineering/dev-loop.md`.
- 明确不做：不删除 `tests/helpers/real-react.ts` 的 11 个真 React 套件；不删除保留的 11 个 `roundN-*` 文件（含 `round2-gate-totality.spec.ts` 与 `round2-parser-budgets.e2e.ts`）；不松动 `checks/mutants/baseline.json`、`checks/quality/coverage-baseline.json` 或 `checks/quality/complexity-budget.json`；不修改 `vendor/dsh/` 或 `packages/bizsim-pack/`。

## Capabilities

### New Capabilities

- none: test-debt subtraction & hygiene allowlist shrink

### Modified Capabilities

- none: test-debt subtraction & hygiene allowlist shrink

## Impact

- Owner files: `checks/gates/hygiene.ts`, `docs/engineering/dev-loop.md`, `docs/engineering/testing.md`, `probes/analyze/defect-families.json`, `tests/`
- Compatibility: zero product runtime edits; all 89 mutants in `checks/mutants/run.ts` and all rows in `docs/reference/spec-trace.md` remain intact; all `roundDates` in `defect-families.json` remain unchanged.
- Acceptance: `ROUND_TEST_ALLOWLIST` = 11 entries, `tests/` net LOC cut >= 2,000, `T-028` documented in `dev-loop.md`, dual-axis fresh-context subagent review approved, `verify:closeout` + `test:mutants` green with zero baseline loosening.

## Decomposition

- source_issue: `2026-12-29-round4-governance-and-test-subtraction`
- change_count: 2
- this_change: 2/2
- carried_issues: none
- why_this_many: Gate ceremony trimming (1/2, archived as `2026-12-29-openspec-gate-ceremony-trim`) and test-debt retirement (2/2) touch independent verification surfaces.
- not_split_because: Retiring the 17 `roundN-*` files and 6 core padding suites shares one `Replace, Don't Layer` audit, one cross-reference repoint pass, and one full `verify:closeout` + `test:mutants` verification pass.
- landing_order: 2/2

## Change Focus

- primary owner: `checks/gates/hygiene.ts`
- seam: gate
- bounded question: How can 17 legacy `roundN-*` files and 6 coverage/internals/edge-path padding suites be retired with zero public-seam assertion loss, zero Vitest project flip, and zero baseline loosening?
- adjacent contracts: `checks/mutants/baseline.json`, `checks/quality/coverage-baseline.json`, `checks/quality/complexity-budget.json`, `docs/engineering/testing.md`, `probes/analyze/defect-families.json`, `tests/contracts/doc-structure.spec.ts`, `tests/contracts/checks-layout.spec.ts`
- evidence seam: `tests/checks/gates/repo-gates.test.ts`, `pnpm verify:closeout`, `pnpm test:mutants`
- not in scope: `openspec.ts` trim (1/2, already archived), 11 `real-react.ts` suites, 3 optional `*-edge-paths` files
- triggered policies: none: executes existing R-063 and T-028 subtraction rules

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `checks/gates/hygiene.ts`
- discovery entry: `pnpm verify:fast`
- earliest capture layer: deterministic unit/spec test suites + `pnpm test:mutants`
