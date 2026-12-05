# Proposal: dev-single-instance-and-lock-contention

## Why

在隔离 dev home（`runtime/harness-home`）下运行 `tools/dev/gui.sh` 时存在两个稳定性隐患：
1. `pid_owns_port()` 在 `lsof` 与 `ss` 均不可用时直接 `return 0`，且当监听端口的是 `pnpm -s dsh` 派生子进程而 `/bin/ps` 受沙箱 `EPERM` 限制时，`ps -o pgid=`/`ppid=` 返回空导致误判健康检查失败，进而误起第二个实例或放弃停旧实例。
2. `gui.sh` 仅核对 `runtime/gui.state` 记录的单个 `GUI_PID`，未在冷启动前检查 `DSH_HOME/sessions/**/session.lock` 是否存在脱离账本的活幽灵持锁进程，导致新实例绑定邻近空闲端口后在用户发消息时触发 DSH 原生 `session/writer-held` 错误。

## 可观察断言

- 入口: `bash tools/dev/gui.sh start|status|stop [--reap-ghosts]` 与 `tools/dev/lib/` 辅助 CLI（`check-port` / `check-locks`）
- 看到: 沙箱 `ps` 返回 `EPERM` 时，只要端口监听进程可归因到隔离 `DSH_HOME`，`gui.sh` 仍准确复用存活实例；启动前存在同 home 幽灵 `session.lock` 持锁进程时默认 fail-loud 阻塞并给出 PID/端口/锁路径与 `--reap-ghosts` 提示，传 `--reap-ghosts` 则仅清理经隔离 `DSH_HOME` 归因且非 3080 的幽灵进程；PID 复用或无法确认归属时拒绝发信号
- 反例: 若移除 `ps` `EPERM` 下的 `DSH_HOME` 归因回退，或在缺少 `lsof`/`ss` 时退化为 `safeToSignal: true`，`tests/checks/dev/` 对应策略单测必须红灯

## What Changes

- 在 `tools/dev/lib/` 新增纯 Node 零外部依赖辅助模块，统一封装 `runtime/gui.state`（含 bash `printf '%q'`）解析、隔离 `DSH_HOME` 硬校验（拒绝 global home 与 port 3080）、沙箱安全的 `checkPidOwnsPort()`、`inspectHomeLocksAndProcesses()`（基于 `lsof` 检测 `sessions/**/session.lock` 实际持锁句柄）与 `reapGhostLockHolders()`。
- 加固 `tools/dev/gui.sh`：
  - `pid_owns_port` 接入 `dev-instance` `check-port`，区分 `owned` 与 `safeToSignal`，拒绝在缺乏工具或 PID 复用未归因时发送 `SIGTERM`/`SIGKILL`；
  - `start_server` 启动新实例前调用 `check-locks`（默认 fail-loud 阻塞告警；支持显式 `--reap-ghosts` 清理同 home 幽灵持锁进程），并在 60s 启动超时退出前回收已拉起子进程组；
  - `stop_gui` 支持配合 `--reap-ghosts` 顺带清理同 home 幽灵持锁进程。
- 更新 `tests/checks/dev/fresh-start.test.mjs` 夹具，在 `tests/checks/dev/` 新增策略与集成测试，并同步更新 `tools/dev/README.md`、`docs/engineering/dev-environment.md`、`tests/checks/README.md` 与 `checks/test/suite-census.json`。
- 明确不做：不修改 `vendor/dsh/`、`packages/bizsim-pack/` 运行时产品代码，不迁移 `runtime/gui.state` 槽位，不触碰 global DSH home 或 port 3080。

## Capabilities

### New Capabilities

- none: repository dev-environment launcher tooling and tests only (`skip_specs: true`)

### Modified Capabilities

- none: no shipped `packages/bizsim-pack/` behavior changes (`skip_specs: true`)

## Impact

- Owner files: `tools/dev/lib/`, `tools/dev/gui.sh`, `tests/checks/dev/`, `tests/checks/dev/fresh-start.test.mjs`, `tools/dev/README.md`, `docs/engineering/dev-environment.md`, `tests/checks/README.md`, `checks/test/suite-census.json`
- Compatibility: 保持 `tools/dev/gui.sh` reuse-first 契约与 `runtime/gui.state` / `runtime/harness-home` 槽位不变；新增 `--reap-ghosts` 为 opt-in 开关，默认保持只读防误杀保护。
- Acceptance: `tests/checks/dev/` 相关测试、`tests/checks/dev/fresh-start.test.mjs`、`tests/checks/dev/gui-permission-mode.test.mjs`、`pnpm test:checks` 与 `pnpm verify:fast` 全部通过。

## Decomposition

- source_issue: `2026-12-05-dev-single-instance-and-lock-contention`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: single cohesive dev-tooling change covering shared home/lock attribution helper, `gui.sh` sandbox-safe health/stop/ghost-lock guards, docs, and policy tests.
- not_split_because: helper library and `gui.sh` caller share one atomic operational contract; splitting leaves half-wired guards.
- landing_order: 1/1 (prerequisite for `2026-12-05-dev-tab-live-incident-probe`)

## Change Focus

- primary owner: `tools/dev/gui.sh`
- seam: config
- bounded question: how can `tools/dev/gui.sh` verify instance liveness and prevent ghost `session.lock` contention inside `runtime/harness-home` under macOS sandbox `ps` `EPERM` without risking PID-reuse miskill or touching global DSH state?
- adjacent contracts: `docs/engineering/dev-environment.md`, `docs/engineering/repo-hygiene.md`, `docs/engineering/surfaces.md`, `checks/gates/dev-isolation.mjs`
- evidence seam: `tests/checks/dev/` (injected unit deps + isolated temp `gui.sh` subprocess integration) + `tests/checks/dev/fresh-start.test.mjs`
- not in scope: `packages/bizsim-pack/`, `vendor/dsh/`, `probes/analyze/` (owned by follow-up issue `2026-12-05-dev-tab-live-incident-probe`)
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `tools/dev/gui.sh`
- discovery entry: `tools/dev/README.md`
- earliest capture layer: `tests/checks/dev/fresh-start.test.mjs`
