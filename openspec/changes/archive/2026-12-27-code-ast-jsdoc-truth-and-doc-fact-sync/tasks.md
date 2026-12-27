# Tasks

## 1. RED — 机械防复发检查与契约测试

- [x] 1.1 在 `checks/gates/static-shapes.ts` 实现并导出 `findStackedJsdocErrors` 与 `findStaleCommentTokenErrors`（接入默认 `prepareStaticShapeRun`，不动 `tscFileArgs`）
- [x] 1.2 在 `tests/checks/gates/static-shapes.test.ts`、`tests/contracts/state-truthful-types.spec.ts`、`tests/contracts/doc-contract.spec.ts` 新增正反标定与故障注入用例，确认在修复存量前为 RED

## 2. GREEN — 存量假注释 / 撒谎类型 / 文档漂移修复与治理内化

- [x] 2.1 归位全仓 12 处堆叠错挂 JSDoc 与 2 处单块错位 JSDoc（含 `egress.ts` 错位 1,260 行）
- [x] 2.2 修实 `packages/bizsim-pack/src/lib/brief-core.ts` 的 `DecisionBrief` JSDoc 与 `adoptionGuardsOpen` 入参类型，删供词并保留全部 `R-030` 运行时校验
- [x] 2.3 清零 9 处静态过期注释/私号/死 `.mjs`/死 `--prune`/工具计数（`typed-tools.ts`, `verify-no-unknown-casts.ts`, `lifecycle.ts`, `dom-replay.ts`, `static-shapes.ts`, `vendor-artifacts.ts`, `decisions.ts`, `pack-id.ts`, `src/README.md`）
- [x] 2.4 对齐 6 处工程/治理文档硬事实漂移并内化长期治理：`openspec/rejected/repo.md`（修 `R-052` + 新增 `R-062`）、`openspec/triggers.md`（`T-034`）、`docs/architecture/run-state.md`、`docs/architecture/roles-and-pev.md`、`docs/engineering/surfaces.md`、`docs/engineering/code-discipline.md`、`docs/engineering/testing.md`

## 3. Sighting & Closeout

- [x] 3.1 实跑定向测试、`pnpm build:pack`、`pnpm verify:closeout` 与 `pnpm test:mutants --changed-since HEAD~1`
- [x] 3.2 Checkpoint commit → `pnpm closeout -- --review-packet` → 独立 `subagent` 审查 → 原子 archive 与 issue `已结`

## Delivery Record

- 外部行为: 无外部产品行为变化；静态 AST 门禁与工程文档对齐现行真实代码，并内化 `R-062` 与 `T-034` 长期治理边界
- 影响面: `_backlog/issues/2026-12-27-code-ast-jsdoc-truth-and-doc-fact-sync.md`, `checks/gates/static-shapes.ts`, `checks/gates/verify-no-unknown-casts.ts`, `checks/release/vendor-artifacts.ts`, `docs/architecture/roles-and-pev.md`, `docs/architecture/run-state.md`, `docs/engineering/code-discipline.md`, `docs/engineering/surfaces.md`, `docs/engineering/testing.md`, `openspec/rejected/repo.md`, `openspec/triggers.md`, `packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts`, `packages/bizsim-pack/src/hitl/egress.ts`, `packages/bizsim-pack/src/host/typed-tools.ts`, `packages/bizsim-pack/src/lib/brief-core.ts`, `packages/bizsim-pack/src/lib/decisions.ts`, `packages/bizsim-pack/src/lib/document.ts`, `packages/bizsim-pack/src/lib/gates/structure.ts`, `packages/bizsim-pack/src/lib/ledger.ts`, `packages/bizsim-pack/src/lib/pack-id.ts`, `packages/bizsim-pack/src/lib/research.ts`, `packages/bizsim-pack/src/lib/state.ts`, `packages/bizsim-pack/src/lib/trace.ts`, `packages/bizsim-pack/src/README.md`, `probes/e2e/dom-replay.ts`, `tests/checks/gates/static-shapes.test.ts`, `tests/checks/gates/surface.test.ts`, `tests/contracts/doc-contract.spec.ts`, `tests/contracts/state-truthful-types.spec.ts`, `tools/backlog/defect-class.ts`, `tools/openspec/delta.ts`, `tools/release/dist-refresh.ts`
- 验收面: L0, L3
- 证据等级: deterministic test, accepted-contract consistency
- 失败类: rule drift / stale JSDoc / lying type / doc-code mismatch
- 选层理由: 纯静态 AST、类型契约与文档一致性检查，在 `static-shapes`（`verify`）、`tests/checks/gates/` 与 `tests/contracts/` 层即可完整捕红，无需拉起浏览器或大模型
- 台阶: n/a
- 实际跑了什么: `pnpm vitest run` 定向 6 文件（155/155 PASS）+ `pnpm build:pack` + `pnpm verify:closeout`（`verify --strict-warnings` 32/32 PASS、`test:spec` 193/1962 PASS、`test:e2e` 77/713 PASS、`test:checks` 125/1075 PASS；report `runtime/reports/verify/2026-12-27T08-52-22-373Z.json`）+ `pnpm test:mutants --changed-since HEAD~1`（22/22 KILLED）+ 独立评审复修 `collectAstCommentRanges` 后重跑 `static-shapes.test.ts` 与 `verify --strict-warnings`
- 证据坐标: `checks/gates/static-shapes.ts`, `tests/checks/gates/static-shapes.test.ts`, `tests/contracts/state-truthful-types.spec.ts`, `tests/contracts/doc-contract.spec.ts`, `openspec/rejected/repo.md#r-062`, `openspec/triggers.md`
- 先红检查: `doc-contract.spec.ts`（`roles-and-pev.md` omits `bizsim_calc`）与 live AST 扫描（STACKED=15 含 3 文件头误报修正前 / 12 真阳，STALE=6）在修复前均报红
- 未执行的检查: none
- 删除项: 删除 `docs/engineering/testing.md` 相邻重复段落、`brief-core.ts` L59 供词注释、`verify-no-unknown-casts.ts` 死 `--prune` 提示、5 处审稿/CI 私号（`reviewer4 finding 5`、`reviewer5`、`run 49026865409`、`run 48720831164`）、`surfaces.md` 过时 `21-gate` 硬编码计数与 14 处错挂/过期 JSDoc 残留
- 归属文件: `_backlog/issues/2026-12-27-code-ast-jsdoc-truth-and-doc-fact-sync.md`, `checks/gates/static-shapes.ts`, `checks/gates/verify-no-unknown-casts.ts`, `checks/release/vendor-artifacts.ts`, `docs/architecture/roles-and-pev.md`, `docs/architecture/run-state.md`, `docs/engineering/code-discipline.md`, `docs/engineering/surfaces.md`, `docs/engineering/testing.md`, `openspec/rejected/repo.md`, `openspec/triggers.md`, `packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts`, `packages/bizsim-pack/src/hitl/egress.ts`, `packages/bizsim-pack/src/host/typed-tools.ts`, `packages/bizsim-pack/src/lib/brief-core.ts`, `packages/bizsim-pack/src/lib/decisions.ts`, `packages/bizsim-pack/src/lib/document.ts`, `packages/bizsim-pack/src/lib/gates/structure.ts`, `packages/bizsim-pack/src/lib/ledger.ts`, `packages/bizsim-pack/src/lib/pack-id.ts`, `packages/bizsim-pack/src/lib/research.ts`, `packages/bizsim-pack/src/lib/state.ts`, `packages/bizsim-pack/src/lib/trace.ts`, `packages/bizsim-pack/src/README.md`, `probes/e2e/dom-replay.ts`, `tests/checks/gates/static-shapes.test.ts`, `tests/checks/gates/surface.test.ts`, `tests/contracts/doc-contract.spec.ts`, `tests/contracts/state-truthful-types.spec.ts`, `tools/backlog/defect-class.ts`, `tools/openspec/delta.ts`, `tools/release/dist-refresh.ts`

## Deviation Register

- none: 按 `2026-12-27-code-ast-jsdoc-truth-and-doc-fact-sync` 范围执行
