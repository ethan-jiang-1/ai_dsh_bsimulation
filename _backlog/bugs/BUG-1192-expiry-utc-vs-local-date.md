---
status: 修就绪
opened: 2026-12-25
severity: P2
source: contract
fix: round8-rule-enforcement-truth
family: loose-value-coercion
---

# BUG-1192: Exemption expiry uses UTC toISOString while the repo calendar-day convention is localDate()

## 症状

`today()` 返回 UTC 日期：在 UTC+8 的本地 2026-12-25 04:19（UTC 2026-12-24）时，一个
`expires: 2026-12-24` 的 exemption 仍被接受；传 `now = localDate` 时则报
`expired on 2026-12-24 …`。设计说 “an expiry in the past is a red naming the date”。
`checks/gates/lib.ts` 的 `localDate()` 明确写了为什么 UTC 不适合人类日历台账，仓库其余地方用它。

## 根因

`checks/quality/coverage-gate.ts` 的 `today()` 用 `new Date().toISOString().slice(0,10)`。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx runtime/bughunt/rule-enforcement/f8-utc-today.ts
# 时区相关：在 local date 领先 UTC 的时段运行
```

## 本该红的检查

lock 测试都注入 `now`，没有测试默认时钟/日期边界。

## 修复编组

- 编组: cluster
- 共同契约: Rule-to-enforcer truth: exemption locks validate types/owners/local dates, the complexity gate checks its own allowlist shape, and charter detectors keep per-invariant no/ref state structurally.
- 同组: BUG-1185, BUG-1186, BUG-1187, BUG-1188, BUG-1189, BUG-1190, BUG-1191, BUG-1192
- 类别: loose-value-coercion
- 第几轮: 3
- 升格: input-space-matrix
- 升格资产: tests/checks/gates/round8-rule-enforcement.test.ts

## 修好判据

- 永久回归: 待修复时补 —— 默认时钟下 expiry 比较必须按本地日历日。

## 红绿证据

未落修（调查中）。

## 修复关联

- `checks/quality/coverage-gate.ts`
- 来源：Round 8 rule-enforcement hunter。
