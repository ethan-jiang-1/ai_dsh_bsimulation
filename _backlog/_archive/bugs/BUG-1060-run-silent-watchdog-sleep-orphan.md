---
status: 已修
opened: 2026-12-23
severity: P1
source: toolchain
fix: round6-harness-gates-and-runners
family: round6-runner-integrity
review: agent
reviewed: 2026-12-23
reviewer: subagent:fc1655f8-bdd5-453d-ae1d-f3481fe5bb56
review_note: pnpm backlog:prove-red BUG-1060-run-silent-watchdog-sleep-orphan -> RED (watchdog sleep child orphaned: 77624) / GREEN (tests/checks/dev/run-silent.test.ts :: run-silent watchdog exits cleanly without orphaning sleep or converting exit 1 into 124); approved by subagent:fc1655f8-bdd5-453d-ae1d-f3481fe5bb56 (4edb89b7 + single-process node watchdog 4046c226)
---

# BUG-1060: run-silent.sh --timeout orphans watchdog sleep child on fast exit and races exit-1 at deadline into exit 124

## 症状

Distinct from BUG-924 (which fixed killing the command's grandchild process group on timeout):
1. When a command finishes quickly under `tools/dev/run-silent.sh --timeout <N>`, the script exits `0` but leaves the watchdog's `sleep <N>` child orphaned to PID 1.
2. When a command exits non-zero right at `elapsed == timeout_s`, `run-silent.sh` misreports it as a timeout (`exceeded 1s and was stopped`, exit `124`) instead of preserving the command's real exit status.

## 根因

- `kill "$watch_pid"` signals only the watchdog subshell, not its child `sleep "$timeout_s"` process (which is not killed by bash when its parent subshell exits).
- The timeout verdict checks `[[ "$elapsed" -ge "$timeout_s" && "$rc" -ne 0 ]]` using 1-second-resolution `date +%s` rather than an explicit marker written by the watchdog when it actually fires.

Boundary: command grandchild process-group termination on timeout (BUG-924) and normal non-timeout exit code preservation must continue working.

## 复现

1. Orphan watchdog `sleep`:
```sh
RUN_SILENT_LOG_DIR=/tmp/laneF-rs bash tools/dev/run-silent.sh --timeout 37 t-orphan true
ps -ax -o pid,ppid,command | grep '[s]leep 37'
```
Observed:
```text
✓ t-orphan (0s)
rc=0
24068     1 sleep 37
```
Expected: no surviving `sleep 37` process after `run-silent.sh` returns.

2. Deadline race:
```sh
RUN_SILENT_LOG_DIR=/tmp/laneF-rs bash tools/dev/run-silent.sh --timeout 1 t-exit1 sh -c 'sleep 1; exit 1'
```
Observed:
```text
✗ t-exit1 exceeded 1s and was stopped (exit 143; full log: /tmp/laneF-rs/t-exit1.log)
rc=124
```
Expected: timeout exit `124` only when the watchdog actually tripped (never via `elapsed >= timeout_s` race when the command exited cleanly with its own non-zero code).

## 本该红的检查

检查面：工具脚本进程清理与退出码真实性。BUG-924 回归测试仅断言超时场景下命令子孙进程被清理，未断言正常快速退出后 watchdog 的 `sleep` 不残留，也未测试显式超时标记。

## 修复编组

- 编组: cluster
- 共同契约: 验证 runner/router 必须保真读取 git/子进程状态并把非测试失败与漏跑显式判红，不得截断路径、吞错伪造通过或遗留孤儿进程。
- 同组: BUG-1050, BUG-1057, BUG-1060
- 不并组: BUG-1049, BUG-1051..1056, BUG-1058, BUG-1059; BUG-1061

## 修好判据

- 永久回归: tests/checks/dev/run-silent.test.ts :: run-silent watchdog exits cleanly without orphaning sleep or converting exit 1 into 124
- 必须保持：BUG-924 `run-silent --timeout stops the whole process group` 与非超时退出码保持绿色。

## 红绿证据

- 先红: 反向补丁回退生产修复后 `tests/checks/dev/run-silent.test.ts :: run-silent watchdog exits cleanly without orphaning sleep or converting exit 1 into 124` 失败（见 `prove-red --batch`）。
- 后绿: 恢复修复后同一回归测试通过。
- 变异: `pnpm backlog:prove-red BUG-1060-run-silent-watchdog-sleep-orphan`（反向补丁见下）。

```diff
diff --git b/tools/dev/run-silent.sh a/tools/dev/run-silent.sh
index fb480c40..2993ba88 100755
--- b/tools/dev/run-silent.sh
+++ a/tools/dev/run-silent.sh
@@ -70,41 +70,22 @@ if [[ "$timeout_s" -gt 0 ]]; then
   # cmd_pid) on both macOS bash 3.2 and Linux; the watchdog can then signal the
   # whole tree instead of only the direct child. `exec` makes cmd_pid the
   # command itself, and redirecting the wait keeps bash's job notice off stderr.
-  timeout_flag=$(mktemp "${TMPDIR:-/tmp}/run-silent-timeout.XXXXXX")
-  rm -f "$timeout_flag"
   set -m
   ( exec "$@" >"$log_file" 2>&1 </dev/null ) &
   cmd_pid=$!
   set +m
-  # Single-process watchdog (no child `sleep` to orphan on fast exit or bash
-  # 3.2 setpgid/fork races). Killing $watch_pid atomically removes the timer.
-  node -e '
-    const fs = require("node:fs");
-    const [flag, pidRaw, secsRaw] = process.argv.slice(1);
-    const pid = Number(pidRaw);
-    const ms = Number(secsRaw) * 1000;
-    const t = setTimeout(() => {
-      try { fs.writeFileSync(flag, "1"); } catch {}
-      try { process.kill(-pid, "SIGTERM"); } catch {}
-      setTimeout(() => {
-        try { process.kill(-pid, "SIGKILL"); } catch {}
-        process.exit(0);
-      }, 3000);
-    }, ms);
-    void t;
-  ' "$timeout_flag" "$cmd_pid" "$timeout_s" >/dev/null 2>&1 </dev/null &
+  ( sleep "$timeout_s"
+    kill -TERM -- "-$cmd_pid" 2>/dev/null
+    sleep 3
+    kill -KILL -- "-$cmd_pid" 2>/dev/null
+  ) >/dev/null 2>&1 &
   watch_pid=$!
   wait "$cmd_pid" 2>/dev/null
   rc=$?
-  kill -KILL "$watch_pid" 2>/dev/null || true
-  wait "$watch_pid" 2>/dev/null || true
-  timed_out=0
-  if [[ -f "$timeout_flag" ]]; then
-    timed_out=1
-    rm -f "$timeout_flag"
-  fi
+  kill "$watch_pid" 2>/dev/null
+  wait "$watch_pid" 2>/dev/null
   elapsed=$(( $(date +%s) - start_ts ))
-  if [[ "$timed_out" -eq 1 ]]; then
+  if [[ "$elapsed" -ge "$timeout_s" && "$rc" -ne 0 ]]; then
     # The watchdog stops after TERM, so its KILL escalation never runs when the
     # direct child exits first. Finish the whole group before returning 124.
     kill -KILL -- "-$cmd_pid" 2>/dev/null
```

## 修复关联

- `tools/dev/run-silent.sh`
- `tests/checks/dev/run-silent.test.ts`
