---
status: 已修
opened: 2026-12-23
severity: P1
source: contract
fix: round7-host-fences-and-session-lifecycle
family: round7-prototype-key-lookup
review: agent
reviewed: 2026-12-23
reviewer: subagent:8c6c6969-6188-4eaf-bdc4-11d845269dc6
review_note: backlog:prove-red BUG-1073-answers-proto-lookup RED -> GREEN; APPROVED by subagent:8c6c6969-6188-4eaf-bdc4-11d845269dc6
---

# BUG-1073: readOperatorAnswerBatch performs bare bracket lookup data.answers[question.id]

## 症状

If `question.id` is `"__proto__"` and `Object.prototype` carries `custom`/`selected`, `readOperatorAnswerBatch` accepts a forged operator answer batch even when `data.answers` is `{}`.

## 根因

`packages/bizsim-pack/src/hitl/answers.ts` (`readOperatorAnswerBatch`) reads `data.answers[question.id]` without `Object.hasOwn(data.answers, question.id)`. Boundary: own keys in `data.answers` continue resolving normally.

## 复现

`human/ANSWERS.json` = `{"schema":1,"operatorSupplied":true,"answers":{}}`; set `Object.prototype.custom = "INJECTED"`:
- `readOperatorAnswerBatch(run, [{ id: "__proto__", question: "q", options: [] }])` → `{"answers":[{"id":"__proto__","selected":[],"custom":"INJECTED"}]}`.

## 本该红的检查

缺少针对 `hitl/answers.ts` 的原型键（`__proto__`/`constructor`/`toString`）负向测试。

## 修复编组

- 编组: cluster
- 共同契约: Keyed lookups against untrusted or external string keys (`question.id`, gate/phase/decision names) must use `Object.hasOwn` or `Map` rather than bare object bracket indexing.
- 同组: BUG-1073, BUG-1093

## 修好判据

- 永久回归: `tests/lib/host/round7-host-fences.spec.ts` :: `rejects prototype keys in readOperatorAnswerBatch`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "rejects prototype keys in readOperatorAnswerBatch" tests/lib/host/round7-host-fences.spec.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1073-answers-proto-lookup`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/hitl/answers.ts a/packages/bizsim-pack/src/hitl/answers.ts
index 7d19aa46..cd1ef7ae 100644
--- b/packages/bizsim-pack/src/hitl/answers.ts
+++ a/packages/bizsim-pack/src/hitl/answers.ts
@@ -30,7 +30,6 @@ export function readOperatorAnswerBatch(runDir: unknown, questions: unknown): Op
   const answers: OperatorAnswerEntry[] = []
   for (const question of questionItems) {
     if (!isRecord(question) || typeof question.id !== 'string' || question.id.length === 0) return null
-    if (!Object.hasOwn(data.answers, question.id)) return null
     const entry = data.answers[question.id]
     if (!isRecord(entry)) return null
     const selected: string[] = []
```

## 修复关联

- `tests/lib/host/round7-host-fences.spec.ts`
- fix change: `round7-host-fences-and-session-lifecycle`
- `packages/bizsim-pack/src/hitl/answers.ts` (`readOperatorAnswerBatch`)
- 来源：Round 7 Hunter #1。
