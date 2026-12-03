# Proposal: check-log-lock-and-help

## Why

`packages/bizsim-pack/scripts/bsim/cli.mjs` still prints `"The CLI is the only writer of state.json. Checkers are read-only."`, while `bsim check` appends a `check:<gate> | FAIL` row to `logs/checks.md` when a gate fails and does so without acquiring `.bsim.lock`. After `BUG-384..391` locked every other case-file writer, failing `bsim check` is the last unlocked run write path.

## 可观察断言

- 入口: `bsim --help` 与 `bsim check <runDir> --gate <gate>`
- 看到: `bsim --help` 如实声明 `state.json` 唯一写手且失败 check 持 `.bsim.lock` 写 `logs/checks.md`；持锁并发下，通过的 `bsim check` 保持无锁只读（exit 0），失败的 `bsim check` 必须取锁写 `logs/checks.md`，锁超时则报错退出 1 且不写残行。
- 反例: 若去掉 `check.mjs` 中失败写盘前的 `withLock`，`tests/cli/concurrency.e2e.mjs` 中持锁并发写 `logs/checks.md` 的负例变红。

## What Changes

- `packages/bizsim-pack/scripts/bsim/commands/check.mjs`: failing checks acquire `withLock(runDir, ...)` before calling `appendCheckLog`; passing checks remain lock-free and read-only.
- `packages/bizsim-pack/scripts/bsim/cli.mjs` & `docs/architecture/run-state.md`: update help/doc copy so it states `state.json` has one writer and failing checks write `logs/checks.md` under the run lock.
- `openspec/specs/run/gates/spec.md`: clarify in `bsim check evaluates one named gate and audits failures` that failure audit-row appends serialize under the run lock while passing checks stay lock-free.
- 明确不做：不把通过的 `bsim check` 改为取锁，也不去掉 `logs/checks.md` 失败留痕。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `run/gates`: `bsim check evaluates one named gate and audits failures` adds run-lock serialization when appending failure rows to `logs/checks.md`.

## Impact

- Owner files: `packages/bizsim-pack/scripts/bsim/commands/check.mjs`, `packages/bizsim-pack/scripts/bsim/cli.mjs`, `docs/architecture/run-state.md`, `openspec/specs/run/gates/spec.md`, `tests/cli/concurrency.e2e.mjs`, `tests/cli/surface.e2e.mjs`
- Compatibility: passing `bsim check` stays zero-lock; failing `bsim check` reuses existing `BSIM_LOCK_WAIT_MS` and readable lock-timeout error
- Acceptance: `tests/cli/concurrency.e2e.mjs`, `tests/cli/surface.e2e.mjs`, `tests/cli/commands.spec.mjs`

## Decomposition

- source_issue: `2026-12-02-check-command-writes-check-log-without-lock`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: 单一能力 `run/gates` 内的写入面契约与锁边界对齐。
- not_split_because: `check.mjs` 失败路径取锁与 `cli.mjs` 诚实文案共属 `bsim check` 同一行为边界。
- landing_order: check-log-lock-and-help

## Change Focus

- primary owner: `packages/bizsim-pack/scripts/bsim/commands/check.mjs`
- seam: gate
- bounded question: 失败的 `bsim check` 在写 `logs/checks.md` 时是否应获取 `.bsim.lock`，并同步消除 `cli.mjs` `"Checkers are read-only."` 矛盾表述？
- adjacent contracts: `run/protocol::state.json has one atomic writer with bounded lock wait`
- evidence seam: `tests/cli/concurrency.e2e.mjs` + `tests/cli/surface.e2e.mjs`
- not in scope: `vendor/dsh`, `state.mjs` lock primitive itself
- triggered policies: `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/scripts/bsim/commands/check.mjs`
- discovery entry: `bsim --help`, `bsim check <runDir> --gate <gate>`
- earliest capture layer: `tests/cli/concurrency.e2e.mjs`, `tests/cli/surface.e2e.mjs`
