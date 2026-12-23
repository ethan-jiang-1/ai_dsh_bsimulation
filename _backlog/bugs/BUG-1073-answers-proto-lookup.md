---
status: 调查中
opened: 2026-12-23
severity: P1
source: contract
fix: none
family: round7-prototype-key-lookup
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

- 永久回归: `tests/hitl/hitl.spec.ts` :: `rejects prototype keys in readOperatorAnswerBatch`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `packages/bizsim-pack/src/hitl/answers.ts` (`readOperatorAnswerBatch`)
- 来源：Round 7 Hunter #1。
