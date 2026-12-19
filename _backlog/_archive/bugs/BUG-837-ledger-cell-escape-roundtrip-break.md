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
review_note: backlog:prove-red BUG-837-ledger-cell-escape-roundtrip-break RED then GREEN; independent review subagent:artifact-gate-reviewer APPROVED
---

# BUG-837: `ledger.ts:cell()` 漏转义 `\r` / `<!--` 且 `appendFeedback` 允许跨列反引号破坏账本表格

## 症状

由 `bsim` 写入的账本必须能通过自身 Markdown 解析门禁（G4/G11/G12/G21）。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

`cell()` 未清理孤立 `\r`、未转义 `<!--`，且两列各自含单个反引号时在行内配对吞没 `|` 分隔符。

定位：[ledger.ts](../../packages/bizsim-pack/src/lib/ledger.ts#L75)（`cell`）· [ledger.ts](../../packages/bizsim-pack/src/lib/ledger.ts#L546)（`appendFeedback`）

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C6` — Markdown 往返、门禁与投影自洽。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
- Track 4：`[CONFIRMED] R1-29 [P0] errA="G21: an HTML comment is never closed" errB="G4: fence opened at line 6 is never closed" errB2="G12: table under document header has no delimiter row" errC="G11: table under document header row 1 has 5 cells, header has 8" askDeny=BIZSIM_CHECKPOINT_ASK_GUARD_DENIED`
  - `PBT-4`：`FB ("see \`a", "see \`b") -> G11: table under document header row 1 has 5 cells, header has 8`；`FB ("open <!-- c", "ok") -> G21: an HTML comment is never closed`；`FB ("line1\rline2", "ok") -> G11: ...`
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

- 永久回归: `tests/lib/gates/round1-artifact-grammar-gates.spec.ts` :: ledger cell escapes markdown structure and normalizes CR without breaking self-reads
- 必须保持绿色：既有 document / ledger / brief / gates 套件的合法输入与非越界路径。

## 红绿证据

- 先红: 修复前 note 'see <!-- draft' 触发 G21；'ok\r```' 触发 G4；'line1\rline2' 触发 G12；feedback 两列单反引号触发 G11；Round 1 C6 探针与命名回归均被观察到。
- 后绿: 修复后该命名回归通过；`tests/lib/gates/round1-artifact-grammar-gates.spec.ts` 7/7 通过，相邻 gates + 4 个 method 规格 + run-record/human-control/state 25 files 353 tests 通过（命令见 tasks.md）。
- 变异: `pnpm backlog:prove-red BUG-837-ledger-cell-escape-roundtrip-break` RED then GREEN（下方 reverse patch 只回退本卡修复）。

````diff
diff --git a/packages/bizsim-pack/src/lib/ledger.ts b/packages/bizsim-pack/src/lib/ledger.ts
index 518cb4ce..d3356636 100644
--- a/packages/bizsim-pack/src/lib/ledger.ts
+++ b/packages/bizsim-pack/src/lib/ledger.ts
@@ -73,13 +73,7 @@ export interface AppendFeedbackInput {
 }
 
 function cell(value: unknown): string {
-  return asText(value)
-    .replaceAll('\\', '\\\\')
-    .replaceAll('|', '\\|')
-    .replaceAll('`', '\\`')
-    .replaceAll('<!--', '&lt;!--')
-    .replaceAll('-->', '--&gt;')
-    .replace(/[\r\n]+/g, ' ')
+  return asText(value).replaceAll('\\', '\\\\').replaceAll('|', '\\|').replaceAll(/\r?\n/g, ' ')
 }
 
 const FEEDBACK_FILE = 'human/FEEDBACK.md'
````

## 修复关联

- 本卡来源：`contract`（Round 1 动态猎虫，`[CONFIRMED]` 实测）。
- 建议迭代入口：[ledger.ts](../../packages/bizsim-pack/src/lib/ledger.ts#L75)（`cell`）· [ledger.ts](../../packages/bizsim-pack/src/lib/ledger.ts#L546)（`appendFeedback`）
- 永久回归落点：`tests/lib/gates/round1-artifact-grammar-gates.spec.ts` :: ledger cell escapes markdown structure and normalizes CR without breaking self-reads
