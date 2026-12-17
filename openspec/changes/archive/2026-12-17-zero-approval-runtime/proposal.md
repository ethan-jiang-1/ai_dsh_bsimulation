# Proposal: zero-approval-runtime

## Why

BizSim 驱动的任何一步，只要触发 DSH host 的授权卡片，就以一张英文弹窗打断用户；pack 已隐藏 `ui-permission`，用户没有自救入口，卡片即死局。开发期屡次撞到（`plugin_manager` 连读操作都要求 `danger-full-access`、workspace 外写、沙箱升级），现有规则只覆盖 dev GUI 启动一个切面且无可红检测（[上游卡](../../../_backlog/issues/2026-12-17-zero-approval-runtime.md)）。

## 可观察断言

- 入口: `dsh --profile bizsim`（默认 `workspace-write`、approval=ask）真实启动 + `node probes/e2e/session.ts` 驱动一回合
- 看到: 全程零授权卡片；`report.json` 的 session summary 报 `approvalAsks: 0`
- 反例: 在 pack 载体或 `_dist/安装手册.md` 写入 `plugin_manager`/`danger-full-access`/`auto-approval`/`--permission-mode` → `pnpm verify` 的 `host-boundary` gate（zero-approval 扫描）红；会话日志出现 `approval/asked` 卡片事件 → e2e turn probe 红

## What Changes

- CHARTER 新增 §17 不变量（零授权卡片，含极端情况阀门），policy `zero-approval-runtime.md` 承载边界与豁免，AGENTS.md 规则改写为路由行，dev-environment.md 挂指针
- 新扫描 `checks/gates/zero-approval.ts` 并入 `host-boundary` gate（`pnpm verify`），e2e turn probe 增加 `approval/asked` 卡片断言
- host-boundary spec 增 requirement（启动 + 运行态零授权卡片），spec-trace 加行
- 明确不做：动态断言升 blocking gate（先观察逃逸率）；新增 R-NNN；`vendor/dsh` 任何改动；产品 HITL 面（`basis_authorize`/`research_approve`/H0-H2/`ask_user_question`）任何改动

## Capabilities

### New Capabilities

- none: 归 `platform/host-boundary` 既有 owner

### Modified Capabilities

- `platform/host-boundary`: 新增 requirement「Designed paths put no host approval card in front of the user」（静态 gate 面 + 真实启动一回合零 `approval/asked` 卡片面）

## Impact

- Owner files: `CHARTER.md`；`AGENTS.md`；`docs/engineering/dev-environment.md`；`openspec/policies/zero-approval-runtime.md`（新）；`checks/gates/zero-approval.ts`（新）；`checks/gates/host-boundary.ts`；`tests/checks/README.md`；`tests/checks/gates/zero-approval.test.ts`（新）；`tests/checks/gates/repo-gates.test.ts`；`tests/lib/evidence/session-log.spec.ts`；`packages/bizsim-pack/src/lib/session-log.ts`；`probes/e2e/session.ts`；`docs/reference/spec-trace.md`（归档合并后补行）；`openspec/specs/platform/host-boundary/spec.md`（archive 时并入）
- Compatibility: 纯增量；不改产品行为面与 shipped 契约既有语义；gate 对当前树起点绿（扫描范围零命中）
- Acceptance: 上游卡 AC1–AC6

## Decomposition

- source_issue: `2026-12-17-zero-approval-runtime`
- change_count: 1
- this_change: zero-approval-runtime
- carried_issues: none
- why_this_many: 原则声明与检测是同一能力边界——没有检测的原则不可验收，没有原则的检测无主张
- not_split_because: repo 侧 gate 与 platform 侧 spec delta 由同一 change 承载（先例：host-boundary spec 与 `checks/gates/host-boundary.ts` 配对）
- landing_order: 单 change 一波

## Change Focus

- primary owner: `openspec/policies/zero-approval-runtime.md` + `platform/host-boundary` spec
- seam: gate
- bounded question: 启动到运行态的零授权卡片如何成为带极端情况阀门、可检测的不变量
- adjacent contracts: R-059（隔离边界，被引用强化）；run/protocol HITL 决策面（不变，policy 划清边界）；distribution contract（安装/运行文档口径受静态 gate 约束）
- evidence seam: gate
- not in scope: 动态断言升 blocking gate；新增 R-NNN；vendor/dsh；产品 HITL 面
- triggered policies: `openspec/policies/evidence-and-claims.md`, `openspec/policies/human-decision-boundaries.md`

## Approval

- approver: human: bowhead
- date: 2026-12-17
- decision: approved
- conditions: 会话内明示授权 owner 代办并给出边界——"你是这个项目的owner，你来决定吧，我只是要求那个用户体验那块……极端情况还是容许要求用户授权的"；阀门四条款（对话内问、点名、留痕代谢、永不设计化）为批准的范围边界
- rejected_impact: none: 不重开任何 Active R；相邻 R-059/R-001/R-013 保持 Active 并被 policy 引用强化

## Routing

- class: protected
- single home: CHARTER §17；细则 `openspec/policies/zero-approval-runtime.md`
- discovery entry: `AGENTS.md` Rules「Zero approval cards, launch through runtime」行
- earliest capture layer: gate（`host-boundary` 内的 zero-approval 扫描）+ probe 断言（动态面，真实启动一回合）
