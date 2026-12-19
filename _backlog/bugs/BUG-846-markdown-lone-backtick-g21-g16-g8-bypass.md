---
status: 修就绪
opened: 2026-12-20
severity: P0
source: contract
fix: 2026-12-20-artifact-grammar-gate-integrity
family: artifact-grammar-gate-integrity
---

# BUG-846: G21 孤立反引号绕过未闭合注释检查、G16 作用域绕过与 G8 顺序不对称

## 症状

Markdown 注释/标题/字段解析必须满足 G8/G16/G21 不变量且与节顺序无关。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

孤立反引号（`` ` <!-- `` 或 `` `` `-->` ``）让解析器漏报 G21 且放行注释内伪造标题；`headerValue` 错误跨越 `##` 边界捕获后续 `#` 节字段；同一组 `##` 与 `###` 同名标题调换先后顺序时，一个返回 `"real"` 另一个报 `G8`。

定位：[document.ts](../../packages/bizsim-pack/src/lib/document.ts#L591)（`parseDocument`）

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C6` — Markdown 往返、门禁与投影自洽。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
- Track 5：`[CONFIRMED] R1-38 [P0] g21A=true g21B=true g16a=adopted g16b=adopted g8a="real" g8bErr="G8: heading \"Core conclusion\" appears under multiple parent sections"`
  - `PBT-1`：`unclosed-comment-no-G21-samples=5`，样本 `'"`\\r\\r\\\\| |``<!--<!--~~~"'`、`'"\\ntext \\\\`<!--## H"'`、`'"``\\\\\\\\|<!--|\\\\"'`。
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

- 永久回归: `tests/lib/gates/round1-artifact-grammar-gates.spec.ts` :: markdown comment, header and duplicate-heading grammar fail closed symmetrically
- 必须保持绿色：既有 document / ledger / brief / gates 套件的合法输入与非越界路径。

## 红绿证据

尚未修复（状态 `调查中`）；`修就绪` / `已落修` 时补先红、后绿、变异与 reverse diff。

## 修复关联

- 本卡来源：`contract`（Round 1 动态猎虫，`[CONFIRMED]` 实测）。
- 建议迭代入口：[document.ts](../../packages/bizsim-pack/src/lib/document.ts#L591)（`parseDocument`）
- 永久回归落点：`tests/lib/gates/round1-artifact-grammar-gates.spec.ts` :: markdown comment, header and duplicate-heading grammar fail closed symmetrically
