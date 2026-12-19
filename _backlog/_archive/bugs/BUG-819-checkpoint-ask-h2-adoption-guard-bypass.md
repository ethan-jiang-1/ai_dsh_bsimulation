---
status: 已修
opened: 2026-12-20
severity: P1
source: contract
fix: 2026-12-20-h2-adoption-option-classification
family: none
review: agent
reviewed: 2026-12-20
reviewer: subagent:hostguard-reviewer
review_note: backlog:prove-red BUG-819-checkpoint-ask-h2-adoption-guard-bypass RED then GREEN; independent review subagent:hostguard-reviewer APPROVED
---

# BUG-819: `checkpointAskDecision` H2 采纳守卫可通过选项 `value: '1'` 或文案绕过

## 症状

H2 采纳条件未满足时禁止通过问答卡片放行采纳。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

匹配分支未覆盖数值型/别名 `value: '1'` 及含 `(no revision needed)` 措辞的标签。

定位：[egress.ts](../../packages/bizsim-pack/src/hitl/egress.ts#L1422)（`checkpointAskDecision`）

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C2` — 多 Agent / 只读隔离与守卫顺序。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`[CONFIRMED] R1-10 [P1] baseline=BIZSIM_CHECKPOINT_ASK_GUARD_DENIED bypassVal=null bypassRev=null`。
```

## 本该红的检查

- 现有 `role-guard` / `checkpointAskDecision` / retry-breaker 套件没有覆盖这个路径（`ownedVerdicts` 执行前登记、只读会话委托、选项文案或守卫注册顺序）；缺负控红测。
- 修就绪时须先在建议泳道（`tests/hitl/egress.spec.ts / tests/lib/host`）加负控红测；现有测试全部绿但未拦住本卡输入。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/hitl/round1-host-guard-boundary.spec.ts` :: H2 adopt option value and label synonyms still run the adoption guard
- 必须保持绿色：既有 `tests/hitl/write-fence-matrix.spec.ts`、`tests/hitl/egress.spec.ts`、`tests/hitl/bash-differential.e2e.ts`、`tests/lib/host/host-role-guards.spec.ts` 的合法读写与角色边界样本，以及普通 `work/` 写入。

## 红绿证据

- 先红: 修复前 H2 adopt 选项 value: "1" 与 label "1. Adopt (no revision needed)" 都让 checkpointAskDecision 返回 null，绕过 adoption guard；首轮 `tests/hitl/round1-host-guard-boundary.spec.ts` 11/11 红。
- 后绿: 修复后该命名回归通过；`tests/hitl` 与 `tests/lib/host` 全量 21 files / 214 tests 通过。
- 变异: `pnpm backlog:prove-red BUG-819-checkpoint-ask-h2-adoption-guard-bypass` RED then GREEN（下方 reverse patch 只回退本卡修复）。

````diff
diff --git a/packages/bizsim-pack/src/hitl/egress.ts b/packages/bizsim-pack/src/hitl/egress.ts
index 1725ccd1..867d7f55 100644
--- a/packages/bizsim-pack/src/hitl/egress.ts
+++ b/packages/bizsim-pack/src/hitl/egress.ts
@@ -1408,7 +1357,7 @@ function reservedCheckpointKind(id: string): ReservedCheckpointKind | null {
 }
 
 function classifyAskOptionText(raw: string): 'adopt' | 'non_adopt' | 'unknown' {
-  const text = raw.trim().replace(/\bno\s+(?:revision|revise|revisions|amend(?:ment)?)(?:\s+needed)?\b/gi, '')
+  const text = raw.trim()
   if (/\b(?:revise|revision|amend)\b|修订后采纳|修订/i.test(text)) return 'non_adopt'
   if (/^(?:\d+[.)]\s*)?(?:(?:choose an alternative|alternative|reject|stop)\b|选替代|拒绝|停)/i.test(text)) return 'non_adopt'
   if (/\badopt\b|采纳/i.test(text)) return 'adopt'
@@ -1424,6 +1373,7 @@ function questionOffersAdopt(question: Record<string, unknown>): boolean {
     const val = asText(opt.value).toLowerCase()
     const proto = asText(opt.protocol_option).toLowerCase()
     if (val === 'adopt' || proto === 'adopt') return true
+    if (val !== '' || proto !== '') return false
     return classifyAskOptionText(asText(opt.label)) === 'adopt'
   })
 }
````

## 修复关联

- 本卡来源：`contract`（Round 1 动态猎虫，`[CONFIRMED]` 实测）。
- 建议迭代入口：[egress.ts](../../packages/bizsim-pack/src/hitl/egress.ts#L1422)（`checkpointAskDecision`）
- 永久回归落点：`tests/hitl/round1-host-guard-boundary.spec.ts` :: H2 adopt option value and label synonyms still run the adoption guard
