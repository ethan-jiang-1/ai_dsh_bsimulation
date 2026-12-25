---
status: 修就绪
opened: 2026-12-25
severity: P1
source: gate
fix: round8-rule-enforcement-truth
family: loose-value-coercion
---

# BUG-1185: exemptionLockErrors calls .trim() on an unvalidated owner/expires; a numeric lock crashes baseline-guard, complexity and coverage gates

## 症状

tracked baseline 里 `"owner": 42` 让 `staticBaselineProblems`、`checkBaselineGuard`、
`complexityProblems`、`checkComplexity`、`coverageProblems` 全部抛
`TypeError: (entry.owner ?? "").trim is not a function`，而不是点名坏字段。
CHARTER §3：gate 应返回数据，不是 raw exception。在 `runAllGates` 里变成
`gate crashed: …`，可行动信息丢失。

```text
staticBaselineProblems THREW: TypeError: (entry.owner ?? "").trim is not a function
checkBaselineGuard THREW: TypeError: (entry.owner ?? "").trim is not a function
complexityProblems THREW: TypeError: (entry.owner ?? "").trim is not a function
checkComplexity gate THREW: TypeError: (entry.owner ?? "").trim is not a function
coverageProblems THREW: TypeError: (entry.owner ?? "").trim is not a function
```

## 根因

`checks/quality/coverage-gate.ts` 的 `exemptionLockErrors` 对 `entry.owner` / `entry.expires` 调
`.trim()`，类型声明只是 `string|undefined`，实际 caller 从 `JSON.parse` 传 `unknown`。
number/array/object 到达 `.trim()`。边界：缺失或非空字符串 owner 仍走正常 message。

owner: `checks/quality/coverage-gate.ts`（`exemptionLockErrors`）。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx runtime/bughunt/rule-enforcement/f1-owner-crash.ts
```

## 本该红的检查

新测试只覆盖 missing / expired lock，没有 non-string owner/expires 的 JSON 用例。

## 修复编组

- 编组: cluster
- 共同契约: Rule-to-enforcer truth: exemption locks validate types/owners/local dates, the complexity gate checks its own allowlist shape, and charter detectors keep per-invariant no/ref state structurally.
- 同组: BUG-1185, BUG-1186, BUG-1187, BUG-1188, BUG-1189, BUG-1190, BUG-1191, BUG-1192
- 类别: loose-value-coercion
- 第几轮: 3
- 升格: input-space-matrix
- 升格资产: tests/checks/gates/round8-rule-enforcement.test.ts

## 修好判据

- 永久回归: 待修复时补 —— 非字符串 owner/expires 必须成为命名 finding，不得 TypeError。
- 保持绿色: missing/expired owner 的 message 不变。

## 红绿证据

未落修（调查中）。

## 修复关联

- `checks/quality/coverage-gate.ts`
- 来源：Round 8 rule-enforcement hunter。
