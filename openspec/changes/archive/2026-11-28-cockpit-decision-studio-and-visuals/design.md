# Design: cockpit-decision-studio-and-visuals

## Context

`DecisionView` 当前复用简陋单列文档渲染，且 `briefDocument` 在窄右栏里堆叠过多行元信息、`Settings` 采用 1 列长选项、`Cases` 卡片保留重框。交互原型 `candidates/decision-studio-prototype.html` 与设计文档 `03-decision-studio-and-ux-blueprint.md` 定义了明确的职责分工：**右栏做轻量速览与导航（简报瘦身 + 4 色证据条 + 2 列设置卡片），全宽主画布做 Decision Studio（双栏 Hero、SVG 敏感性阈值图、同构只读 What-If、4 席专家分歧矩阵、情景与缺口对照表、`B-*` `HoverCard` 证据溯源与回对话联动）**。

## Goals / Non-Goals

- **Goals**:
  - 在 `GET /bizsim/projection?detail=studio` 提供零写盘、有界、向后兼容的 `bizsim-studio/1` 投影；
  - 将宽屏 `DecisionView` 升级为双栏 Hero + 4 色证据覆盖条 + `--dsw-*` SVG 敏感性图 + 4 席专家分歧矩阵 + `B-*` `HoverCard`（`inline, grouped`）+ 同构只读 What-If；
  - 收齐 `Cases` 无框扁平行与裁决徽章、`Settings` 2 列卡片网格、右栏 `Brief` 瘦身与证据覆盖条。
- **Non-Goals**:
  - 不修改 `vendor/dsh/`；不新增 HTTP 写路由或绕过 `bsim` 写入 `state.json`；
  - 不自造 5 个封闭 `calc.mjs` 公式之外的数值推理；不接管 `tool.call.toolview` / 空白 `input.dock` / `document.actions`（3/3）。

## Decisions

1. **只读 `detail=studio` 投影（`src/cockpit/studio.mjs`）**
   - 复用 `/bizsim/projection` 查询参数 `detail=studio`（不新增 HTTP 路由），按真实归档契约读取：
     - `basis/basis.json`（键名 `basis_id`）联表 `basis/BASIS.md` 的 `## Basis Items` 表格补充可读标题/数值/单位，上限 60 条并附 `truncated` 与 `counts`。
     - `basis/sources.json`（键名 `source_id`），上限 40 条。
     - `scenarios/model.json`（`derived[]`）联表 `scenarios/SCENARIOS.md` `## Derived Metrics` 补充 `formula_ref` / `unit` / `time_scope`，仅保留命中 `calc.mjs` 5 个已注册 `FORMULAS` 且所有入参均为 `basis.json` 有限数值的条目（绝不自造公式），配合 `numericBasis` 映射表。
     - `scenarios/SCENARIOS.md` `## Scenario Matrix`（上限 12）与 `panel/verdicts/*.json`（经 `panelVerdictClass` 归类，上限 12 席，字段截断至 240 字）及可选 `frame/GOAL.md` 约束/偏好条（上限 12）。
   - 所有文件通过 `caseFiles` / `readJsonObject` / `sectionTable` 读取；缺/坏文件写入 `errors[]` 并降级为空列表，永不抛 500。

2. **客户端同构只读 What-If 与回对话草稿桥接**
   - `what-if-calc.mjs` 精确镜像 `src/lib/calc.mjs` 中 5 个封闭公式（`calc.revenue.v1`、`calc.cac.v1`、`calc.ltv.v1`、`calc.runway.v1`、`calc.human_efficiency.v1`），并由 `tests/contracts/cockpit-studio.spec.mjs` 对两个模块逐公式交叉比对等价性。
   - 仅当 `studio.model.derived` 存在已注册公式且所有参数可解析为有限数时才渲染 `WhatIfLab`；无模型或早期阶段自动隐藏，不编造默认参数。
   - 滑杆 ±50% 试算仅存于 React 本地状态并醒目标注“本地只读试算 · 未写入案件状态”；点击「带参数回对话追问」或页面底/顶「回到对话拍板」仅调用 `props.inputActions?.setDraft(...)` 与 `props.openView?.('chat', '')`（缺省时降级隐藏），严禁自动发送或调用 `uiConversation`/`activate(`。

3. **DSH 原生视觉令牌、SVG 图表与 `HoverCard` 封装**
   - 所有 SVG 柱状/光谱图严格使用 `--dsw-alias-state-*` 与 `--dsw-alias-border-*`（零 hex），在暗色主题自动反转对比度，窄屏 960px 自动切换单列网格。
   - `DshHoverCard` 严格传递 `inline: true` + `grouped: true` 并包裹在 `DshHoverCardGroup` 内，防止窄栏/多卡场景向右溢出视口，同时保留按键 `:focus-visible` 与 `Escape` 关停。

4. **模块拆分与契约兼容**
   - 将新增样式、存储、同构计算、SVG 图表、主画布分别置于 `studio-styles.mjs`、`studio-store.mjs`、`what-if-calc.mjs`、`surfaces/charts.mjs`、`surfaces/decision-studio.mjs`，所有 `.mjs` 严格控制在 `<= 400` 行并在 `src/client/README.md` 登记；`surfaces/brief.mjs` 重新导出 `DecisionView` 与 `decisionDocument` 以维持既有导出与测试 100% 兼容。

## Alternatives

- **替代方案 A**：客户端直接读取并解析 Markdown 产物或全量扩展默认 `projection`。未采用：会膨胀 2s 轮询负载并把 Markdown 语法解析耦进浏览器包；按需 `detail=studio` 与 `useProcess` 保持一致。
- **替代方案 B**：引入 ECharts/Recharts 渲染敏感性图与仪表盘。未采用：会打破零第三方依赖与 `--dsw-*` 亮暗自适应约束。

## Risks / Trade-offs

- **旧测试文本匹配兼容**：`cockpit-documents.spec.mjs` 断言 `decisionDocument` 输出 `case-a`、`pricing holds`、`finance: too rich`、`churn sample (critical)`、`FINAL`、`SRC-1` 与带 `dateTime`/`title` 的相对 `<time>` 元素。新版 `decisionDocument` 保留全部语义板块与这些核心文案/元素，`studio` 为可选增强字段，缺省时完全正常渲染。
- **双语字典 400 行余量**：`dictionaries-zh.mjs` / `-en.mjs` 目前分别为 319 / 318 行，本次控制新增 `studio.*` 键在 ~55 条以内，保持单文件 `<= 380` 行且中英 100% 对等，避免额外拆分文件。
