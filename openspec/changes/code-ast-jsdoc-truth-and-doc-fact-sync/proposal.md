# Proposal: code-ast-jsdoc-truth-and-doc-fact-sync

## Why

经全仓 805 个 TypeScript 文件 AST 标定与 Plane 3 文档逐行核验，仓库存在一批确定性的结构假注释、撒谎类型与文档硬事实漂移：12 处连续堆叠错挂的 JSDoc、2 处单块错位 JSDoc（含 `egress.ts` 错位 1,260 行）、`brief-core.ts` 虚假 `DecisionBrief` JSDoc 与供词注释、5 处审稿/CI 会话私号（`reviewer\d` / CI `run <id>`）、2 处死 `.mjs` 模块注释、过期工具计数（`typed-tools.ts:818`）、死 `--prune` 提示（`verify-no-unknown-casts.ts:154`），以及 6 处工程/治理文档事实错位。历史逃逸考古确认传统代码注释逃逸为 0 起，因此只收口零误报机械检查并把 Track 0 驳回项正式内化为 `R-062`、Track 3 消融门槛写入 `T-034`。

## 可观察断言

- 入口: `pnpm verify`（`static-shapes` 门禁）、`pnpm test:docs`、`docs/architecture/roles-and-pev.md`、`docs/architecture/run-state.md`、`docs/engineering/surfaces.md`
- 看到: 全仓 12 处堆叠错挂 JSDoc 与 2 处错位单块 JSDoc 归位；`brief-core.ts` 类型/JSDoc 诚实且运行时 fail-closed 不变；9 处过期注释/私号与 6 处文档硬事实错误清零；AST 堆叠 JSDoc 与封闭 CoT/死 `.mjs` 注释检查合入 `checks/gates/static-shapes.ts`（`GATE_LIST` 保持 32）；`roles-and-pev.md` 工具表受 `tests/contracts/doc-contract.spec.ts` 锁定；`R-062` 与 `T-034` 边界落地。
- 反例: 在任意声明前堆叠两块无声明间隔的 JSDoc（排除文件顶 `firstNonImport` 空行分隔模块头）、在非测试注释写入 `reviewer5` / `run 49026865409` / 死 `.mjs` 引用、或在 `docs/architecture/roles-and-pev.md` 遗漏任意 `BIZSIM_TYPED_TOOL_NAMES` / `BIZSIM_CASE_ENTRY_TOOL_NAME` 工具时，对应门禁或契约测试必须变红。

## What Changes

- 在 `checks/gates/static-shapes.ts` 中新增 `findStackedJsdocErrors`（6 根 AST 标定零误报）与 `findStaleCommentTokenErrors`（5 非测试根 AST 注释封闭令牌检查，绝不拦截可解析 `(BUG-NNN)`），保持 `GATE_LIST` 为 32 且不触动 `M33` 锚定行。
- 归位全仓 12 处堆叠错挂 JSDoc 与 2 处单块错位 JSDoc；修实 `packages/bizsim-pack/src/lib/brief-core.ts` 的 `DecisionBrief` JSDoc 与 `adoptionGuardsOpen` 入参类型（保留全部 `R-030` 运行时校验）；修清 9 处过期工具数/死 `--prune`/审稿私号/死 `.mjs` 注释。
- 对齐 6 处工程/治理文档硬事实漂移（`openspec/rejected/repo.md` `R-052`、`docs/architecture/run-state.md`、`docs/architecture/roles-and-pev.md`、`docs/engineering/surfaces.md`、`docs/engineering/code-discipline.md`、`docs/engineering/testing.md`），并在 `tests/contracts/doc-contract.spec.ts` 用源码常量锁定 `roles-and-pev.md` Lead 工具表。
- 内化长期治理：新增 `openspec/rejected/repo.md` `R-062`、更新 `openspec/triggers.md` `T-034` 明确 Track 3 的 L3.5 `repeat >= 3` 消融前置门槛，并在 `docs/engineering/code-discipline.md` 增加指向 `vendor/dsh` 既有评审技能的一行指针（不复制第二套散文规范）。
- 明确不做：不改 `vendor/dsh/`；不新增第 33 道门禁；不在 `docs/engineering/code-discipline.md` 新增散文注释规范；不扩 `FORBIDDEN_SUPPRESSION` 到零复发的 `checks/`/`tools/`/`probes/`；不封杀可解析 `(BUG-NNN)` 注释；不改动运行时模型提示词或快照。

## Capabilities

### New Capabilities

- none: skip_specs + x-conforms-to

### Modified Capabilities

- none: skip_specs + x-conforms-to

## Impact

- Owner files: `checks/gates/static-shapes.ts`, `checks/gates/verify-no-unknown-casts.ts`, `checks/release/vendor-artifacts.ts`, `packages/bizsim-pack/src/lib/brief-core.ts`, `packages/bizsim-pack/src/hitl/egress.ts`, `packages/bizsim-pack/src/host/typed-tools.ts`, `packages/bizsim-pack/src/lib/document.ts`, `packages/bizsim-pack/src/lib/gates/structure.ts`, `packages/bizsim-pack/src/lib/ledger.ts`, `packages/bizsim-pack/src/lib/research.ts`, `packages/bizsim-pack/src/lib/state.ts`, `packages/bizsim-pack/src/lib/trace.ts`, `packages/bizsim-pack/src/lib/decisions.ts`, `packages/bizsim-pack/src/lib/pack-id.ts`, `packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts`, `tools/backlog/defect-class.ts`, `tools/openspec/delta.ts`, `tools/release/dist-refresh.ts`, `probes/e2e/dom-replay.ts`, `tests/checks/gates/surface.test.ts`, `tests/checks/gates/static-shapes.test.ts`, `tests/contracts/state-truthful-types.spec.ts`, `tests/contracts/doc-contract.spec.ts`, `openspec/rejected/repo.md`, `openspec/triggers.md`, `docs/architecture/run-state.md`, `docs/architecture/roles-and-pev.md`, `docs/engineering/surfaces.md`, `docs/engineering/code-discipline.md`, `docs/engineering/testing.md`, `packages/bizsim-pack/src/README.md`
- Compatibility: 零外部产品行为变化；`ProjectionBrief` 全局兼容，仅放宽 `adoptionGuardsOpen` 入参类型以匹配真实调用；`vendor/dsh/` 只读未动；`GATE_LIST` 维持 32。
- Acceptance: `AC1..AC4` 全绿；`pnpm verify:closeout` 与独立 `subagent:<id>` 审查通过。

## Decomposition

- source_issue: `2026-12-27-code-ast-jsdoc-truth-and-doc-fact-sync`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: 单一静态质量与文档事实治理面（`skip_specs` + `x-conforms-to`，`seam: gate`），零运行时行为与模型快照变动。
- not_split_because: 存量 12 处悬空 JSDoc、CoT/死 `.mjs` 注释与文档漂移必须与对应的 AST 门禁和 `doc-contract` 锁在同一 change 落地，否则先合门禁会立即报红。
- landing_order: code-ast-jsdoc-truth-and-doc-fact-sync

## Change Focus

- primary owner: `checks/gates/static-shapes.ts`
- seam: gate
- bounded question: 如何在不新增第 33 道门禁且不制造自然语言正则误报的前提下，清除存量错挂 JSDoc、撒谎类型与文档硬事实错位并机械阻止复发？
- adjacent contracts: `artifacts/decision-brief`（`brief-core.ts` 运行时 fail-closed 不变）、`platform/host-runtime`（`egress.ts` / `typed-tools.ts` 行为不变）、`openspec/rejected/repo.md`、`openspec/triggers.md`
- evidence seam: `tests/checks/gates/static-shapes.test.ts`, `tests/contracts/state-truthful-types.spec.ts`, `tests/contracts/doc-contract.spec.ts`, `tests/lib/brief/`, `pnpm verify:closeout`
- not in scope: `vendor/dsh/` 改动、Plane 2 提示词/围栏文案冲突（由后续 `agent-surface-truth-and-leak-guard` 承载）、第二套散文规范、零复发抑制扩面、无消融删提示词
- triggered policies: `openspec/policies/simple-reliable-control.md`, `openspec/policies/agent-eval-and-harness.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `checks/gates/static-shapes.ts`
- discovery entry: `docs/engineering/code-discipline.md`
- earliest capture layer: `pnpm verify` (`static-shapes`) + `tests/contracts/doc-contract.spec.ts`
