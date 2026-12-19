---
status: 已修
opened: 2026-12-20
severity: P1
source: contract
fix: 2026-12-20-artifact-grammar-gate-integrity
family: artifact-grammar-gate-integrity
review: agent
reviewed: 2026-12-20
reviewer: subagent:artifact-gate-reviewer
review_note: backlog:prove-red BUG-849-scenario-gate-duplicate-metric-studio RED then GREEN; independent review subagent:artifact-gate-reviewer APPROVED
---

# BUG-849: `scenario` 门禁放行重复/缺失 `metric_id`，Studio 投影原样展示伪造指标值 `999999999`

## 症状

`scenarios/model.json` 中重复 `metric_id` 或缺失 `metric_id` 的篡改条目不得通过 `scenario` 门禁并污染 Studio。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

按 Markdown 行检索映射时未核查 `model.json` 内部冗余/无 ID 条目，导致 `gSc=true` 且 Studio 渲染出 `[["M1",999999999],["M1",1],["calc.runway.v1",888888888]]`。

定位：[methods/what-if.ts](../../packages/bizsim-pack/src/lib/methods/what-if.ts#L384)（`buildWhatIfStudioModel`）

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C6` — Markdown 往返、门禁与投影自洽。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`[CONFIRMED] R1-41 [P1] gSc=true:[] studioOutputs=[["M1",999999999],["M1",1],["calc.runway.v1",888888888]] studioErrors=[]`。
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

- 永久回归: `tests/lib/gates/round1-artifact-grammar-gates.spec.ts` :: scenario gate and studio reject duplicate or missing metric ids
- 必须保持绿色：既有 document / ledger / brief / gates 套件的合法输入与非越界路径。

## 红绿证据

- 先红: 修复前 scenario gate gSc=true:[]，Studio 输出 999999999 / 重复 M1 / 无 id 的 888888888；Round 1 C6 探针与命名回归均被观察到。
- 后绿: 修复后该命名回归通过；`tests/lib/gates/round1-artifact-grammar-gates.spec.ts` 7/7 通过，相邻 gates + 4 个 method 规格 + run-record/human-control/state 25 files 353 tests 通过（命令见 tasks.md）。
- 变异: `pnpm backlog:prove-red BUG-849-scenario-gate-duplicate-metric-studio` RED then GREEN（下方 reverse patch 只回退本卡修复）。

````diff
diff --git a/packages/bizsim-pack/src/lib/methods/what-if.ts b/packages/bizsim-pack/src/lib/methods/what-if.ts
index c4ca5b61..caa76843 100644
--- a/packages/bizsim-pack/src/lib/methods/what-if.ts
+++ b/packages/bizsim-pack/src/lib/methods/what-if.ts
@@ -219,16 +219,7 @@ function checkDerivedV6(runDir: string, text: string, errors: string[]): void {
       errors.push(`scenarios/model.json derived[${index}] must be an object`)
       continue
     }
-    const metricId = typeof entry.metric_id === 'string' ? entry.metric_id.trim() : ''
-    if (!metricId) {
-      errors.push(`scenarios/model.json derived[${index}] has no metric_id`)
-      continue
-    }
-    if (entries.has(metricId)) {
-      errors.push(`scenarios/model.json derived metric ${metricId} is duplicated`)
-      continue
-    }
-    entries.set(metricId, entry)
+    if (typeof entry.metric_id === 'string') entries.set(entry.metric_id, entry)
   }
   const basisData = basisInputs(runDir, errors)
   const seen = new Set<string>()
@@ -389,16 +380,6 @@ function deriveMetricLabel(
   return clipStudioText(SHARED_METRIC_LABELS[formulaRef] || metricId || formulaRef, 80)
 }
 
-function repeatedDerivedMetricIds(rawDerived: readonly unknown[]): Set<string> {
-  const counts = new Map<string, number>()
-  for (const entry of rawDerived) {
-    if (!isRecord(entry)) continue
-    const metricId = clipStudioText(entry.metric_id ?? '', 64)
-    if (metricId) counts.set(metricId, (counts.get(metricId) ?? 0) + 1)
-  }
-  return new Set([...counts].filter(([, count]) => count > 1).map(([id]) => id))
-}
-
 /** Project read-only `what-if` derived metrics and numeric Basis subset for Decision Studio. */
 export const buildWhatIfStudioModel: NodeSimulationMethod['buildStudioModel'] = createStudioModelProjector(
   DEFAULT_SIMULATION_METHOD,
@@ -428,13 +409,11 @@ export const buildWhatIfStudioModel: NodeSimulationMethod['buildStudioModel'] =
       }
     }
     const rawDerived = Array.isArray(doc.derived) ? doc.derived : []
-    const repeatedMetricIds = repeatedDerivedMetricIds(rawDerived)
     const derived: StudioDerivedMetric[] = []
     const referencedNumeric: Record<string, number> = {}
     for (const entry of rawDerived) {
       if (!isRecord(entry)) continue
       const metricId = clipStudioText(entry.metric_id ?? '', 64)
-      if (!metricId || repeatedMetricIds.has(metricId)) continue
       const md: MetricMdMeta = mdById.get(metricId) ?? {}
       const formulaRef = clipStudioText(entry.formula_ref || md.formula_ref || '', 64)
       if (!Object.prototype.hasOwnProperty.call(FORMULAS, formulaRef)) continue
````

## 修复关联

- 本卡来源：`contract`（Round 1 动态猎虫，`[CONFIRMED]` 实测）。
- 建议迭代入口：[methods/what-if.ts](../../packages/bizsim-pack/src/lib/methods/what-if.ts#L384)（`buildWhatIfStudioModel`）
- 永久回归落点：`tests/lib/gates/round1-artifact-grammar-gates.spec.ts` :: scenario gate and studio reject duplicate or missing metric ids
