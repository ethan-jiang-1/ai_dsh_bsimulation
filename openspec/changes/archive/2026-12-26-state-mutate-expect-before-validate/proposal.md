# Proposal: state-mutate-expect-before-validate

## Why

In `packages/bizsim-pack/src/lib/state.ts`, `mutateStateWithAudit()` runs `mutate(next)` and `validateState(next)` before checking `options.expect(state)`, while `mutateState()` duplicates the entire lock/compat/expect/mutate/validate/compass/writeTransaction loop. When a concurrent writer advances `state.json`, `mutateStateWithAudit()` executes the stale callback anyway and lets validation errors mask the stale-revision refusal.

## 可观察断言

- 入口: `mutateStateWithAudit()` and `mutateState()` (`packages/bizsim-pack/src/lib/state.ts`)
- 看到: When `options.expect(state)` returns `false`, `mutateStateWithAudit` and `mutateState` throw the stale error (`staleMessage` or default message) immediately after `assertAgentPackCompat` with zero calls to `mutate` and before `validateState` runs, leaving `state.json` untouched on disk.
- 反例: With `options.expect` placed after `mutate`/`validateState`, a failing `options.expect` still runs `mutate` (spy count 1) and throws a `validateState` error when `mutate` writes invalid state.

## What Changes

- Move `if (typeof options.expect === 'function' && !options.expect(state))` inside `mutateStateWithAudit()` immediately after `assertAgentPackCompat(runDir, state, options)` and before `mutate(next)` / `validateState(next)`.
- Delete the duplicated transaction loop in `mutateState()` and delegate directly to `mutateStateWithAudit(runDir, mutate, options)`.
- Add permanent regression test in `tests/lib/run/lock-internals.spec.ts`.
- 明确不做：不改变锁等待时长、兼容检查顺序、`deriveCompass`、`writeTransaction` 语义或 `vendor/dsh/`。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/lib/state.ts`, `tests/lib/run/lock-internals.spec.ts`
- Compatibility: `lifecycle.ts` and `publish.ts` keep passing their own `staleMessage`; callers without `options.expect` behave identically.
- Acceptance: `pnpm build:pack && pnpm test:spec && pnpm test:e2e`, `pnpm backlog:prove-red`, and mandatory fresh read-only subagent review (`seam: state`).

## Decomposition

- source_issue: `BUG-1209-mutate-state-with-audit-validates-before-expect`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: Single state-transaction ordering and single-owner defect in `packages/bizsim-pack/src/lib/state.ts`.
- not_split_because: One delegation collapses two diverged copies into a single owner.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/state.ts`
- seam: state
- bounded question: Do `mutateStateWithAudit` and `mutateState` share one transaction owner that checks `options.expect` before invoking `mutate` or `validateState`?
- adjacent contracts: `run/protocol::state.json has one atomic writer with bounded lock wait`, `R-019`
- evidence seam: `tests/lib/run/lock-internals.spec.ts`
- not in scope: `lifecycle.ts`, `publish.ts`, schema migrations, `vendor/dsh/`
- triggered policies: `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/state.ts`
- discovery entry: `mutateStateWithAudit`, `mutateState`
- earliest capture layer: `tests/lib/run/lock-internals.spec.ts`
