# Proposal: 2026-12-20-host-role-isolation-boundary

## Why

Round 1 动态审计发现 2 个由同一角色身份规则失效造成的绕过：Panelist 用一次注定失败的 edit 提前夺取另一个 Panelist 的 verdict 所有权；被 host 标记为只读 view 的会话仍能委托 writable subagent。两者都说明 **Host 守卫必须从已认证的 session 身份出发，限制 worker 只能写自己新建的 verdict、view 会话只能调用只读工具**。

## 可观察断言

- 入口: Host `ctx.tools.guard()` 的 `evaluateHostToolGuard` 角色边界分支（`evaluatePanelistWrite` 与 view-session 检查）。
- 看到: 非 owner 对既有 verdict 的 edit/read/write 被编码拒绝；host-marked view session 委派 `analyst` 子代理被拒绝，而 read/search 与既有 typed-tool 错误码仍保持行为。
- 反例: 还原 panelist 的 `caseFiles(...).exists` 所有权检查、或把 view 分支改回旧的「只拦 write/shell/present/ask」列表，两条永久回归会先红。

## What Changes

- Panelist 只有在不存在既有 verdict 文件（或无其他 session 已 claim 同一目标）时才能取得所有权；失败 edit 不再能解锁另一 Panelist 的 verdict。
- `evaluateGuardedInvocation` 对 host-marked view session 采用只读 allowlist：只有只读 read/search 工具可运行；writable subagent、shell、write、present、ask 等均被拒绝（typed BizSim tool 继续落到已有 `BIZSIM_TOOL_ROLE_DENIED` 守卫）。
- 明确不做：Shell parser / write fence（见 `2026-12-20-host-tool-guard-boundary`）、H2 选项分类（`2026-12-20-h2-adoption-option-classification`）、retry 顺序（`2026-12-20-retry-breaker-guard-order`）。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/hitl/role-guard.ts`, `tests/hitl/round1-host-guard-boundary.spec.ts`
- Compatibility: 收起越权路径；既有 read-only view 工具与 worker 自有 verdict 写入保持绿色。
- Acceptance: `tests/hitl/round1-host-guard-boundary.spec.ts` 的两条角色回归，以及既有 `tests/lib/host/host-role-guards.spec.ts` / `host-typed-tools.spec.ts`。

## Decomposition

- source_issue: `BUG-813-panelist-owned-verdicts-hijack`
- change_count: 1
- this_change: none
- carried_issues: `BUG-817-view-session-delegates-writable-subagent`
- why_this_many: Both are one rule on host-authenticated session identity: a worker's authority is bounded to its own new verdict and a read-only view may call only read tools.
- not_split_because: both close the same role-boundary guard surface and share the same regression file and owner.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/hitl/role-guard.ts`
- seam: gate
- bounded question: Does the guard derive worker and view authority from the authenticated session rather than tool shape guesses?
- adjacent contracts: `platform/host-boundary`, `artifacts/expert-panel`, `agent/orchestration`
- evidence seam: `tests/hitl/round1-host-guard-boundary.spec.ts`
- not in scope: shell target parsing, H2 option classification, retry breaker ordering
- triggered policies: `openspec/rejected/platform.md`, `openspec/rejected/run.md`, `openspec/rejected/agent.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/hitl/role-guard.ts`
- discovery entry: `openspec/specs/platform/host-boundary/spec.md`
- earliest capture layer: `tests/hitl/round1-host-guard-boundary.spec.ts`
