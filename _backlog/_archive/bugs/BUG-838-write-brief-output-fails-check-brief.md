---
status: 已修
opened: 2026-12-20
severity: P0
source: contract
fix: 2026-12-20-artifact-grammar-gate-integrity
family: artifact-grammar-gate-integrity
review: agent
reviewed: 2026-12-20
reviewer: subagent:artifact-gate-reviewer
review_note: backlog:prove-red BUG-838-write-brief-output-fails-check-brief RED then GREEN; independent review subagent:artifact-gate-reviewer APPROVED
---

# BUG-838: `writeBrief()` 提交无法通过 `checkBrief()` 的 `ASSESSMENT.md`（G11 / G15）

## 症状

生成器写出的正式简报必须自洽通过 `checkBrief`。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

跨列反引号（`margin \`a` 与 `calc \`b`）触发 `G11` 7 列塌缩为 1 列；两条不同 `gap` 前缀重复（`CAC: Q1` / `CAC: Q2`）触发 `G15` 重复键，而 `writeBrief` 仍返回 `ok: true` 落盘。

定位：[brief-render.ts](../../packages/bizsim-pack/src/lib/brief-render.ts#L310)（`writeBrief`）

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C6` — Markdown 往返、门禁与投影自洽。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`[CONFIRMED] R1-30 [P0] wA=true cA=false:["ASSESSMENT.md: G11: table under \"What would change the answer\" row 1 has 1 cells, header has 7"] wB=true cB=false:["ASSESSMENT.md: G15: scope \"what we don't know\" repeats \"cac\""]`。
```

## 本该红的检查

- 现有 document / ledger / brief / gates 套件没有覆盖这些字符、畸形输入或 prototype key；`writeBrief` → `checkBrief` 的自洽负测缺失。
- 修就绪时须先在建议泳道（`tests/lib/gates / tests/lib/run`）加负控红测；现有测试全部绿但未拦住本卡输入。

## 修复编组

- 编组: cluster
- 共同契约: Every BizSim-authored artifact round-trips through one fail-closed Markdown grammar and every gate is total, rechecks authored evidence, and looks up definitions as own keys.
- 同组: BUG-837-ledger-cell-escape-roundtrip-break, BUG-838-write-brief-output-fails-check-brief, BUG-845-run-gate-uncaught-exception-and-path-leak, BUG-846-markdown-lone-backtick-g21-g16-g8-bypass, BUG-847-brief-digest-forgery-and-reviewed-gate-skip, BUG-848-prototype-lookup-gate-crash-panel-dup, BUG-849-scenario-gate-duplicate-metric-studio
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/lib/gates/round1-artifact-grammar-gates.spec.ts` :: writeBrief renders change and gap cells that checkBrief accepts
- 必须保持绿色：既有 document / ledger / brief / gates 套件的合法输入与非越界路径。

## 红绿证据

- 先红: 修复前 writeBrief wA=true 而 checkBrief false（G11 row 1 has 1 cells, header has 7）；两条 CAC: gap 使 wB=true 而 cB=false（G15 repeats "cac"）；Round 1 C6 探针与命名回归均被观察到。
- 后绿: 修复后该命名回归通过；`tests/lib/gates/round1-artifact-grammar-gates.spec.ts` 7/7 通过，相邻 gates + 4 个 method 规格 + run-record/human-control/state 25 files 353 tests 通过（命令见 tasks.md）。
- 变异: `pnpm backlog:prove-red BUG-838-write-brief-output-fails-check-brief` RED then GREEN（下方 reverse patch 只回退本卡修复）。

````diff
diff --git a/packages/bizsim-pack/src/lib/brief-render.ts b/packages/bizsim-pack/src/lib/brief-render.ts
index 9b773133..db694255 100644
--- a/packages/bizsim-pack/src/lib/brief-render.ts
+++ b/packages/bizsim-pack/src/lib/brief-render.ts
@@ -136,13 +136,10 @@ function renderCrux(brief: DecisionBrief): string {
 /** One table cell: a pipe is data (G10 `\|`), and a newline cannot break the row. */
 function cell(value: unknown): string {
   return asText(value)
     .replace(/\\/g, '\\\\')
     .replace(/\|/g, '\\|')
-    .replace(/`/g, '\\`')
-    .replaceAll('<!--', '&lt;!--')
-    .replaceAll('-->', '--&gt;')
     .replace(/[\r\n]+/g, ' ')
 }
 
 function renderChange(brief: DecisionBrief): string {
   const rows = array(brief.change).filter(isRecord).map((item) => {
@@ -183,12 +180,11 @@ function renderGaps(brief: DecisionBrief): string {
     const prefix = `${kind}:`
     const route = kind && rawRoute.toLowerCase().startsWith(prefix.toLowerCase())
       ? rawRoute.slice(prefix.length).trimStart()
       : rawRoute
     const criticalTag = item.critical ? ' (critical)' : ''
-    const gap = asText(item.gap).replace(/^(\s*[A-Za-z_][A-Za-z0-9_-]*\s*):/, '$1\\:')
-    return `- ${gap}${criticalTag} — ${asText(item.impact)}; owner ${asText(item.owner)}; route ${kind}:${route}; due ${asText(item.due)}`
+    return `- ${asText(item.gap)}${criticalTag} — ${asText(item.impact)}; owner ${asText(item.owner)}; route ${kind}:${route}; due ${asText(item.due)}`
   }).join('\n') || '- none'
 }
 
 function renderInstrument(brief: DecisionBrief): string {
   const instrument = brief.instrument ?? {}
````

## 修复关联

- 本卡来源：`contract`（Round 1 动态猎虫，`[CONFIRMED]` 实测）。
- 建议迭代入口：[brief-render.ts](../../packages/bizsim-pack/src/lib/brief-render.ts#L310)（`writeBrief`）
- 永久回归落点：`tests/lib/gates/round1-artifact-grammar-gates.spec.ts` :: writeBrief renders change and gap cells that checkBrief accepts
