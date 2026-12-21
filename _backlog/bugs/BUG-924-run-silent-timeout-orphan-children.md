---
status: 修就绪
opened: 2026-12-21
severity: P1
source: contract
fix: 2026-12-21-round3-dev-tooling-truth
family: round3-dev-tooling-truth
---

# BUG-924: run-silent.sh --timeout kills only the direct child: grandchildren keep running after exit 124

## 症状

tools/dev/run-silent.sh:11-12 — "--timeout (or RUN_SILENT_TIMEOUT) stops a hung command after N seconds and exits 124, because a run that never returns produces no verdict at all." (docs/engineering/dev-loop.md:189-192 repeats the backpressure promise.)

`bash tools/dev/run-silent.sh --timeout 1 probe-timeout sh -c 'sleep 20 & echo $! > childpid; wait'` exits 124 after 1s, but the grandchild pid is still alive (kill -0 succeeds) and the script prints bash's job-control "Terminated: 15" line on stderr. Observed run-silent exit=124, grandchild pid still alive.

## 根因

The timed branch runs `( exec "$@" >"$log_file" 2>&1 ) &` and records `cmd_pid=$!` (run-silent.sh L72); the watchdog does `kill -TERM "$cmd_pid"` / `kill -KILL "$cmd_pid"` (L75/77), not a process group. Bash does not forward the signal to descendants, so `wait "$cmd_pid"` returns and the real pnpm→node→vitest tree keeps running.

## 复现

`bash runtime/round3-hunt/dev-tooling/probe-run-silent-timeout.sh`

## 本该红的检查

`tests/checks/dev/run-silent.test.ts` has four tests and none invokes `--timeout` (grep timeout → 0 hits). No test spawns `sh -c 'sleep 30 & wait'` and asserts the grandchild pid is gone.

## 修复编组

- 编组: cluster
- 共同契约: 仓库工具链只报告实际跑过的东西，不静默放宽 baseline，不改写归档历史。
- 同组: BUG-923-archive-link-rewrites-archived-card-fix
- 不并组: Round 3 其他 3 个 cluster（不同 owner 与契约）
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/checks/dev/run-silent.test.ts :: --timeout stops the whole process group
- 必须保持：Non-timeout run-silent success/failure exit codes stay.

## 红绿证据

未修（调查中）。

## 修复关联

- `tools/dev/run-silent.sh`
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

