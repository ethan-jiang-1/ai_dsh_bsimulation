# Tasks

## 1. Remaining F1/F3/F4 family oracle seeds

- [x] 1.1 Export `judge` from `probes/e2e/consistency.mjs`, commit `tests/fixtures/consistency-known-bad/runs/{case-clean,case-superseded,case-bad}`, and verify `failing === 1` in `consistency-oracle.spec.mjs` and `cockpit.e2e.mjs`.
- [x] 1.2 Add deterministic `fs.readSync` byte-count scaling test (`N=10` vs `N=100` large valid zstd logs) in `tests/lib/evidence/session-log-cost.spec.mjs`.
- [x] 1.3 Add EN↔ZH + currency-label metamorphic multi-gate pair in `tests/lib/gates/bilingual-gates.spec.mjs`.
- [x] 1.4 Run `pnpm test:census` and verify all affected suites + `pnpm openspec:check` + `pnpm verify:fast`.

## 2. Sighting & Review

- [x] 2.1 Real entry: `node probes/e2e/consistency.mjs --workspace tests/fixtures/consistency-known-bad --json` outputs `failing: 1` and exits `1`.
- [x] 2.2 Falsifier: deleting `case-bad` flips `consistency-oracle.spec.mjs` and `cockpit.e2e.mjs` red.

## Delivery Record

- 外部行为: test/probe-only (`skip_specs: true`); no product runtime behavior changed
- 影响面: `probes/e2e/consistency.mjs`, `tests/README.md`, `tests/lib/cockpit/consistency-oracle.spec.mjs`, `tests/lib/cockpit/cockpit.e2e.mjs`, `tests/lib/evidence/session-log-cost.spec.mjs`, `tests/lib/gates/bilingual-gates.spec.mjs`, `checks/test/suite-census.json`, `tests/fixtures/consistency-known-bad/runs/case-bad/RUN_RECORD.md`, `tests/fixtures/consistency-known-bad/runs/case-bad/state.json`, `tests/fixtures/consistency-known-bad/runs/case-clean/CURRENT.md`, `tests/fixtures/consistency-known-bad/runs/case-clean/decisions/DECISIONS.md`, `tests/fixtures/consistency-known-bad/runs/case-clean/frame/GOAL.md`, `tests/fixtures/consistency-known-bad/runs/case-clean/input/BP.md`, `tests/fixtures/consistency-known-bad/runs/case-clean/RUN_RECORD.md`, `tests/fixtures/consistency-known-bad/runs/case-clean/state.json`, `tests/fixtures/consistency-known-bad/runs/case-superseded/CURRENT.md`, `tests/fixtures/consistency-known-bad/runs/case-superseded/decisions/DECISIONS.md`, `tests/fixtures/consistency-known-bad/runs/case-superseded/frame/GOAL.md`, `tests/fixtures/consistency-known-bad/runs/case-superseded/input/BP.md`, `tests/fixtures/consistency-known-bad/runs/case-superseded/RUN_RECORD.md`, `tests/fixtures/consistency-known-bad/runs/case-superseded/state.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: test blindspot / probe vacuity / unbounded read regression
- 选层理由: `consistency-oracle.spec.mjs`, `session-log-cost.spec.mjs`, and `bilingual-gates.spec.mjs` run in-process in milliseconds, while `cockpit.e2e.mjs` verifies the real `probes/e2e/consistency.mjs` CLI exit code.
- 台阶: 2
- 实际跑了什么: `pnpm test:census` (230 suites); `pnpm test:spec` (995/995 pass); `node --test tests/lib/cockpit/cockpit.e2e.mjs tests/checks/test/suite-discovery.test.mjs`; `node probes/e2e/consistency.mjs --workspace tests/fixtures/consistency-known-bad --json` (failing=1, exit=1); falsifier removing `case-bad` -> `consistency-oracle.spec.mjs` exit=1, restored -> exit=0; `pnpm openspec:check`; `pnpm verify:fast`.
- 证据坐标: `tests/fixtures/consistency-known-bad/runs/case-bad/state.json`; `tests/lib/cockpit/consistency-oracle.spec.mjs`; `tests/lib/cockpit/cockpit.e2e.mjs`; `tests/lib/evidence/session-log-cost.spec.mjs`; `tests/lib/gates/bilingual-gates.spec.mjs`
- 先红检查: `none: pilot test assets (no product code fix)`
- 未执行的检查: full `pnpm test` across remaining `.e2e.mjs`/`.entry.mjs`/`.test.mjs` suites (deferred until `defect-family-ledger` 3/3 closes the loop) and `pnpm verify` (`pack-install` clean install test)

## Deviation Register

- none
