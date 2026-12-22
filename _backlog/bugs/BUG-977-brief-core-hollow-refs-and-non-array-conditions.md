---
status: 调查中
opened: 2026-12-23
severity: P1
source: contract
fix: none
family: round6-brief-contract
---

# BUG-977: `brief-core.ts` accepts hollow `verified` crux `refs` and non-array `instrument.validation.conditions`

## 症状

`validateBrief()` 对以下两类明显无效的 `DECISION.json` 返回空错误 `errors: []`：
1. `crux` 条目 `status: "verified"` 但 `refs` 为 `[""]` 或 `[null, 123]`（甚至在 `decision_review` 下也通过）。
2. `instrument.validation.conditions` 为非数组字符串 `"none"`：在 `conditional_go` 下 `validateBrief` 放行，而 `adoptionGuardsOpen` / `checkBrief` 报错 `instrument.validation.conditions must be an array; found string`（validator 与 guard consumer 契约漂移）；在 `go` 下 `checkBrief` 也会放行。

## 根因

`packages/bizsim-pack/src/lib/brief-core.ts` 中：
1. `validateCrux` 仅判断 `array(item.refs).length === 0`，未验证数组元素是否为非空字符串。
2. `validateInstrument` 对 `validation.conditions` 直接调用 `array(validation.conditions)`，将非数组值静默吞没为 `[]`，与 `adoptionGuardsOpen` 的 fail-closed 类型检查不一致。

Boundary：合法的 `refs: ["B-001"]`、缺省或 `null` 的 `conditions`、`conditions: []` 必须继续通过。

## 复现

在有效 `decision_review` brief 副本上调用 `validateBrief(brief, { runType: 'decision_review', state })` 与 `runGate(dir, 'brief')`：

1. `brief.crux = [{ id: 'K1', claim: 'Margin holds', why: 'key', status: 'verified', refs: [''] }]`
   → 观察：`validateBrief.errors` 为 `[]`（预期：报告空引用错误）
2. `brief.crux = [{ id: 'K1', claim: 'Margin holds', why: 'key', status: 'verified', refs: [null, 123] }]`
   → 观察：`validateBrief.errors` 为 `[]`（预期：报告非法引用错误）
3. `brief.call.recommendation = 'conditional_go'`, `brief.instrument.validation.conditions = 'none'`
   → 观察：`validateBrief.errors` 为 `[]`，而 `runGate(dir, 'brief')` 报 `"cannot verify adoption guards: instrument.validation.conditions must be an array; found string"`
4. `brief.call.recommendation = 'go'`, `brief.instrument.validation.conditions = 'none'`
   → 观察：`validateBrief.errors` 为 `[]`（预期：报告 `conditions must be an array`）

## 本该红的检查

`tests/lib/gates/brief.e2e.ts` 未覆盖 `refs: [""]` / `[null]` 和非数组 `instrument.validation.conditions` 在 `validateBrief` 层面的断言。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/lib/gates/round2-brief-roundtrip.spec.ts` :: `validateBrief rejects hollow crux refs and non-array validation conditions`

## 红绿证据

待调查与修复。

## 修复关联

- `packages/bizsim-pack/src/lib/brief-core.ts` (`validateCrux`, `validateInstrument`, `adoptionGuardsOpen`)
- `tests/lib/gates/brief.e2e.ts`
