# Proposal: cockpit-decision-studio-and-visuals

## Why

变更 `1/3` 清理了右栏叠头、滑块错位、`bsim-button` 覆写与 `Cases` 未选空盒，但主画布 `DecisionView` 仍停留在 `720px` 单列纯文本 Markdown 排版：缺少高管一屏扫读的双栏决策抬头、4 色证据覆盖条、敏感性临界阈值图、专家评审团多席分歧矩阵、`B-*` 依据 `HoverCard` 溯源，也缺少只读即时 `What-If` 试算器；同时将当前实图对照交互原型 `decision-studio-prototype.html`，`Cases` 扁平无框行与裁决结论徽章、`Settings` 2 列紧凑网格、右栏 `Brief` 轻量速览瘦身及证据覆盖条仍需按原型 UX 思路收齐。

## 可观察断言

- 入口: 在隔离 `DSH_HOME` 中启动 DSH Web GUI（`pnpm dev:gui` / `probes/e2e/cockpit-shot.mjs`）打开已绑定多情景/多专家评审团的案件，点击会话顶栏「决策 / Decision」视图进入主画布 `Decision Studio`，并查看左侧 `Cases` 与右侧 `BizSim`（`简报` / `过程` / `设置`）。
- 看到: `GET /bizsim/projection?detail=studio` 返回有界 `bizsim-studio/1` 载荷；主画布渲染 1120px 响应式双栏 Hero + 4 色证据覆盖条、纯 `--dsw-*` SVG 敏感性阈值图、4 席专家分歧光谱矩阵、情景/缺口对照表、`B-*` `HoverCard` 悬停溯源及本地只读 `What-If` 试算器（拨动滑杆仅内存实时更新 KPI，点击「带参数回对话追问」或「回到对话拍板」通过 `inputActions.setDraft` + `openView('chat', '')` 回填草稿绝不自动发送）；`Cases` 显示无框悬停扁平行与裁决徽章、`Settings` 显示 2 列紧凑卡片、右栏 `Brief` 呈现瘦身摘要与 4 色证据覆盖条。
- 反例: 若修改 `what-if-calc.mjs` 公式常量使其偏离 `packages/bizsim-pack/src/lib/calc.mjs`、破坏 `routes.mjs` 的 `detail=studio` 分支、在客户端引入 hex 色值/字面 `runs/`/`uiConversation`、或在 `Decision Studio` 直接写盘 `state.json`，`tests/contracts/cockpit-studio.spec.mjs` 与 `tests/contracts/cockpit-client.spec.mjs` 立即失败。

## What Changes

- **只读后端投影扩展**：新增 `packages/bizsim-pack/src/cockpit/studio.mjs` 与 `routes.mjs` 中 `GET /bizsim/projection?detail=studio` 分支，输出有界 `bizsim-studio/1`（`basis` / `sources` / `model` / `scenarios` / `verdicts` / `criteria` / `errors`），零新增路由、零写盘、缺/坏文件安全降级；`cases.mjs` 顺带透出已读取 `briefStatus` 的可选 `recommendation`。
- **同构 What-If 与纯令牌 SVG 可视化**：新增 `what-if-calc.mjs`（与 `src/lib/calc.mjs` 5 个封闭公式同构）、`studio-store.mjs`（懒加载 `useStudio`）、`studio-styles.mjs`（全 `--dsw-*` 令牌 CSS）、`surfaces/charts.mjs`（`EvidenceCoverageBar`、`BasisRefChip` + `DshHoverCard(inline, grouped)`、`SensitivityTornado`、`PanelSpectrumMatrix`）及 `surfaces/decision-studio.mjs`（1120px 主画布 `DecisionView` / `decisionDocument` 与 `WhatIfLab`）。
- **对齐原型 UX 的 3 项收口**：`Cases` 改为贴近 `ui-schedule` 的无框悬停扁平行 + 裁决结论标签 + 顶栏「刷新左置 / 新建右置」；`Settings` 选项网格改为 2 列紧凑卡片（custom 展开占满整行）；右栏 `Brief` Hero 瘦身并接入 `EvidenceCoverageBar`。
- 明确不做：不修改 `vendor/dsh/`；不引入第三方图表库；不自造 5 个封闭公式之外的试算逻辑；不实现 `tool.call.toolview` / 空白 `input.dock` / `document.actions`（留待变更 3/3）。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit`: 新增 `Studio projection serves bounded read-only decision visuals` 与 `Decision Studio renders token-native visuals, HoverCard provenance, and isomorphic read-only What-If`；修订 `The cockpit has a cases home` 与 `The run settings page is a right-sidebar page`。

## Impact

- Owner files: `packages/bizsim-pack/src/cockpit/studio.mjs`, `packages/bizsim-pack/src/cockpit/routes.mjs`, `packages/bizsim-pack/src/cockpit/cases.mjs`, `packages/bizsim-pack/src/client/dsh-primitives.mjs`, `packages/bizsim-pack/src/client/studio-store.mjs`, `packages/bizsim-pack/src/client/what-if-calc.mjs`, `packages/bizsim-pack/src/client/studio-styles.mjs`, `packages/bizsim-pack/src/client/shell.mjs`, `packages/bizsim-pack/src/client/surfaces/charts.mjs`, `packages/bizsim-pack/src/client/surfaces/decision-studio.mjs`, `packages/bizsim-pack/src/client/surfaces/brief.mjs`, `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/src/client/surfaces/settings.mjs`, `packages/bizsim-pack/src/client/registration.mjs`, `packages/bizsim-pack/src/client/dictionaries-zh.mjs`, `packages/bizsim-pack/src/client/dictionaries-en.mjs`, `packages/bizsim-pack/src/client/README.md`, `packages/bizsim-pack/client/client.js`, `docs/architecture/cockpit.md`
- Compatibility: `GET /bizsim/projection`（无 `detail`）与 `detail=process` 载荷、19 个 `loadBundle()` 公共导出、`state.json` 单状态写者红线与全键盘/无 JS 内容可读性 100% 向后兼容。
- Acceptance: `tests/contracts/cockpit-studio.spec.mjs`、`pnpm openspec:check && pnpm test && pnpm verify` 全绿；隔离 `DSH_HOME` 下浅/暗双色、1280px/960px 实机截图对照原图原型核验通过；独立只读 subagent 复核通过。

## Decomposition

- source_issue: `2026-11-28-bizsim-decision-studio-and-native-ux`
- change_count: 3
- this_change: 2/3
- carried_issues: none
- why_this_many: 本变更集中交付只读 `detail=studio` 后端投影、主画布 Decision Studio 可视化/同构 What-If/溯源，并收齐与原图原型对照发现的 Cases/Settings/右栏 Brief 三处 UX 落差。
- not_split_because: `detail=studio` 投影字段结构与前端 SVG 图表、同构 What-If 计算器、`HoverCard` 证据索引强耦合，合并为同一自完备变更才能独立完成真实运行与原型对照验收。
- landing_order: `cockpit-native-polish-and-cases-ia`（1/3）→ `cockpit-decision-studio-and-visuals`（2/3）→ `cockpit-live-expert-room-and-onboarding`（3/3）

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/surfaces/decision-studio.mjs`
- seam: ui
- bounded question: 如何在严守 CHARTER 单状态写者红线、400 行模块预算、零 hex 令牌与 5 条封闭公式约束下，将原图 `decision-studio-prototype.html` 的决策工作台 UX 思想完整落入 DSH 原生运行态？
- adjacent contracts: `cockpit`（`The client tab is read-only and session-local`、`Process tab reads a bounded read-only projection`、`Every cockpit string is bilingual and key-complete`）
- evidence seam: `tests/contracts/cockpit-studio.spec.mjs`, `tests/contracts/cockpit-documents.spec.mjs`, `tests/contracts/cockpit-shell.spec.mjs`, `tests/contracts/cockpit-cases-client.spec.mjs`, `tests/lib/cockpit/cockpit.e2e.mjs`
- not in scope: `tool.call.toolview` / 空白 `conversation.input.dock` / `document.actions`（留待变更 3/3）与修改 `vendor/dsh/`
- triggered policies: `openspec/policies/simple-reliable-control.md`, `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/surfaces/decision-studio.mjs`
- discovery entry: `openspec/specs/cockpit/spec.md`
- earliest capture layer: `tests/contracts/cockpit-studio.spec.mjs`
