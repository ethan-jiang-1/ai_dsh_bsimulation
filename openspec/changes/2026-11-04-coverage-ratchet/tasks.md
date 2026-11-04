# Tasks

## 1. lcov and gate

- [x] 1.1 `tests/checks/coverage-gate.test.mjs`: baseline pass, an advisory drop,
  a new file below the floor, a stale entry, a product file with no record, a
  total-branch-floor failure, and `--update` — check: the fixtures pass.
- [x] 1.2 `checks/quality/coverage-gate.mjs`: parse lcov, hard-check the new-file
  floor, missing record, stale entry, and total branch floor; report existing
  file drops as advisories — check: the unit fixtures pass.
- [x] 1.3 `checks/verify/coverage.mjs` + `coverage:gate`; `test:coverage` emits
  `lcov.info`; `posttest:coverage` runs the gate — check:
  `pnpm test:coverage` ends with a PASS line.

## 2. Baseline

- [x] 2.1 Run a full coverage pass, then `node checks/verify/coverage.mjs
  --update` — check: 83 product files recorded; the gate passes on the real
  tree.
- [x] 2.2 A product file with no lcov record is treated as 0% and fails —
  check: the unit fixture covers it.

## 3. Branch floor

- [x] 3.1 Branch tests: `adopt` (explicit slug, no positional), `compat`
  (legacy unpinned and unversioned accept), `uninstall` (human report, file
  home), `trace --events` (unlinked session) — check: targeted suites pass.
- [x] 3.2 Node's integer threshold stays 85 (a decimal is truncated); the
  precise 85.5 lives in `checks/quality/coverage-baseline.json` as
  `branchFloor` and is enforced on the lcov total — check: the gate fails a
  fixture at 80% and `pnpm test:coverage` is at or above 85.5.

## 4. Docs and record

- [x] 4.1 `checks/README.md` names the lcov step, the new-file floor, the
  missing-record rule, the advisory per-file comparison, and the total branch
  floor — check: `pnpm verify` (`docs-links`, `terms`).
- [x] 4.2 One `docs/decisions.md` row (D105) records the policy and its limit —
  check: `pnpm verify`.
- [ ] 4.3 Fill the Delivery Record with what actually ran; name unrun checks.

## Delivery Record

- 外部行为: 无产品行为变化；`pnpm test:coverage` 产出 lcov 并在结束时跑
  `coverage:gate`；总分支 floor 85.5 由 gate 执行。
- 影响面: `package.json`（lcov reporter、post 步骤）、
  `checks/quality/coverage-gate.mjs`、`checks/verify/coverage.mjs`、
  `checks/quality/coverage-baseline.json`、`tests/checks/coverage-gate.test.mjs`、
  `tests/checks/coverage-scope.test.mjs`、四个 branch 测试、D105；无产品代码
  行为变化。
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: 完整 coverage：起点 96.61/85.31/97.50；补 branch 测试后
  96.75/85.77/97.50（默认并发），另一次 96.75/85.71；`coverage-gate` 8 条
  fixture 全过；baseline 83 个产品文件；`pnpm test:coverage` 978/978 pass，
  post gate PASS（0 advisory after baseline update）。
- 未执行的检查: 第三次完整 coverage 在最终验收补跑；`pnpm test` 裸跑在最终验收
  补跑。

## Deviation Register

- per-file drop is advisory, not a hard failure: identical runs moved
  `gates/trace.mjs` by 12pp and `gates/structure.mjs` by 6pp. Basis: a hard
  per-file gate would be flaky and get disabled. The hard checks are the
  new-file floor, missing record, and total branch floor. Landing place: this
  change; a test-isolation follow-up is needed before the baseline can become
  hard.
- Node's `--test-coverage-branches=85.5` behaves as 85 (truncated). Basis: a
  measured 85.46 run passed the decimal threshold. The precise 85.5 moved into
  the gate's `branchFloor`; package.json stays at 85.
