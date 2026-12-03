---
status: 已修
opened: 2026-12-02
severity: P2
fix: dev-gui-launcher-integrity
review: agent
reviewed: 2026-12-03
reviewer: subagent:292ced26-f2ae-4220-a853-51ad820f433a
review_note: C6b dev-gui-launcher-integrity verified on 99da41bc: 28/28 tests PASS, backlog:prove-red RED->GREEN PASS, verify:fast 21/21 PASS, independent read-only review PASS
---

# BUG-338: dev GUI launcher reports and kills a recorded pid it never verified is the host

## 症状

`tools/dev/gui.sh` 把 `runtime/gui.state` 里的 `GUI_PID` 当成"本启动器起的宿主"直接使用：`healthy()` 只做 `kill -0 $GUI_PID` 加 `curl $GUI_URL`，不校验该 pid 是否真的在监听记录的端口、是否真是该宿主进程。

- `gui.sh status --json` → `{"status":"running","pid":35541,...}`；35541 实测是无关进程（`sleep 300`，`lsof` 报 `COMMAND=sleep`），真实宿主是另一个 node pid。
- `gui.sh stop` → `tools/dev/gui.sh: stopped dev GUI pid 35541`，真的向该无关进程发 SIGTERM 并删除 state；真实宿主继续监听，启动器从此失去对它的追踪。

即"报告的 pid"不是权威事实，"stop 的作用对象"也落在未验证的目标上。同类：BUG-331/332 都是"报告的事实 ≠ 权威事实"。契约出处：`tools/dev/gui.sh` 头部注释把 `runtime/gui.state` 定义为"a healthy server recorded"的记录，记录必须能指向真实宿主。

同族：BUG-340（同一 state 信任缺口：记录不完整）、BUG-348（同一记录不可靠：记录指向别人的 URL）。

## 根因

- **trigger**：`runtime/gui.state`（或 `BSIM_GUI_STATE`）中记录的 `GUI_PID` 已被回收为无关进程（如 `sleep`），而 `GUI_PORT` 由另一宿主进程监听，用户运行 `gui.sh status` 或 `gui.sh stop`。
- **mechanism**：`tools/dev/gui.sh` 的 `healthy()` 仅执行 `kill -0 "$GUI_PID"` 加 `curl "$GUI_URL"`，从未核验 `GUI_PID`（或其进程组/子进程）是否真正监听 `GUI_PORT`；`stop_gui()` 亦不校验归属即直接向 `GUI_PID`（或 `-$GUI_PID`）发 `SIGTERM`/`SIGKILL`。
- **symptom**：`status --json` 将无关 PID 报告为 `running`，`stop` 杀死无关进程并删除 state，真实宿主继续孤立运行。
- **boundary**：真实由 `gui.sh` 启动的宿主（含 `built`/`external` 直接 `node` 进程与 `source` 模式下 `pnpm` 派生的同进程组子进程）仍必须正常 `running`/`reused`/`stop`。

## 复现

```sh
BD=$(mktemp -d)
sleep 300 & SPID=$!                         # 任一无辜的活进程
URL="http://127.0.0.1:<port>/?token=<token>" # 任一台正在运行的 dev host 的 token URL
printf 'GUI_PID=%s\nGUI_PORT=<port>\nGUI_URL=%q\nGUI_GROUP=1\n' "$SPID" "$URL" > "$BD/gui.state"

BSIM_GUI_STATE="$BD/gui.state" bash tools/dev/gui.sh status --json
#   {"status":"running","pid":<sleep 的 pid>,...}          ← 报告的 pid 不是宿主
BSIM_GUI_STATE="$BD/gui.state" bash tools/dev/gui.sh stop
#   tools/dev/gui.sh: stopped dev GUI pid <sleep 的 pid>    ← 真杀了无关进程
kill -0 "$SPID" 2>/dev/null || echo "unrelated process killed"
lsof -nP -iTCP:<port> -sTCP:LISTEN 2>/dev/null                # 真实宿主仍在监听
```

会话证据：`runtime/explore/c4-2026-12-02/evidence/04-*`（含 `lsof` 的 `COMMAND=sleep` 读数、`status --json`、`stop` 输出）。

## 本该红的检查

- **入口**：`gui.sh` 只有"复用已记录宿主"的 happy path（`status: reused`），没有"记录里的 pid 不是宿主"的负例。
- **可观测性**：`status --json` 把 `kill -0` 当成"宿主活着"的充分条件，没有用 `lsof`/端口归属做交叉验证。

## 修复编组

- 编组: cluster
- 共同契约: `tools/dev/gui.sh` 的 state/log/pid/port/workspace 四元组与 caller reach 探针必须锚定真实进程归属、每会话日志隔离、单宿主切换与 `assertWorkspace` 合法性（Family F8）
- 同组: BUG-348, BUG-338, BUG-340, BUG-349, BUG-350, BUG-404, BUG-405
- 不并组: BUG-397/399/400/401/402/403/406（CLI/host/env.sh 契约，已在 C6a 归档）

## 修好判据

- 永久回归: tests/checks/dev/fresh-start.test.mjs :: gui launcher refuses to report running or kill an unrelated pid that does not own the recorded port

## 红绿证据

- 先红: `node --test --test-name-pattern="gui launcher refuses to report running or kill an unrelated pid that does not own the recorded port" tests/checks/dev/fresh-start.test.mjs` -> FAIL (`status must fail when GUI_PID does not own GUI_PORT: actual 0`)
- 后绿: 同一命令 -> pass (1/1); `fresh-start.test.mjs` + `gui-permission-mode.test.mjs` 28/28 pass
- 变异: `pnpm backlog:prove-red BUG-338-gui-launcher-kills-unverified-pid`（反向补丁见下）

```diff
--- a/tools/dev/gui.sh
+++ b/tools/dev/gui.sh
@@ -396,6 +396,6 @@
 healthy() {
   local jar rc
   url_port_matches "$GUI_URL" "$GUI_PORT" || return 1
-  pid_owns_port "$GUI_PID" "$GUI_PORT" || return 1
+  kill -0 "$GUI_PID" 2>/dev/null || return 1
   jar="$(mktemp "${TMPDIR:-/tmp}/bsim-gui.XXXXXX")" || return 1
   curl -fsSL --max-time 6 -c "$jar" -b "$jar" -o /dev/null "$GUI_URL" 2>/dev/null
```

## 修复关联

- 修复 change：`dev-gui-launcher-integrity`
- 落地系统路径：`tools/dev/gui.sh`
- 回归测试：`tests/checks/dev/fresh-start.test.mjs`
- 删掉了哪份事实副本或调用者义务：`healthy()` 与 `stop_gui()` 通过 `pid_owns_port` 核验进程/进程组对 `GUI_PORT` 的真实监听归属，不再凭裸 `kill -0` 报告存活或向无关 PID 发信号。
