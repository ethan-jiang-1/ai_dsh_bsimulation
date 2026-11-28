# Proposal: cockpit-live-expert-room-and-onboarding

## Why

变更 `1/3` 与 `2/3` 已完成了组件底座纠偏、`Cases` 信息架构重构以及主画布 `Decision Studio` 商业可视化与同构只读 `What-If` 试算；但在多代理推演现场、冷启动空会话引导、案例产物预览回流及 H1/H2 拍板上下文聚焦上仍有最后一段旅程断点：

- 对话流中 `analyst` / `critic` / `panelist` / `validator` 四个专用子代理工具调用仍以黑盒通用折叠条展示，缺乏身份徽章、运行态微光与分屏子会话/产物直达入口；
- 首次打开空白 `Lead` 会话时没有商业推演场景示例（Quickstart Dock），而必须从零构思提示词；
- 通过右侧预览器阅读 `runs/case-*/` 下的 `FINAL.md` / `BASIS.md` 时，顶栏缺少一键「回到决策简报」与 `FINAL.md` 专属「复制一页纸」闭环；
- 案例处于 H1/H2 待决态时右栏反方与抉择节缺乏焦点高亮，且 `Decision Studio` 宽屏底部紧贴宿主悬浮输入框留白不足。

## 可观察断言

- 入口: 在隔离 `DSH_HOME` 中启动 DSH Web GUI（`pnpm dev:gui` / 无头 CDP 实跑）打开空白 `Lead` 会话、绑定案例并包含 `analyst`/`critic`/`panelist`/`validator` 工具调用的对话流、案例下 `deliverables/FINAL.md` 右侧预览栏与带 H1/H2 询问的 `BizSim` 右栏。
- 看到: 空白 `Lead` 会话在草稿为空且未绑定案件时显示可关闭的 3 场景 `QuickstartDock`（点击仅经 `inputActions.setDraft` 预填草稿，显式非 `lead` preset 静默零渲染）；四角色子代理在对话流经 `tool.call.toolview` 渲染实时微光状态、安全解析 `argsRaw` 产物直达按钮与 `subagentchat` 分屏按钮且不伪造未返回总结；`sidebar.right.tab.document.actions` 仅在 `/[/\\]runs[/\\]case-[^/\\]+[/\\]/` 路径渲染「回到简报」与 `FINAL.md`「复制一页纸」，普通文件零渲染；H1/H2 待决时简报高亮反方/决定节，且 `Decision Studio` 底部可完整滚出悬浮输入区之上。
- 反例: 若弱化 `QuickstartDock` 的非 `lead` preset 守卫、`CaseDocActions` 的 `/[/\\]runs[/\\]case-[^/\\]+[/\\]/` 路径过滤、`tool-views.mjs` 的 `argsRaw`/`childId` 解析或 `briefDocument` 的 H1/H2 高亮条件，`tests/contracts/cockpit-expert-onboarding.spec.mjs` 立即失败。

## What Changes

- **Live Expert Room (`tool.call.toolview`)**：新增 `surfaces/tool-views.mjs`，注册 `analyst` / `critic` / `panelist` / `validator` 四个未占用工具名，安全处理 `preparing` / `start` / `result`（含 `isError` 与畸形 `argsRaw`），经 `DshTextShimmer` + `DshStateDot` 显示运行态，支持分屏打开 `subagentchat` 与安全 case 内产物路径；仅对 `panelist` 按需显示已缓存的真实裁决标签，绝不伪造总结文本。
- **空白 Lead Quickstart (`conversation.input.dock`)**：新增 `surfaces/quickstart.mjs`，以四重守卫（`summary.blank === true`、无绑定 case、草稿为空、未关闭且 `agentPreset === 'lead'` 或 `undefined` 时查 `remote.agentPresets.list()` 确认默认 preset 为 `'lead'`）渲染 3 场景启动条；点击仅 `inputActions.setDraft(...)`，不自动发送。
- **案例文档动作条 (`sidebar.right.tab.document.actions`)**：新增 `surfaces/doc-actions.mjs`，用正则 `/[/\\]runs[/\\]case-[^/\\]+[/\\]/` 过滤 `absolutePath`，提供「回到简报」与 `FINAL.md` 专属「复制一页纸」（经只读 `GET /bizsim/final` 或已缓存 `brief` + `writeClipboard`）。
- **收尾打磨与 H1/H2 联动**：`brief.mjs` 在 `H1`/`H2` 待决时为 `against`/`ask` 节增加高亮；`studio-styles.mjs` 为 `.bsim-view--wide` 增加底部留白清出悬浮输入区；`charts.mjs` 与 `what-if-calc.mjs` 修齐 `conflicting: 0` 与严格数字解析细节。
- 明确不做：不修改 `vendor/dsh/`；不占用 `sidebar.toggle.badge`；不劫持全局 `.json`/`.md` 预览器；不在 UI 自动发送消息或写盘 `state.json`。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit`: 新增 `Live Expert Room renders role-specific subagent tool views`、`Blank Lead sessions show dismissible draft-only Quickstart dock and case documents expose scoped actions` 与 `Pending H1 and H2 ask states highlight brief decision sections`。

## Impact

- Owner files: `packages/bizsim-pack/src/client/dsh-primitives.mjs`, `packages/bizsim-pack/src/client/surfaces/tool-views.mjs`, `packages/bizsim-pack/src/client/surfaces/quickstart.mjs`, `packages/bizsim-pack/src/client/surfaces/doc-actions.mjs`, `packages/bizsim-pack/src/client/surfaces/brief.mjs`, `packages/bizsim-pack/src/client/surfaces/charts.mjs`, `packages/bizsim-pack/src/client/studio-styles.mjs`, `packages/bizsim-pack/src/client/what-if-calc.mjs`, `packages/bizsim-pack/src/client/registration.mjs`, `packages/bizsim-pack/src/client/dictionaries-zh.mjs`, `packages/bizsim-pack/src/client/dictionaries-en.mjs`, `packages/bizsim-pack/src/client/README.md`, `packages/bizsim-pack/client/client.js`, `docs/architecture/cockpit.md`
- Compatibility: 严格保留 `loadBundle()` 19 导出契约、只读 `state.json` 原则、`ctx.inject` 必选依赖最小集合及所有 `client/**/*.mjs <= 400` 行上限；非 BizSim 会话与非案例文件零界面污染。
- Acceptance: `tests/contracts/cockpit-expert-onboarding.spec.mjs`、`pnpm openspec:check && pnpm test && pnpm verify` 全绿；隔离 `DSH_HOME` 下亮/暗双主题实机 CDP 截图验证；独立 `research` subagent 审查通过；带完整 `AC1..AC9` 坐标 `--close` 归档收结。

## Decomposition

- source_issue: `2026-11-28-bizsim-decision-studio-and-native-ux`
- change_count: 3
- this_change: 3/3
- carried_issues: none
- why_this_many: 本变更为 Issue 收官步 `3/3`，负责接通 3 个 DSH 宿主交互槽位与收尾打磨，并与全量 `AC1..AC9` 验收闭环一起 `--close` 关闭来源 Issue。
- not_split_because: `tool.call.toolview`、`conversation.input.dock` 与 `sidebar.right.tab.document.actions` 均共享本轮扩展的 `DshTextShimmer` / `writeClipboard` 原语、全局样式表与 `registration.mjs` 生命周期注册，合并为一个轻量高内聚变更避免重复打包与多轮门禁空转。
- landing_order: `cockpit-native-polish-and-cases-ia`（1/3）→ `cockpit-decision-studio-and-visuals`（2/3）→ `cockpit-live-expert-room-and-onboarding`（3/3）

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/surfaces/tool-views.mjs`
- seam: ui
- bounded question: 如何在不修改 `vendor/dsh`、不污染非 BizSim 普通会话与普通文件、不伪造未返回子代理文本的前提下，激活 DSH `tool.call.toolview`、`conversation.input.dock` 与 `sidebar.right.tab.document.actions` 三个高阶原生槽位？
- adjacent contracts: `cockpit`（`Process tab reads a bounded read-only projection`、`Disposing the client plugin fiber resets module caches and the client bundle exports only apply and inject`、`Every cockpit string is bilingual and key-complete`）
- evidence seam: `tests/contracts/cockpit-expert-onboarding.spec.mjs`, `tests/contracts/cockpit-client.spec.mjs`, `tests/contracts/cockpit-documents.spec.mjs`, `tests/contracts/client-modules.spec.mjs`
- not in scope: 修改 `vendor/dsh`、占用 `sidebar.toggle.badge`、劫持 `.json` 预览器、更改 `bsim` 后端状态 schema
- triggered policies: `openspec/policies/simple-reliable-control.md`, `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/surfaces/tool-views.mjs`
- discovery entry: `openspec/specs/cockpit/spec.md`
- earliest capture layer: `tests/contracts/cockpit-expert-onboarding.spec.mjs`
