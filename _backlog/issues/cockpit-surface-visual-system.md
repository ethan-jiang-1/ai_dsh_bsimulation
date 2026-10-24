# Issue: Cockpit 视觉体系与信息层级
> 立卡: 2026-10-24 | 状态: 推敲中 | 类型: Task | 毕业门: 未过 | 可关闭: 否

## 问题与期望结果

现在这页“能用”，但不像 DSH 自己的面板：

- 三张同权重卡片，hero、section、footer 没有层级；
- 1px border / 10px radius / `marginBottom`，不在 DSH 的 0.5px / 12–16px token 体系里；
- recommendation / confidence 只是文字，没有 `Tag` / 状态语义；
- `截至 2026-10-23T15:12:50.424Z` 直接暴露 ISO；
- loading / error / not_ready / legacy / degraded 只有一行字或一张 error 卡；
- tab chip 没有 16px mark，短标题和右侧 close 之间留一大段空白；
- Cases 页是纯文字卡片，没有 phase/readiness 的视觉区分。

期望：把它做成一页 **DSH 原生文档面板**，不是“网页卡片堆”：

- 38px header + 一条 hairline + 16px 内容 inset + 720px 阅读列；
- 一个 hero（我的判断）+ 两个 plain section（关键点 / 你的决定）+ sticky footer；
- 全部走 DSH token / primitives；light/dark、hover/focus、reduced motion 都成立；
- chip 用 `BizSimMark` 16px + 本地化标题，和 Files / Browser 的 chip 同节奏；
- Cases 用同一套 header / list / state，不另起一套卡片语言。

## 当前情况

- 所有样式都在 `client.js` 的 `TOKENS` / inline style 里；`Card` 只有 `marginBottom`，没有横向 inset。
- Brief 在 `client.js` 约 476 行，Cases 约 654 行，DecisionView 约 531 行；三者各自拼布局。
- DSH 已经有可直接用的东西：
  - `ui-primitives` 的 `Button`、`Tag`、`Tooltip`、`PathLabel`、`StateDot`、icons、`relativeTime`；
  - built-in Files 的 38px header、16px start inset、`overflow:auto` body；
  - Browser / Files 的 chip 是 `16px icon + 5px gap + label`；
  - `DocumentPreview` 自己 owns scroll，不靠外层 `.paneBody`。
- 滚动/裁切的根因已经拆到 BUG-001；本 issue 不重复修那个，只在 shell 之上做视觉与层级。

## Base note (2026-10-25)

The shape-v2/run-protocol split does not change the `cockpit` spec. This is a
`cockpit` presentation change: only observable copy/state/chip rules belong in
its delta; visual tokens stay implementation. Do not edit `run-protocol` or
`legacy-runs`. The `cockpit-ask-options` ask section rides in this change (that
card has 0 own change), so the change carries the ask list's observable behavior
as well as the shell/tokens.

## 未决问题

- 不为“用不用 primitives”再开选项：**用**。如果某个 primitive 在当前 boot manifest 里拿不到，就退回 token-styled 原生元素，不引入第二套设计系统。
- 不为“要不要 MarkdownText”再开选项：**MVP 不用**。brief 的段落是短 prose，保留可控的段落样式；代码/表格等以后需要再说。
- 不为“要不要复制摘要”再开选项：**MVP 不做**。先把“打开 FINAL”做扎实。

## 下一步

1. BUG-001 合并后，复用它的 `CockpitShell`。
2. 建一个 `cockpit-surface` change；同时承载 `cockpit-ask-options` 的 ask section（该卡 0 own change）；共享 shell/token 由 BUG-001/`cockpit-process` 复用，不把视觉合同并入 process。
3. 先做 390px 和 920px 两档的 before/after，再补 dark / hover / focus。
4. 最后更新 `packages/bizsim-pack/src/client/README.md` 和契约测试。

## 方案与取舍

- **布局**：38px header（mark + 标题 + level + readiness Tag + 相对时间 + refresh）；scroll body；内容 `max-width:720px`；ask 用 inset panel；FINAL 用 sticky footer。窄栏不横向滚动。
- **层级**：只有“我的判断”是填充 hero；关键点和你的决定用 hairline section；不再三张同权重卡。
- **语义**：`conditional_go` → warning、`go` → success、`no_go` → danger、`insufficient_evidence` → neutral；confidence 用文字 + 3 点 meter，不只靠颜色。
- **时间**：`relativeTime` + `Intl.DateTimeFormat`；保留完整 ISO 到 `title`。
- **状态**：loading 用 skeleton，不居中一行“正在读取…”；error 带 retry；not_ready / legacy / degraded 各有说明和 FINAL。
- **实现**：在 `apply(ctx)` 里注入一个 token-only `<style>`，class 前缀 `bizsim-`；不写 hex（现有测试会拦）；不修改 vendor；不加构建步骤。
- **取舍**：不追求“看起来像 dashboard”；右栏是文档，信息密度靠层级，不靠更多边框。

## 验收标准

- 390 / 575 / 920 宽，light/dark 各一张 before/after；无横向溢出。
- header 标题、level、Tag 距边缘 ≥ 12px；正文左右 inset ≥ 16px（宽面板内容列居中）。
- 所有颜色/圆角/边框来自 `--dsw-*` / `--dsh-*`；bundle 里无 hex。
- loading / error / not_ready / legacy / degraded 都有可读状态；FINAL 始终可达。
- chip 有 16px `BizSimMark`，zh `BizSim` / `案件`，en `BizSim` / `Cases`。
- hover / focus-visible / reduced motion 通过；`pnpm verify`、`pnpm test`、`pnpm openspec:check` 绿。
- 不改变只读边界；不新增写路径。

## Change map

- change_count: 1
- changes: `cockpit-surface`
- why_this_many: 1 个 `cockpit` presentation change 承载 shell/token、Brief/Cases 视觉和 `cockpit-ask-options` 的 ask section；不拆成多个视觉小 change。
- not_split_because: header / card / tag / state / ask 共用同一套 token 和 shell，拆开会产生两套样式。
- landing_order: 在 BUG-001 之后；与 `cockpit-process` 共享 shell 和 token，先落 Brief/Cases/ask，再让 process 复用。

## 落地关联

- change: `cockpit-surface` (planned)
- 队列: 4/5
