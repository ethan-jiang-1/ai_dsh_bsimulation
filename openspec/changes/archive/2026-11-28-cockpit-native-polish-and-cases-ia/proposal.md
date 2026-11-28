# Proposal: cockpit-native-polish-and-cases-ia

## Why

第一轮原生 UX 改造（`2026-11-26-cockpit-native-ux-elevation`）完成了 DSH 槽位接线，但源码与真实 E2E 截图暴露出 7 项显性视觉与原生组件债务：
1. `shell.mjs` 将 `[role="tablist"]` 覆写为 `display: flex`，打碎了 DSH `SegmentedTabs` 基于 CSS Grid 等宽列的滑动胶囊位移公式，导致选中指示条漂移。
2. 多处向 `DshButton` 透传 `bsim-button` / `bsim-button--primary`，冲掉了 DSH 原生填充主按钮与幽灵按钮样式。
3. 存在 3 处设计 token 缺陷：`--dsw-radius-full` 与 `--dsw-alias-fg` 在 `ui-theme` 中不存在；`--dsw-elevation-panel` 是 `box-shadow` 却被当 `background` 误用且混配了 `0.5px` 边框。
4. 右侧栏同时渲染 `CockpitHub` 外层 `SurfaceHeader` 与嵌入态 `Brief`/`ProcessTab` 内层 `SurfaceHeader`，四层叠头占满顶部空间并裁切标题。
5. `Cases` 未选中案件时右侧常驻 42% 空白占位框，且卡片将 `workspace.title` 作为最大主标题而将决策问题压为二级灰字。
6. `not_ready` 状态下直接向决策者裸吐 JSON Schema 字段路径（`schema, criteria, change[0].effect_kind...`）。
7. `Run settings` 页面仍使用浏览器原生 `<input type="radio">` 堆叠。

## 可观察断言

- 入口: 启动隔离 `DSH_HOME` 下的 DSH Web GUI（`pnpm dev:gui` / `probes/e2e/cockpit-shot.mjs`），分别打开左侧 `案件`/`Cases` 页面与右侧 `BizSim` 驾驶舱（`简报` / `过程` / `设置`）。
- 看到: `SegmentedTabs` 滑动指示条精确对齐选中短标签（`简报/过程/设置` | `Brief/Process/Settings`）且右栏仅保留单层紧凑抬头；`Cases` 未选案件时居中单列（`max-width: 960px`）无右侧空白框、卡片主标题为决策问题、筛选胶囊为圆角；`Settings` 为卡片式单选按钮组（零 `<input type="radio">`）；`not_ready` 简报先展示人话缺口与可选回对话草稿按钮、原始字段折入默认收起的明细区。
- 反例: 若在 `shell.mjs` 恢复 `.bsim-segmented [role="tablist"] { display: flex }`、在样式中重引入 `--dsw-radius-full`/`--dsw-alias-fg` 或把 `--dsw-elevation-panel` 用作 `background`、`DshButton` 重传 `bsim-button`、或 `settings.mjs` 恢复 `type: 'radio'`，`tests/contracts/cockpit-shell.spec.mjs`、`tests/contracts/cockpit-surface.spec.mjs` 与 `tests/contracts/cockpit-client.spec.mjs` 立即报红。

## What Changes

- 修复 `shell.mjs`、`style.mjs` 与 `dsh-primitives.mjs`：移除破坏 `SegmentedTabs` Grid 的 `[role="tablist"] { display: flex }` 覆写；清理 `--dsw-radius-full`（改用 `999px` + `corner-shape: round`）、`--dsw-alias-fg`（改用 `--dsw-alias-label-primary`）及 `--dsw-elevation-panel` 背景误用（改为 `border: 0; box-shadow: var(--dsw-elevation-panel)`）；新增 `DshSegmentedControl` 与 `DshDisclosureRow` 原语封装；剥离全部 `DshButton` 调用点上的 `bsim-button` / `bsim-button--primary` 类名透传。
- 收敛右栏 `CockpitHub`：改用短标签 `简报 / 过程 / 设置`（`Brief / Process / Settings`），由 `CockpitHub` 订阅共享 `useProjection` 并持有唯一单层 `SurfaceHeader`，嵌入态 `Brief` 与 `ProcessTab` 不再渲染重复头栏。
- 重构 `Cases` 页面布局与卡片层级：对齐 `vendor/dsh/packages/client/ui-schedule/src/client/TaskManagerPage.tsx`，未选中案件时单列居中（`max-width: 960px`）且不渲染 `CaseDetailPane`；选中后展开右侧详情预览；`CaseCard` 与 `CaseDetailPane` 将决策问题升为主标题，工作区名退为次级胶囊标签。
- 升级 `SettingsGroup` 为无障碍卡片式单选按钮组（`role="radiogroup"` + `button[role="radio"]`）并使用 `DshInput`；`SettingsEntry` 下拉菜单全面使用 `DshButton`。
- 重构 `briefNotReady`：使用双语商业化人话归类缺失项，存在 `inputActions.setDraft` 时提供「带到对话补齐」只填草稿按钮（绝不自动提交），将原始字段路径收进默认折叠的 `NotReadyTechDetails` 明细区。
- 明确不做：不修改 `vendor/dsh/`；不新增后端投影参数或 SVG 图表/What-If 试算（留待变更 2/3）；不接管 `tool.call.toolview` / `document.actions` / 空白会话 `input.dock`（留待变更 3/3）。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit`: 修订 `Narrow split-pane SegmentedTabs stay single-line and SurfaceHeader preserves short titles`、`The cockpit has a cases home` 与 `The run settings page is a right-sidebar page`，并新增 `Not-ready brief explains human gaps and folds technical schema fields`。

## Impact

- Owner files: `packages/bizsim-pack/src/client/dsh-primitives.mjs`, `packages/bizsim-pack/src/client/style.mjs`, `packages/bizsim-pack/src/client/shell.mjs`, `packages/bizsim-pack/src/client/dictionaries-zh.mjs`, `packages/bizsim-pack/src/client/dictionaries-en.mjs`, `packages/bizsim-pack/src/client/surfaces/cockpit-hub.mjs`, `packages/bizsim-pack/src/client/surfaces/brief.mjs`, `packages/bizsim-pack/src/client/surfaces/process.mjs`, `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/src/client/surfaces/settings.mjs`, `packages/bizsim-pack/src/client/surfaces/ambient.mjs`, `packages/bizsim-pack/src/client/primitives.mjs`, `packages/bizsim-pack/client/client.js`
- Compatibility: 保持 `loadBundle()` 19 个公共导出名、`Brief`/`DecisionView`/`ProcessTab` 签名及 `state.json` 零写盘契约 100% 向后兼容。
- Acceptance: `pnpm build:client && pnpm openspec:check && pnpm test && pnpm verify` 全绿；隔离 `DSH_HOME` 下浅/暗双色、1280px/960px 实图核验通过；独立只读 subagent 复核通过。

## Decomposition

- source_issue: `2026-11-28-bizsim-decision-studio-and-native-ux`
- change_count: 3
- this_change: 1/3
- carried_issues: none
- why_this_many: 本变更集中清理现有 7 项视觉/组件债务与 Cases 信息架构，属于同一层前端基础原语与样式契约收敛，独立验证后为 2/3 Decision Studio 与 3/3 实时专家室铺平干净基座。
- not_split_because: `SegmentedTabs` 样式修复、短标签、`CockpitHub` 单头收敛与全量剥离 `bsim-button`/修复断令牌强耦合在同一视觉闭环中，拆开会造成半成品状态。
- landing_order: `cockpit-native-polish-and-cases-ia`（1/3）→ `cockpit-decision-studio-and-visuals`（2/3）→ `cockpit-live-expert-room-and-onboarding`（3/3）

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/shell.mjs`
- seam: ui
- bounded question: 如何在不触碰 `vendor/dsh/`、不破 400 行模块预算与双语/无 hex 门禁的前提下，彻底清除现有 7 项原生组件与 Cases 布局硬伤？
- adjacent contracts: `cockpit`（`The client tab is read-only and session-local`、`Every cockpit string is bilingual and key-complete`）
- evidence seam: `tests/contracts/cockpit-shell.spec.mjs`, `tests/contracts/cockpit-surface.spec.mjs`, `tests/contracts/cockpit-client.spec.mjs`, `tests/contracts/cockpit-cases-client.spec.mjs`, `tests/contracts/cockpit-settings-client.spec.mjs`, `tests/contracts/cockpit-documents.spec.mjs`, `probes/e2e/dom-replay.mjs`, `probes/e2e/cockpit-shot.mjs`
- not in scope: `detail=studio` 服务端投影与 SVG/What-If 渲染（2/3）；`tool.call.toolview`/`quickstart`/`doc-actions`（3/3）
- triggered policies: `openspec/policies/simple-reliable-control.md`, `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/shell.mjs`
- discovery entry: `openspec/specs/cockpit/spec.md`
- earliest capture layer: `tests/contracts/cockpit-shell.spec.mjs`
