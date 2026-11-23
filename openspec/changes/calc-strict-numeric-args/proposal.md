# Proposal: calc-strict-numeric-args

## Why

- `BUG-246`: `packages/bizsim-pack/src/lib/calc.mjs#computeMetric` validates parameter inputs with `Number(values[param])` and `!Number.isFinite(value)`, causing JavaScript to silently coerce `null`, `""`, whitespace strings, `false`, `[]` to `0` and `true` to `1` instead of rejecting them as non-numeric.

## 可观察断言

- 入口: `computeMetric(formulaRef, values)`（`packages/bizsim-pack/src/lib/calc.mjs`）
- 看到: 当 `values[param]` 为 `null`、`""`/`"   "`、`true`/`false`、`[]`/`{}`，或 `values` 非纯对象时，显式抛出 `not numeric` / 参数错误，不再静默按 `0` 或 `1` 计算。
- 反例: 若回退参数类型检查，`tests/lib/method/calc.spec.mjs` 对应回归用例变红。

## What Changes

- `packages/bizsim-pack/src/lib/calc.mjs`: enforce strict finite number or non-empty numeric string checks in `computeMetric` (sharing parsing semantics with `numericBasisValues`) and require `values` to be a plain record.
- `tests/lib/method/calc.spec.mjs`: add `computeMetric rejects null, empty string, boolean, and array parameters as not numeric`.
- 明确不做：不改变合法有限数字（含 `0`）与可解析有限数字字符串（如 `"10"` / `"0"`）的精度与公式输出，不改变 `numericBasisValues` 对规则/文本条目跳过的行为。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `run-protocol`: require `computeMetric` to reject non-numeric coercion inputs (`null`, empty/blank strings, booleans, arrays, objects) cleanly.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/calc.mjs`, `tests/lib/method/calc.spec.mjs`
- Compatibility: finite numbers and non-empty numeric strings produce identical results.
- Acceptance: `node --test tests/lib/method/calc.spec.mjs tests/cli/calc.e2e.mjs tests/lib/gates/scenario.spec.mjs`, `pnpm backlog:prove-red BUG-246-compute-metric-coerces-null-empty-bool-to-number`.

## Decomposition

- source_issue: `BUG-246-compute-metric-coerces-null-empty-bool-to-number`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: solo bug fix in `calc.mjs`.
- not_split_because: one card, one deterministic calculator helper.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/calc.mjs`
- seam: protocol
- bounded question: Does `computeMetric` reject `null`, empty/whitespace strings, booleans, arrays, and objects without JS numeric coercion?
- adjacent contracts: `numericBasisValues` (`calc.mjs`), `scenario` gate, `bsim calc`.
- evidence seam: `tests/lib/method/calc.spec.mjs`.
- not in scope: CLI JSON object reader checks (`BUG-236`).
- triggered policies: `openspec/policies/evidence-and-claims.md`, `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/calc.mjs`
- discovery entry: `tests/lib/method/calc.spec.mjs`
- earliest capture layer: `tests/lib/method/calc.spec.mjs` (`spec`)
