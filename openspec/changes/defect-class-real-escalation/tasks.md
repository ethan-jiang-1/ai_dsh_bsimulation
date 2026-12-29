# Tasks

## 1. RED tests first & migration

- [x] 1.1 Migrate all 7 unique tests from the retiring round8-defect-class-truth suite verbatim into `tests/checks/analyze/defect-class.test.ts` and add AC4 escalation tests (round-2 `input-space-matrix` pass, round-3 `input-space-matrix` fail, round-3 `single-owner` owner source pass, round-3 `single-owner` `tests/`/`docs/` fail, round-3 `differential-oracle`/`pbt`/`fault-matrix` non-test fail, round-3 `mutant` runner pass & doc fail).
- [x] 1.2 Run `tests/checks/analyze/defect-class.test.ts` against unmodified `tools/backlog/defect-class.ts` and record exact RED failure output.

## 2. Implementation & docs

- [x] 2.1 Implement `TEST_ASSET_RE`, `OWNER_SOURCE_ASSET_RE`, `ROUND3_ESCALATIONS`, round-2 `input-space-matrix` cap, and `single-owner`/`mutant`/test-level asset checks in `tools/backlog/defect-class.ts`.
- [x] 2.2 Update `openspec/methods/bug-fix.md` (<= 260 non-empty lines), `_backlog/AGENTS.md` (<= 55 non-empty lines), `tools/backlog/templates/bug.md`, and `docs/engineering/dev-loop.md` (3 fast-cadence lessons).
- [x] 2.3 Delete the retired round8-defect-class-truth test file, remove it from `checks/gates/hygiene.ts` (`ROUND_TEST_ALLOWLIST`), update `tests/checks/README.md`, clean inline backticks in Issue 1, and tick AC1–AC6.

## 3. Verification, review & closeout

- [x] 3.1 Verify doc line budgets, run targeted vitest suites + `env -u CI pnpm verify:fast`, generate `--review-packet`, and complete dual-axis fresh-context subagent review.
- [x] 3.2 Run single `env -u CI pnpm verify:closeout` (`checks` profile: `verify:fast` + `test:checks` + `test:docs`) and archive closing Issue 1.

## Delivery Record

- 外部行为: `tools/backlog/defect-class.ts` 将 `input-space-matrix` 封顶在第 2 轮，并要求 `single-owner` 指向真实源码 owner 文件；`bug-fix.md` 与 `_backlog/AGENTS.md` 固化实测失败准入门；`dev-loop.md` 内化 3 条本地提速与依赖解析经验；原 round8-defect-class-truth 迁入 `defect-class.test.ts` 后退役。
- 影响面: `tools/backlog/defect-class.ts`, `tools/backlog/templates/bug.md`, `openspec/methods/bug-fix.md`, `_backlog/AGENTS.md`, `docs/engineering/dev-loop.md`, `checks/gates/hygiene.ts`, `tests/checks/analyze/defect-class.test.ts`, `tests/checks/analyze/round8-defect-class-truth.test.ts`, `tests/checks/README.md`, `_backlog/issues/2026-12-29-round4-dev-yaml-and-real-escalation.md`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: pseudo-escalation loophole / rule drift / doc budget overflow
- 选层理由: 改动面为 L0 backlog 门禁工具与治理文档，最小真实可观察层是 `tests/checks/analyze/defect-class.test.ts` + `checks` closeout 档位（`verify:fast` + `test:checks` + `test:docs`）。
- 台阶: n/a
- 实际跑了什么: `doc line budgets (_backlog/AGENTS.md: 53/55, openspec/methods/bug-fix.md: 190/260); targeted vitest (defect-class, repo-gates, doc-contract, openspec-flow, archive-change: 5 files, 219 passed); env -u CI pnpm verify:closeout (checks profile: verify:fast + test:checks + test:docs)`
- 证据坐标: `tests/checks/analyze/defect-class.test.ts`, `checks/gates/hygiene.ts`, `openspec/methods/bug-fix.md`, `_backlog/AGENTS.md`, `docs/engineering/dev-loop.md`, `env -u CI pnpm verify:closeout`
- 先红检查: `env -u CI pnpm exec vitest run --config vitest.config.ts --project node tests/checks/analyze/defect-class.test.ts` failed RED on unmodified `tools/backlog/defect-class.ts` (`AssertionError: expected '' to match /input-space-matrix.*capped at round 2/i` at `defect-class.test.ts:693`)
- 未执行的检查: `none`
- 删除项: deleted `tests/checks/analyze/round8-defect-class-truth.test.ts` (181L; removed from `ROUND_TEST_ALLOWLIST`) and removed the loophole allowing `input-space-matrix` at round 3+ or `single-owner` pointing at test-only files

## Deviation Register

- `docs/engineering/dev-loop.md`: owner-approved internalization of 3 Change 1 fast-cadence/hygiene lessons (`env -u CI` + `BSIM_TEST_WORKERS=2`, review before single `verify:closeout`, `createRequire(package.json)` instead of `.pnpm` version-prefix scanning).
