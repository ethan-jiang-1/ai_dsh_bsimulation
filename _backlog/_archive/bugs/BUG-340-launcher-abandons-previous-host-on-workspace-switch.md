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

# BUG-340: switching --workspace starts a second host, overwrites the only record, and leaves the old host running

## 症状

`tools/dev/gui.sh` 头注释宣称 "the launcher never starts a second host on the dev home"，实测换 `--workspace` 再 `start` 时会：新起一个宿主、覆盖唯一一条 state 记录、**不提旧 pid 也不停旧宿主**。重复换 workspace 三次后，同一个 dev home 上同时有三个 host 在监听（3144/3145/3147），state 只剩最后一个。`stop` 只停 state 里记录的那一个，其余继续运行，而启动器已经没有任何记录能找回它们（错误面：同一 home 上多宿主并发写 `storages/`，且 `gui.sh status` 永远只描述其中一个）。

```text
start --workspace a/ws --port 3144 → started pid 31786
start --workspace b/ws --port 3145 → started pid 32834      (stderr 未提 31786)
start --workspace a/ws --port 3147 → started pid 39514      (stderr 未提 32834)
gui.sh stop → stopped dev GUI pid 39514
lsof → 3144 与 3145 仍在 LISTEN，state 已删除
```

契约出处：`tools/dev/gui.sh` 头部 "Reuse-first: a healthy server recorded in `runtime/gui.state` ... is returned as-is, so the launcher never starts a second host on the dev home"。

同族：BUG-338（记录指向未验证的 pid）、BUG-348（记录指向别人的 URL）。

## 根因

- **trigger**：已有健康 dev 宿主记录在 `STATE` 中，用户使用不同的 `--workspace`（或 `--no-reuse` / 不同 `--port` / `--source` 不匹配）再次执行 `tools/dev/gui.sh start`。
- **mechanism**：`tools/dev/gui.sh::start_server` 检测到不可复用后仅打印提示并直接启动第二个宿主、覆盖唯一 `STATE` 文件，未先停止此前由本 `STATE` 记录且归属有效的旧宿主。
- **symptom**：同一 dev home 上残留多个无人管理的并发宿主进程，`stop` 只能停最后一个。
- **boundary**：当新旧 workspace 规范化后一致且满足复用条件时仍必须 `reused` 原宿主不重启；当旧 `GUI_PID` 不归属 `GUI_PORT`（`BUG-338`）时绝不误杀无关进程。

## 复现

```sh
export BSIM_GUI_STATE=$PWD/runtime/explore/c4-2026-12-02/gui.state
bash tools/dev/gui.sh start --workspace runtime/explore/c4-2026-12-02/a/ws --port 3144
bash tools/dev/gui.sh start --workspace runtime/explore/c4-2026-12-02/b/ws --port 3145
bash tools/dev/gui.sh start --workspace runtime/explore/c4-2026-12-02/a/ws --port 3147
lsof -nP -iTCP:3144 -iTCP:3145 -iTCP:3147 -sTCP:LISTEN   # 三个宿主都在
bash tools/dev/gui.sh stop
lsof -nP -iTCP:3144 -iTCP:3145 -sTCP:LISTEN              # 仍在监听，记录已丢
```

会话证据：`runtime/explore/c4-2026-12-02/evidence/05-*`（三次 `--json`、stop 前后 `lsof` 对比）。

## 本该红的检查

- **入口**：没有"换 workspace 后旧宿主必须被停、记录必须完整"的启动器测试；现有覆盖只测单条记录复用。
- **可见性**：state 只有单槽，没有 pid 清单，所以泄漏对 `status` 不可见。

## 修复编组

- 编组: cluster
- 共同契约: `tools/dev/gui.sh` 的 state/log/pid/port/workspace 四元组与 caller reach 探针必须锚定真实进程归属、每会话日志隔离、单宿主切换与 `assertWorkspace` 合法性（Family F8）
- 同组: BUG-348, BUG-338, BUG-340, BUG-349, BUG-350, BUG-404, BUG-405
- 不并组: BUG-397/399/400/401/402/403/406（CLI/host/env.sh 契约，已在 C6a 归档）

## 修好判据

- 永久回归: tests/checks/dev/fresh-start.test.mjs :: gui launcher stops the previous host when switching to a different workspace

## 红绿证据

- 先红: `node --test --test-name-pattern="gui launcher stops the previous host when switching to a different workspace" tests/checks/dev/fresh-start.test.mjs` -> FAIL (`previous host pid must be stopped on workspace switch: true !== false`)
- 后绿: 同一命令 -> pass (1/1); `fresh-start.test.mjs` + `gui-permission-mode.test.mjs` 28/28 pass
- 变异: `pnpm backlog:prove-red BUG-340-launcher-abandons-previous-host-on-workspace-switch`（反向补丁见下）

```diff
--- a/tools/dev/gui.sh
+++ b/tools/dev/gui.sh
@@ -582,7 +582,4 @@
         fi
       fi
     fi
-    if pid_owns_port "$GUI_PID" "$GUI_PORT"; then
-      stop_gui
-    fi
   fi
```

## 修复关联

- 修复 change：`dev-gui-launcher-integrity`
- 落地系统路径：`tools/dev/gui.sh`
- 回归测试：`tests/checks/dev/fresh-start.test.mjs`
- 删掉了哪份事实副本或调用者义务：`start_server()` 在切换工作区或 `--no-reuse` 起新宿主前先停止此前归属有效的旧宿主，不再遗留孤儿进程。
