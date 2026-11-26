---
status: 调查中
opened: 2026-11-27
severity: P1
fix: none
---

# BUG-286: 简报正文中两个美元货币符号触发 KaTeX 公式误解析与加粗破坏

## 症状

商业分析简报结论或正文中同时包含美元金额（如 `$12k/mo`）与另一处 `$`（例如 `$k=0.05$` 或第二个金额 `$50k`）时，在真实 DSH 宿主上渲染出的 Hero 结论被错误当作行内 LaTeX 数学公式处理，显示为：

`Cash runway supports a capped pilot (12k/mo); keep * *stop - loss * *at k=0.05$.`

不仅货币 `$12k/mo` 的 `$` 符号被吞掉、连带中间全句变成斜体数学公式，`keep **stop-loss**` 的 Markdown 加粗语法也被拆碎成 `* *stop - loss * *`。

## 根因

- **Trigger → Mechanism → Symptom**: `packages/bizsim-pack/src/client/dsh-primitives.mjs` 的 `DshMarkdown`（被 `surfaces/brief.mjs` 的 `briefDocument` 和全屏「决策」视图的 Hero 理由段落调用）直接将原始文本原样传给宿主 `PRIMITIVES.MarkdownText`。宿主 `MarkdownText` 默认开启了 `$ ... $` 行内数学解析（remark-math / KaTeX），且未对商业文本中的 `$数字` 货币写法做转义或隔离，导致同一段落内出现两个 `$` 即把整段中间文字误判为公式块。
- **Adjacent boundaries**: 数学/财务公式写法（例如明确的 `$$...$$` 块公式或标准非货币前置空格 `$x = ...$` 公式，若有使用）应尽量可用，但商业计划与决策简报文本中高频出现的货币前缀（`$12k`, `$500,000`, `US$...`）必须稳定呈现为纯文本货币符号而不能破坏周围 Markdown 格式。
- **Falsifiable observation**: 若将 `$` 后紧跟数字的货币格式在送入 `DshMarkdown`（或简报序列化展示前）做转义/安全处理并在真实宿主渲染截图里看到 `$12k/mo` 与加粗 `stop-loss` 原样恢复，则本根因成立。

## 复现

1. 在任一案件的 `DECISION.json` `call.reason`（或简报文本）写入 `"Cash runway supports a capped pilot ($12k/mo); keep **stop-loss** at $k=0.05$."`。
2. 在真实 DSH Web GUI 中打开该案右侧 `BizSim` 简报或中栏全屏「决策」标签页。
3. 观察 Hero 卡片首段正文（实机截图证据：`runtime/e2e/audit/wave3/01-live-active-brief-and-ambient.png`、`wave3/03-live-final-preview.png`、`wave3c/01-decision-full-dark.png`）。

## 本该红的检查

- `probes/e2e/dom-replay.mjs` 的无模型回放测试夹具文本中未包含多个 `$` 金额，且测试环境不运行宿主完整 `MarkdownText` KaTeX 管线，仅回退 `<p>`，因此未拦截该真实渲染失真。

## 修复编组

- 编组: solo
- 不并组: 属于 `DshMarkdown`（`packages/bizsim-pack/src/client/dsh-primitives.mjs`）宿主渲染适配边界。

## 修好判据

- 包含多处 `$12k` / `$500k` 等美元货币写法的简报文本在真实 DSH 宿主 `MarkdownText` 中不再触发误 KaTeX 解析，Markdown 加粗/列表格式保持完好；同时不破坏其他合法文本转义。
- 永久回归: `tests/contracts/cockpit-client.spec.mjs` :: `DshMarkdown preserves currency dollar signs without hijacking prose bolding`

## 红绿证据

- 待修复阶段补齐。

## 修复关联

- `packages/bizsim-pack/src/client/dsh-primitives.mjs`（`DshMarkdown`）
- `packages/bizsim-pack/src/client/surfaces/brief.mjs`（`briefDocument`）
