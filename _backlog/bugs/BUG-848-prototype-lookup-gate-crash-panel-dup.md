---
status: 修就绪
opened: 2026-12-20
severity: P1
source: contract
fix: 2026-12-20-artifact-grammar-gate-integrity
family: artifact-grammar-gate-integrity
---

# BUG-848: `asText` 崩溃、`Object.prototype.toString` 被当成 gate 版本跳过、`what-if-calc` 原型崩溃、`panel` 漏检重复角色与缺 `- Run:`（限定项）

## 症状

门禁与计算器必须使用 `Object.hasOwn` 查表，安全处理 `{ toString: null }`，且校验专家组唯一 lens 与 `- Run:` 头。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

`basis.items[0].role = { toString: null }` 触发 `gate crashed: value.toString is not a function`；`runGate(r, 'toString/structure')` 把 `Object.prototype.toString` 函数文本拼进版本说明（`"legacy: skipped toString (requires vfunction toString() { [native code] }); this run is v12"`）；`computeWhatIfMetric('toString', {})` 抛 `formula.params is not iterable`；`checkPanel` 放行重复 `cfo` verdict 文件及缺失 `- Run:` 的 `panel/brief.md`。（限定：同用例中的 `smuggle` 与 `finMap` 子断言分别撞上夹具 `DEC-002` 与 `G11` 报错，已剔除。）

定位：[gates/basis.ts](../../packages/bizsim-pack/src/lib/gates/basis.ts#L201)（`checkBasis`）· [check.ts](../../packages/bizsim-pack/src/lib/check.ts#L161)（`runGate`）· [what-if-calc.ts](../../packages/bizsim-pack/src/client/contract/what-if-calc.ts#L43)（`computeWhatIfMetric`）· [gates/panel.ts](../../packages/bizsim-pack/src/lib/gates/panel.ts#L228)（`checkPanel`）

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C6` — Markdown 往返、门禁与投影自洽。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`[CONFIRMED] R1-40 [P1] basisCrash=["gate crashed: value.toString is not a function"] protoGateRet={...,"parts":[{"name":"toString","ok":true,"errors":[],"legacy":true,"note":"legacy: skipped toString (requires vfunction toString() { [native code] }); this run is v12"},...]} protoCalc="formula.params is not iterable" panel=true:[]`。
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

- 永久回归: `tests/lib/gates/round1-artifact-grammar-gates.spec.ts` :: gates and calculators stay total for prototype-shaped lookups and panel seat claims
- 必须保持绿色：既有 document / ledger / brief / gates 套件的合法输入与非越界路径。

## 红绿证据

尚未修复（状态 `调查中`）；`修就绪` / `已落修` 时补先红、后绿、变异与 reverse diff。

## 修复关联

- 本卡来源：`contract`（Round 1 动态猎虫，`[CONFIRMED]` 实测）。
- 建议迭代入口：[gates/basis.ts](../../packages/bizsim-pack/src/lib/gates/basis.ts#L201)（`checkBasis`）· [check.ts](../../packages/bizsim-pack/src/lib/check.ts#L161)（`runGate`）· [what-if-calc.ts](../../packages/bizsim-pack/src/client/contract/what-if-calc.ts#L43)（`computeWhatIfMetric`）· [gates/panel.ts](../../packages/bizsim-pack/src/lib/gates/panel.ts#L228)（`checkPanel`）
- 永久回归落点：`tests/lib/gates/round1-artifact-grammar-gates.spec.ts` :: gates and calculators stay total for prototype-shaped lookups and panel seat claims
