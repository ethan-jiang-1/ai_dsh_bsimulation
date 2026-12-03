---
status: 已修
opened: 2026-12-02
severity: P1
fix: dev-gui-launcher-integrity
review: agent
reviewed: 2026-12-03
reviewer: subagent:292ced26-f2ae-4220-a853-51ad820f433a
review_note: C6b dev-gui-launcher-integrity verified on 99da41bc: 28/28 tests PASS, 7/7 backlog:prove-red RED->GREEN PASS, verify:fast 21/21 PASS, independent read-only review PASS
---

# BUG-348: two launchers share runtime/gui.log, so one records the other's URL and verifies the wrong workspace

## 症状

`BSIM_GUI_STATE` 的"每会话隔离"没有覆盖日志：`LOG="$ROOT/runtime/gui.log"` 是固定路径，每次 `start` 先 `: >"$LOG"` 截断，再从同一个文件里 `grep -o 'http://127.0.0.1:…/?token=…' | tail -1` 取 URL。两个 launcher 并发（本机 9 个探索会话的真实条件）时，后来的那个会采纳别人刚打印的 URL。

实测（两个不同 `BSIM_GUI_STATE` 并发 `start --port 3151/3152 --workspace a/b`）：

```text
B 的 state: GUI_PORT=3152  GUI_PID=78749  GUI_URL=http://127.0.0.1:3151/?token=…   ← URL 是 A 的
lsof:       78749 监听 3152；3151 属于 A 的 78753
```

于是：

- `status --json` 报 `running`，记录的 port/pid 指向 B、URL 指向 A；
- `start --verify` 打印 "page 200; /bizsim/workspace ok"，但它 curl 的是 A 的 workspace；
- state 是 `stop` 的唯一依据 → stop 会停 B，留下 A；或按 URL 操作 A 而记录说 B。

即四元组（pid/port/url/workspace）自相矛盾，verify 验的是别人。

契约出处：`tools/dev/gui.sh` 头部把 `runtime/gui.state` 定义为"a healthy server recorded"的记录，并能被 `status`/`stop` 复用；`BSIM_GUI_STATE` 的意义是每会话隔离。

同族：BUG-338（记录指向未验证的 pid）、BUG-340（换 workspace 丢弃旧记录）。

## 根因

- **trigger**：两个独立 `BSIM_GUI_STATE` 启动器并发执行 `tools/dev/gui.sh start`，或 `--verify` 核验目标宿主。
- **mechanism**：(1) `tools/dev/gui.sh` 硬编码全局共享日志 `LOG="$ROOT/runtime/gui.log"` 并用泛化端口正则 `http://127\.0\.0\.1:[0-9]{1,5}/?token=...` 从共享日志抓 URL，导致后发启动器截断日志并采纳另一宿主的端口/URL；(2) `verify_gui` 仅检查 `/bizsim/workspace` 包含 `"workspace"` 字串，未比对返回的工作区路径是否匹配本次请求的 `$workspace`。
- **symptom**：`STATE` 中的 `GUI_PORT`/`GUI_PID` 与 `GUI_URL` 指向不同宿主，`--verify` 误报通过。
- **boundary**：默认 `STATE=$ROOT/runtime/gui.state` 仍写 `$ROOT/runtime/gui.log`；自定义 `BSIM_GUI_STATE` 派生独立同目录 `.log` 并仅匹配本启动器所选端口 `:${p}/?token=`。

## 复现

```sh
export BSIM_GUI_STATE=$PWD/runtime/explore/c4-2026-12-02/guiA.state
bash tools/dev/gui.sh start --port 3151 --workspace runtime/explore/c4-2026-12-02/a/ws --json
# 另一个 shell：
export BSIM_GUI_STATE=$PWD/runtime/explore/c4-2026-12-02/guiB.state
bash tools/dev/gui.sh start --port 3152 --workspace runtime/explore/c4-2026-12-02/b/ws --json
# 比较 guiB.state 的 GUI_PORT 与 GUI_URL 的端口；lsof -nP -iTCP:3151 -iTCP:3152 -sTCP:LISTEN
```

证据：`runtime/explore/c4-2026-12-02/evidence/11-*`（两个 state、lsof、各自 `/bizsim/workspace` 响应）。

## 本该红的检查

- **并发入口**：launcher 没有"两个 launcher 同时启动"的测试；`BSIM_GUI_STATE` 隔离只验了 state，没验日志。
- **verify**：`start --verify` 只验"200 + 有 workspace"，不验"这个 workspace 是我要求的那一个"。

## 修复编组

- 编组: cluster
- 共同契约: `tools/dev/gui.sh` 的 state/log/pid/port/workspace 四元组与 caller reach 探针必须锚定真实进程归属、每会话日志隔离、单宿主切换与 `assertWorkspace` 合法性（Family F8）
- 同组: BUG-348, BUG-338, BUG-340, BUG-349, BUG-350, BUG-404, BUG-405
- 不并组: BUG-397/399/400/401/402/403/406（CLI/host/env.sh 契约，已在 C6a 归档）

## 修好判据

- 永久回归: tests/checks/dev/fresh-start.test.mjs :: gui launcher isolates logs per state file matches own port URL and verifies requested workspace

## 红绿证据

- 先红: `node --test --test-name-pattern="gui launcher isolates logs per state file matches own port URL and verifies requested workspace" tests/checks/dev/fresh-start.test.mjs` -> FAIL (`custom state must isolate its log file: false !== true`)
- 后绿: 同一命令 -> pass (1/1); `fresh-start.test.mjs` + `gui-permission-mode.test.mjs` 28/28 pass
- 变异: `pnpm backlog:prove-red BUG-348-launcher-adopts-another-sessions-token-url`（反向补丁见下）

```diff
--- a/tools/dev/gui.sh
+++ b/tools/dev/gui.sh
@@ -42,10 +42,4 @@
 STATE="${BSIM_GUI_STATE:-$ROOT/runtime/gui.state}"
 PERMISSION_FILE="$ROOT/runtime/dev-permission-mode"
-if [ "$STATE" = "$ROOT/runtime/gui.state" ]; then
-  LOG="$ROOT/runtime/gui.log"
-elif [ "${STATE%.state}" != "$STATE" ]; then
-  LOG="${STATE%.state}.log"
-else
-  LOG="${STATE}.log"
-fi
+LOG="$ROOT/runtime/gui.log"
 DEFAULT_PORT=3132
```

## 修复关联

- 修复 change：`dev-gui-launcher-integrity`
- 落地系统路径：`tools/dev/gui.sh`
- 回归测试：`tests/checks/dev/fresh-start.test.mjs`
- 删掉了哪份事实副本或调用者义务：`BSIM_GUI_STATE` 派生独立 `.log`，URL 抓取锚定所选端口 `:${p}/?token=`，且 `verify_gui` 校验 `/bizsim/workspace` 与请求工作区规范化路径一致。
