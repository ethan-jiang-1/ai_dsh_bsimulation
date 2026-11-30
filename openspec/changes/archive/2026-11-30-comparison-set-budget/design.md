# Design

## Context

- BUG-322 已把 `withLock` 的等待预算变成 `BSIM_LOCK_WAIT_MS`（`src/lib/state.mjs` `lockWaitMs()`，缺省 2000ms，非法值 fail-closed），并加固了 `tests/cli/concurrency.e2e.mjs`。
- `tests/lib/run/comparison-set.e2e.mjs` 的并发 `decide` 对写者是同机制下的活兄弟：全量负载下持锁越过默认预算 → 等待方超时、双 code 2。
- 确定性软件平面（测试基建）。

## Goals / Non-Goals

- Goals：该套件的并发用例在全量负载下恰一 code 0、恰一行落账；decide 写者的宽预算机制有确定性回归。
- Non-Goals：不动 `src/`（机制已落地）；不改默认预算；不扫其他套件（无第二个并发写者用例）。

## Decisions

- 并发对在子进程 spawnSync 传 `env: { ...process.env, BSIM_LOCK_WAIT_MS: '20000' }`——负载窗口内等待方不超时，输家从锁内判据失败。
- 确定性回归复用 `tests/fixtures/lock-holder.mjs`（concurrency.e2e 同款）：持锁 2500ms + `bsim decide` 宽预算 20000 → 恰一行；去 env → 默认 2000ms 超时红（已实测）。

## Alternatives

- 加大对内延迟重试：拒绝——掩盖竞态而非消除，违反反 flake 铁律。
- 改默认预算：拒绝——BUG-322 已定：默认 fail-fast 是契约，部署可调是逃生门。

## Risks / Trade-offs

- 20000ms 预算只作用于该用例的子进程 env，不影响任何真实部署。
- 用例时长 +~2.5s（持锁期）：e2e 车道可接受。

## Migration Plan

- none: 纯测试变更。

## Open Questions

- none
