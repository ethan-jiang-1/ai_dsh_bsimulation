---
status: 调查中
opened: 2026-12-25
severity: P2
source: contract
fix: none
family: none
---

# BUG-1188: complexityProblems accepts {limit, owner, expires} without reason while baseline-guard requires it

## 症状

`complexityProblems(rows, {max:3, allow:{'a.ts::f':{limit:5, owner:'human:bowhead',
expires:'2027-03-31'}}}, {now})` 返回 `[]`（gate 绿）；同一 budget 给
`staticBaselineProblems({complexity})` 却报 `allowlist needs a reason`。两个已注册 gate 互相矛盾：
complexity gate 放过自己错误文案说必须拒的形状。

## 根因

`checks/gates/complexity.ts` 的 `complexityProblems` 校验 limit 并调 `exemptionLockErrors`
（只查 owner/expires），从不看 `entry.reason`；`checkStaticComplexity` 才查。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx runtime/bughunt/rule-enforcement/f2-complexity-reason.ts
```

## 本该红的检查

complexity 测试加了 owner/expiry/bare-number 用例，但没有 missing-reason。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: 待修复时补 —— 缺 reason 的 allowlist 必须被 complexity gate 拒。

## 红绿证据

未落修（调查中）。

## 修复关联

- `checks/gates/complexity.ts`
- 来源：Round 8 rule-enforcement hunter。
