---
status: 已修
opened: 2026-12-22
severity: P2
source: contract
fix: 2026-12-22-placeholder-field-semantics
family: placeholder-field-semantics
review: agent
reviewed: 2026-12-22
reviewer: subagent:review-placeholders
review_note: Independent blocker-only review APPROVED at fb321e9e; backlog:prove-red BUG-951-plan-unknown-empty-owner-route-passes RED then GREEN; backlog:prove-red BUG-952-frame-question-placeholder-passes RED then GREEN; backlog:prove-red BUG-956-final-key-judgments-multiline-placeholder RED then GREEN; backlog:prove-red BUG-962-scenario-driver-formula-tbd-passes RED then GREEN.
---

# BUG-951: Plan gate accepts unknown with empty owner and route values

## 症状

一个真实 `decision_review` 候选计划通过 `runGate(dir,'plan')`。在 `KPI And Guardrails` 行的 `target / decision rule` 列写 `unknown — owner: ; route: `，owner 和 route 的冒号后都没有值，gate 仍返回 `ok:true, errors:[]`。同一行只写 `unknown`、或写 `unknown — owner: founder; route: TBD` 都会正确失败；有具体值 `unknown — owner: founder; route: PEV-C` 的正控通过。即产品只检查标签出现，不检查 unknown 的解除责任人和验证路径是否实际填写。

违反 [candidate-plan 合同：`unknown` 仅在有 `owner:` 和 `route:` 时接受，必需单元格须具体](../../openspec/specs/artifacts/candidate-plan/spec.md#L9-L16)。空的 owner／route 没有把未知变成可验证的计划行。

## 根因

`plan.ts` 的 `badCell` 对以 `unknown`／`未知` 开头的单元格只测试 `HAS_OWNER` 与 `HAS_ROUTE` 两个正则是否出现 `owner`／`route` 标签；它没有取出标签后的内容，也没有应用同一 gate 对普通 owner／route 列使用的占位符和空值谓词。因此 `owner: ;`、`route:` 与真正填了 who／how 的文本在这里等价。该缺陷是谓词只存在不取值的 false accept，不是 Markdown 表格解析失败。

边界：普通空 owner、`TBD`、`pending` 等在该 gate 已被拒绝，不能放松；`unknown — owner: founder; route: PEV-C` 以及原本不写 unknown 的 concrete 行必须继续通过。相邻的 `workstreams` owner、候选 `Objective And Boundary` 也出现同一 helper 的表征（owner 空值 control 在日志）；本卡以一个真实 KPI 单元格为主证，不把一个机制乘以多张卡。修复需统一“标签后有非占位内容”的语义，不能只加一个标签字符串。

## 复现

2026-12-22、`0fe378a5`、Node `v24.23.0`。探针用真实 `initRun(decision_review)`、`confirmFrame`、Basis、Scenarios、Assessment、`writeCandidate`、实际 ledger 的 `basis_authorize`／`review_route`／`candidate_selection`，再读真实 `candidates/C1/PLAN.md` 改变一个表格单元格，调用 `runGate(dir,'plan')`：

```sh
pnpm exec tsx runtime/tmp/round4-hunt/grammar-gates/plan-pass2-probe.ts
```

实跑输出在 `runtime/tmp/round4-hunt/grammar-gates/plan-pass2-probe.log`。目标行（保留完整表格其它行及列）：

```text
baseline draft                                            ok:true
KPI target unknown — owner: founder; route: PEV-C         ok:true
KPI target unknown                                          ok:false  "unknown needs owner: and route: in target / decision rule"
KPI target unknown — owner: ; route:                        ok:true
KPI target unknown — owner: founder; route: TBD             ok:false  same diagnostic
```

`unknown` 单独与 `route: TBD` 的负控证明 gate 在执行、candidate 已选中、且其它列完整；空值见证不是因环境错误而通过。探针用官方 helper 与公开 gate，不是手工拼一个恒真行；只对隔离临时 case 写测试文本，未改产品文件。

## 本该红的检查

**缺失检查面：断言**。现有 plan 表测试了单独 `unknown` 缺标签、`TBD`、空 owner，以及有标签有内容的正控；没有让 `owner:`／`route:` 标签后接空字符串、空白或另一个占位符。只匹配标签出现会放过所有 box-ticking。回归应分别把两个字段置空／置 `TBD`，要求失败，并保留 concrete unknown 路由和普通具体值通过。

## 修复编组

- 编组: cluster
- 共同契约: 必填语义字段必须验证实际值；占位文本或只有标签没有内容不得当作已填写。
- 同组: BUG-951, BUG-952, BUG-956, BUG-962
- 不并组: BUG-953/960/961 是引用解析与文件种类；BUG-957 是 Coverage 路由闭集；BUG-949 是现金流单位，均不是占位值谓词。

## 修好判据

- 永久回归: `tests/lib/gates/round4-field-semantics.spec.ts` :: `PLAN unknown needs non-placeholder owner and route values`
- boundary：`unknown — owner: founder; route: PEV-C` 正控、仅 `unknown` 和路线 `TBD` 负控、concrete rows 及共享 `badCell` 的其它列保持；不另计其它字段。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "PLAN unknown needs non-placeholder owner and route values" tests/lib/gates/round4-field-semantics.spec.ts`（修复前/反向补丁）→ `unknown — owner: ; route: ` 被接受，断言失败；见 `runtime/logs/remediation-placeholder-red.log`。
- 后绿: 同一标题命令（修复后）→ 1 passed / 3 skipped；完整文件 4 passed。完整 test:spec 1699 passed、test:e2e 644 passed。
- 变异: `pnpm backlog:prove-red BUG-951-plan-unknown-empty-owner-route-passes` → RED then GREEN（反向补丁见下）。

```diff
diff --git b/packages/bizsim-pack/src/lib/gates/plan.ts a/packages/bizsim-pack/src/lib/gates/plan.ts
--- b/packages/bizsim-pack/src/lib/gates/plan.ts
+++ a/packages/bizsim-pack/src/lib/gates/plan.ts
@@ -47,20 +47,11 @@ const UNKNOWN_LEAD = /^(?:unknown(?=$|\b)|未知(?=$|[\s—–\-:：,，;；.。
 const HAS_OWNER = /(?:\bowner|负责人)\s*[:：]/i
 const HAS_ROUTE = /(?:\broute|路径|验证路径)\s*[:：]/i
 
-function labelledValue(text: string, label: RegExp): string | null {
-  const match = label.exec(text)
-  return match ? text.slice(match.index + match[0].length).split(/[;；,，]/)[0]?.trim() ?? '' : null
-}
-
 function badCell(value: unknown): boolean {
   const text = asText(value).trim()
   if (isPlaceholderText(text)) return true
   if (INLINE_PLACEHOLDER.test(text)) return true
-  if (UNKNOWN_LEAD.test(text)) {
-    const owner = labelledValue(text, HAS_OWNER)
-    const route = labelledValue(text, HAS_ROUTE)
-    return owner === null || route === null || isPlaceholderText(owner) || isPlaceholderText(route)
-  }
+  if (UNKNOWN_LEAD.test(text)) return !(HAS_OWNER.test(text) && HAS_ROUTE.test(text))
   return false
 }
 
```

## 修复关联

- fix change: `2026-12-22-placeholder-field-semantics`。`packages/bizsim-pack/src/lib/gates/plan.ts` 的 `badCell`、`labelledValue`、`HAS_OWNER`／`HAS_ROUTE` 和 `checkTable`；相邻调用是 candidate plan 的 KPI、workstreams 与 `Objective And Boundary`，共享四卡换值语义，未另计。
