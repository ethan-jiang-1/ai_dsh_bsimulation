---
status: 已修
opened: 2026-12-21
severity: P1
source: contract
fix: 2026-12-21-round3-case-truth-hardening
family: round3-case-truth-hardening
review: agent
reviewed: 2026-12-21
reviewer: subagent:r3-reviewer-case
review_note: backlog:prove-red BUG-924-run-silent-timeout-orphan-children RED then GREEN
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
- 共同契约: case truth 必须与 authored truth 一致、fail closed、失败无残留：client 投影、host 服务、CLI 生命周期、协议证据、grammar/gates 与仓库工具链只报告实际跑过/实际存在的证据，派生与判定等于权威状态。
- 同组: BUG-908-rerun-watermark-null-publish
- 不并组: Round 3 其他 2 个 cluster（shell / parser）
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/checks/dev/run-silent.test.ts :: run-silent --timeout stops the whole process group
- 必须保持：Non-timeout run-silent success/failure exit codes stay.

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "run-silent --timeout stops the whole process group" tests/checks/dev/run-silent.test.ts` -> grandchild pid 73730 is still alive after run-silent returned 124
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-924` -> RED then GREEN（反向补丁见下）

````diff
diff --git b/tools/dev/run-silent.sh a/tools/dev/run-silent.sh
index 2993ba88..a981b46e 100755
--- b/tools/dev/run-silent.sh
+++ a/tools/dev/run-silent.sh
@@ -66,33 +66,23 @@ log_file="$log_dir/${label}.log"
 start_ts=$(date +%s)
 set +e
 if [[ "$timeout_s" -gt 0 ]]; then
-  # Job control puts the background command in its own process group (PGID =
-  # cmd_pid) on both macOS bash 3.2 and Linux; the watchdog can then signal the
-  # whole tree instead of only the direct child. `exec` makes cmd_pid the
-  # command itself, and redirecting the wait keeps bash's job notice off stderr.
-  set -m
-  ( exec "$@" >"$log_file" 2>&1 </dev/null ) &
+  # `exec` inside the subshell makes cmd_pid the command itself, so the watchdog
+  # signals the work and not an intermediate shell; the redirect keeps bash's
+  # job-control notice out of the caller's stderr.
+  ( exec "$@" >"$log_file" 2>&1 ) &
   cmd_pid=$!
-  set +m
   ( sleep "$timeout_s"
-    kill -TERM -- "-$cmd_pid" 2>/dev/null
+    kill -TERM "$cmd_pid" 2>/dev/null
     sleep 3
-    kill -KILL -- "-$cmd_pid" 2>/dev/null
-  ) >/dev/null 2>&1 &
+    kill -KILL "$cmd_pid" 2>/dev/null
+  ) &
   watch_pid=$!
-  wait "$cmd_pid" 2>/dev/null
+  wait "$cmd_pid"
   rc=$?
   kill "$watch_pid" 2>/dev/null
   wait "$watch_pid" 2>/dev/null
   elapsed=$(( $(date +%s) - start_ts ))
   if [[ "$elapsed" -ge "$timeout_s" && "$rc" -ne 0 ]]; then
-    # The watchdog stops after TERM, so its KILL escalation never runs when the
-    # direct child exits first. Finish the whole group before returning 124.
-    kill -KILL -- "-$cmd_pid" 2>/dev/null
-    for _ in 1 2 3 4 5 6 7 8 9 10; do
-      kill -0 -- "-$cmd_pid" 2>/dev/null || break
-      sleep 0.2
-    done
     printf '✗ %s exceeded %ss and was stopped (exit %s; full log: %s)\n' "$label" "$timeout_s" "$rc" "$log_file" >&2
     tail -n 38 "$log_file" 2>/dev/null || true
     exit 124
````

## 修复关联

- `tools/dev/run-silent.sh`
- `tests/checks/dev/run-silent.test.ts`
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

