---
status: 修就绪
opened: 2026-12-25
severity: P2
source: contract
fix: round8-rule-enforcement-truth
family: unanchored-string-match
---

# BUG-1191: OWNER_ID is unanchored: human: TBD / <name> / team:platform / agent pass the exemption lock

## 症状

`human: TBD`、`human: <name>`、`human: team:platform`、`human: agent` 都让
`exemptionLockErrors` 返回 `[]`。常量自己的注释说 “a human, not a team or a placeholder”，
`openspec.ts` 的 `Approval.approver` 用 `NON_HUMAN`/`tbd`/`<…>` 检查；exemption lock 没有。

## 根因

`checks/quality/coverage-gate.ts` 的 `OWNER_ID = /^human:\s*\S+/` 无 end anchor，也没有
placeholder/role 拒绝，只 `.test(owner)`。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx runtime/bughunt/rule-enforcement/f6-owner-regex.ts
```

## 本该红的检查

lock 测试只覆盖 absent owner 与 `human:bowhead`。

## 修复编组

- 编组: cluster
- 共同契约: Rule-to-enforcer truth: exemption locks validate types/owners/local dates, the complexity gate checks its own allowlist shape, and charter detectors keep per-invariant no/ref state structurally.
- 同组: BUG-1185, BUG-1186, BUG-1187, BUG-1188, BUG-1189, BUG-1190, BUG-1191, BUG-1192
- 类别: unanchored-string-match
- 第几轮: 3
- 升格: input-space-matrix
- 升格资产: tests/checks/gates/round8-rule-enforcement.test.ts

## 修好判据

- 永久回归: 待修复时补 —— 四个 placeholder/role owner 都必须被拒。

## 红绿证据

未落修（调查中）。

## 修复关联

- `checks/quality/coverage-gate.ts`
- 来源：Round 8 rule-enforcement hunter。
