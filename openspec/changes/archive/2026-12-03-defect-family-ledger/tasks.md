# Tasks

## 1. Family ledger, template, and hygiene census enforcement

- [x] 1.1 Add `family: none` to `tools/backlog/templates/bug.md` and document `family` in `_backlog/AGENTS.md`.
- [x] 1.2 Add `probes/analyze/defect-families.json` (`BUG-337..BUG-424`), wire `--families` + `families` JSON aggregation into `probes/analyze/escape-rate.mjs`, and document both in `probes/analyze/README.md`.
- [x] 1.3 Wire `censusErrors(root)` into `checks/gates/hygiene.mjs::checkHygiene(root)` and add regression tests in `tests/checks/analyze/escape-rate.test.mjs` and `tests/checks/gates/repo-gates.test.mjs`.
- [x] 1.4 Run `pnpm test:census`, affected checks suites, `pnpm openspec:check`, and `pnpm verify:fast`.

## 2. Sighting & Review

- [x] 2.1 Real entry: `pnpm probe:escape-rate -- --families --now 2026-12-03` reports 9 families covering 88 bugs (`BUG-337..BUG-424`), and `pnpm verify:fast` runs `hygiene` with `censusErrors`.
- [x] 2.2 Falsifier: mutating a test file count or removing `defect-families.json` in temp fixtures turns `checkHygiene` / `escape-rate` tests red immediately.

## Delivery Record

- 外部行为: tooling/hygiene-only (`skip_specs: true`); zero runtime pack behavior changed
- 影响面: `tools/backlog/templates/bug.md`, `probes/analyze/defect-families.json`, `probes/analyze/escape-rate.mjs`, `probes/analyze/README.md`, `checks/gates/hygiene.mjs`, `checks/test/suite-census.json`, `tests/checks/analyze/escape-rate.test.mjs`, `tests/checks/gates/repo-gates.test.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: rule drift / unattributed bug family / suite census drift
- 选层理由: `escape-rate.test.mjs`, `repo-gates.test.mjs`, `backlog-*.test.mjs`, `dependency-direction.test.mjs`, and `suite-discovery.test.mjs` directly cover analyzer parsing, hygiene wiring, template scaffolding, and one-way dependencies in milliseconds, complemented by real CLI execution (`pnpm probe:escape-rate -- --families` + `pnpm verify:fast`).
- 台阶: 2
- 实际跑了什么: `pnpm test:census` (230 suites); `node --import ./checks/test/preload.mjs --test tests/checks/analyze/escape-rate.test.mjs tests/checks/gates/repo-gates.test.mjs tests/checks/backlog/*.test.mjs tests/checks/gates/dependency-direction.test.mjs tests/checks/test/suite-discovery.test.mjs` (97/97 pass); `pnpm test` across all 230 suites / 2122 cases (`spec=107`, `e2e=56`, `entry=1` 100% pass; `checks=66`: 2119/2122 pass, with 3 pre-existing pack/dist cut-baseline drift failures on HEAD in `tests/checks/quality/mutants.test.mjs:106` [6445eaf9], `tests/checks/release/artifact-manifest.test.mjs:64` [da6c411e], and `tests/checks/release/install-literals.test.mjs:112` [da6c411e]); `pnpm probe:escape-rate -- --families --now 2026-12-03` (`mapped=88`); `pnpm openspec:check`; `pnpm verify:fast`.
- 证据坐标: `probes/analyze/defect-families.json`; `probes/analyze/escape-rate.mjs`; `checks/gates/hygiene.mjs`; `tests/checks/analyze/escape-rate.test.mjs`; `tests/checks/gates/repo-gates.test.mjs`
- 先红检查: `none: new tooling/gate wiring verified with dedicated negative assertions in escape-rate.test.mjs and repo-gates.test.mjs`
- 未执行的检查: `pnpm verify` (`pack-artifact`, `pack-install`; skipped alongside pre-existing `da6c411e` dist cut & `6445eaf9` mutant baseline refresh)

## Deviation Register

- none
