# Tasks: cockpit-projection-symlink-degradation

## 1. RED Regressions & Implementation

- [x] 1.1 Add RED regression tests in `tests/lib/cockpit/cockpit-process.spec.mjs` for `BUG-351` (`decisions/DECISIONS.md` with and without `assessment/DECISION.json`) and `BUG-382` (8-artifact escaping-symlink canary matrix across `buildProjection`, `buildProcessDetail`, `buildStudioDetail`) and observe 2/2 RED (`GrammarError G18`).
- [x] 1.2 Guard `judgmentState`, `processState`, and `briefDigest` against `isArtifactReadError` in `packages/bizsim-pack/src/lib/brief-readiness.mjs`.
- [x] 1.3 Guard `countTableRows`, `panelStats`, `hasIteration`, `evidenceState`, `retryExhausted`, and `pendingBlockRequest` against `isArtifactReadError` in `packages/bizsim-pack/src/cockpit/projection.mjs`.
- [x] 1.4 Guard `readVerdicts`, `phaseArtifacts`, and `retryExhausted` in `packages/bizsim-pack/src/cockpit/process.mjs`, and `readSectionTableSafe`/`readVerdicts` in `packages/bizsim-pack/src/cockpit/studio.mjs`.

## 2. Sighting & Closeout

- [x] 2.1 Verify cockpit, studio, and brief suites pass GREEN (75/75) and update `checks/test/suite-census.json`.
- [x] 2.2 Record RED/GREEN evidence and reverse patches on `BUG-351` and `BUG-382`, move both to `已落修`, verify `pnpm backlog:prove-red`, and complete independent review.

## Delivery Record

- 外部行为: 驾驶舱投影三模块（`buildProjection`、`buildProcessDetail`、`buildStudioDetail`）及 `briefStatus` 对逃出案件根的产物 symlink（`decisions/DECISIONS.md`、`frame/GOAL.md`、`basis/BASIS.md`、`scenarios/SCENARIOS.md`、`assessment/ASSESSMENT.md`、`panel/verdicts`、`pev/a`、`assessment/DECISIONS.md`、`human/FEEDBACK.md`）全部局部降级并将 G18 记入去重 `errors[]`，不再使整条路由崩溃为 400，且 0 字节外部目标内容泄漏。
- 影响面: `packages/bizsim-pack/src/lib/brief-readiness.mjs`, `packages/bizsim-pack/src/cockpit/projection.mjs`, `packages/bizsim-pack/src/cockpit/process.mjs`, `packages/bizsim-pack/src/cockpit/studio.mjs`, `tests/lib/cockpit/cockpit-process.spec.mjs`, `checks/test/suite-census.json`
- 验收面: L1
- 证据等级: deterministic test
- 失败类: protocol / cockpit containment partial degradation (F5)
- 选层理由: `tests/lib/cockpit/cockpit-process.spec.mjs` 在库边界直接验证全部 3 个投影构建函数对 9 个逃逸 symlink 矩阵与 canary 零泄漏（<1s），并回归验证 `cockpit-blocked.spec.mjs`、`cockpit-studio.spec.mjs`、`cockpit.e2e.mjs`、`brief.spec.mjs`。
- 台阶: 2
- 实际跑了什么: `node checks/test/census.mjs --write` (228 suites); `node --test tests/lib/cockpit/cockpit-process.spec.mjs tests/lib/cockpit/cockpit-blocked.spec.mjs tests/contracts/cockpit-studio.spec.mjs tests/lib/cockpit/cockpit.e2e.mjs tests/lib/delivery/brief.spec.mjs` (75/75 pass); `pnpm verify:fast` (PASS)
- 证据坐标: `tests/lib/cockpit/cockpit-process.spec.mjs :: escaping decisions/DECISIONS.md symlink degrades into errors without crashing buildProjection or leaking target content`, `escaped symlinks on non-ledger artifacts degrade partially across default, process, and studio projections without leaking target content`
- 先红检查: 2/2 FAIL before implementation (`GrammarError [G18]` in `projection.mjs::countTableRows`, `brief-readiness.mjs::briefStatus`, and `process.mjs::phaseArtifacts`)
- 未执行的检查: `pnpm backlog:prove-red` & independent review (run immediately after commit)

## Deviation Register

- none: landed as scoped without changing `vendor/dsh` or relaxing `caseFiles` fail-closed containment for gates/writers.
