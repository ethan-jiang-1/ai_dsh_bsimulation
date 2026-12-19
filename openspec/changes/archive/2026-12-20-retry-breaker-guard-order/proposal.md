# Proposal: 2026-12-20-retry-breaker-guard-order

## Why

Round 1 审计发现 `installRetryCircuitBreakerGuard` 注册在所有其它 Host guard 之后；DSH 的 `ctx.tools.guard()` 只看到第一个拒绝，因此同码策略拒绝连续 3 次后第 4 次仍被前置 role guard 拒绝，永远轮不到 `BIZSIM_RETRY_CIRCUIT_BREAKER`。同改还必须在 retry guard 前置后安全吸收 poison session getter，避免它把原本由 Host guard 返回的 `BIZSIM_EGRESS_FAIL_CLOSED` 变成异常。

## 可观察断言

- 入口: `apply(ctx)` 注册到 `ctx.tools.guard()` 的守卫顺序；以及带 poison `agent.session` getter 的 tool 调用。
- 看到: 三次同码策略拒绝后，第四次同调用返回 `BIZSIM_RETRY_CIRCUIT_BREAKER`；poison getter 不会从 guard chain 抛出，最终仍是 `BIZSIM_EGRESS_FAIL_CLOSED`。
- 反例: 把 retry breaker 的 effect 放回其它 guard 之后（或移除 `sessionIdFromAgent`/`sessionIdFromSession` 的安全读取），命名回归或现有 poison 用例会先红。

## What Changes

- 将 retry breaker 的 observer/guard effect 提前到其它 Host guards 之前注册（typed tools guard 也随之移到其后）。
- 为 retry breaker 的 session-id 读取加 Error 判定后的安全降级，让 poison getter 走到 Host guard 的 fail-closed 分支。
- 明确不做：更改 retry 阈值/签名定义，或把 breaker 状态暴露成新的 API。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/index.ts`, `packages/bizsim-pack/src/host/retry-breaker.ts`, `tests/hitl/round1-host-guard-boundary.spec.ts`, `tests/lib/host/host-role-guards.spec.ts`
- Compatibility: 合法成功/读操作仍按既有 reset 规则处理；第四个同码拒绝的错误码按规范改为 breaker。
- Acceptance: 命名 retry breaker 回归与既有 host role / breaker 套件。

## Decomposition

- source_issue: `BUG-820-retry-breaker-shadowed-by-role-guard`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: One guard-ordering rule makes the retry breaker able to observe/act on every denial.
- not_split_because: Single card and single rule (registration order is the fix; session-id safety keeps existing behavior underneath it).
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/index.ts`
- seam: gate
- bounded question: Does the retry circuit breaker get the first chance to cut off a session before another guard's denial shadows it?
- adjacent contracts: `platform/host-boundary`
- evidence seam: `tests/hitl/round1-host-guard-boundary.spec.ts`
- not in scope: retry threshold policy changes
- triggered policies: `openspec/rejected/platform.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/index.ts`
- discovery entry: `openspec/specs/platform/host-boundary/spec.md`
- earliest capture layer: `tests/hitl/round1-host-guard-boundary.spec.ts`
