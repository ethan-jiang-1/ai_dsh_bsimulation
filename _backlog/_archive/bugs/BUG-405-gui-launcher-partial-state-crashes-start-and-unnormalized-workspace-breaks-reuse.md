---
status: 已修
opened: 2026-12-03
severity: P2
fix: dev-gui-launcher-integrity
review: agent
reviewed: 2026-12-03
reviewer: subagent:292ced26-f2ae-4220-a853-51ad820f433a
review_note: C6b dev-gui-launcher-integrity verified on 99da41bc: 28/28 tests PASS, backlog:prove-red RED->GREEN PASS, verify:fast 21/21 PASS, independent read-only review PASS
---

# BUG-405: gui.sh crashes with unbound GUI_WORKSPACE on partial gui.state and breaks reuse on trailing-slash or symlink workspace paths

> 严重度暂以 `P2` 占位，待人工分诊定级。来源：探索第二轮 C4（`runtime/explore/c4-r2-2026-12-02/`）。

## 症状

1. **部分 `gui.state` 触发 `set -u` 崩溃**：当 `BSIM_GUI_STATE` 含 `GUI_PID`/`GUI_PORT`/`GUI_URL` 但缺 `GUI_WORKSPACE` 时，执行 `gui.sh start --json` 直接 **exit 1**：`tools/dev/gui.sh: line 371: GUI_WORKSPACE: unbound variable`（stdout 为空）。
2. **未规范化路径破坏同一工作区复用**：以 `--workspace <abs>/ws-normal` 启动后，再用 `--workspace <abs>/ws-normal/`（尾斜杠）或指向同一目录的 symlink 启动，因裸字符串比对失败，每次另起新端口的新宿主（port 3150 → 3133 → 3134）。

预期行为出处：`docs/engineering/dev-environment.md:71-80,149-151`（reused as-is, never starts a second host on the dev home）。

## 根因

- **trigger**：(1) `BSIM_GUI_STATE` 仅含 `GUI_PID`/`GUI_PORT`/`GUI_URL` 而缺少 `GUI_WORKSPACE` 时运行 `gui.sh start`；或 (2) 用带尾斜杠或指向同一目录的 symlink 作为 `--workspace` 再次运行 `gui.sh start`。
- **mechanism**：`tools/dev/gui.sh` 开启 `set -u` 且 `read_state()` 未预初始化可选字段，直接展开 `$GUI_WORKSPACE` 崩溃；且复用比对用裸字符串 `[ "$GUI_WORKSPACE" = "$workspace" ]` 而非规范化实路径比对。
- **symptom**：缺 `GUI_WORKSPACE` 的部分 state 触发 `unbound variable` 崩溃；尾斜杠/symlink 同目录被误判为不同工作区导致重复拉起新宿主。
- **boundary**：真正指向不同目录的 `--workspace` 仍必须触发切换（先停旧宿主再起新宿主）。

## 复现

```sh
node runtime/explore/c4-r2-2026-12-02/repro/05-gui-launcher-edge-cases.mjs
# 查看 case5A_partial_and_corrupt_state 与 case5B_trailing_slash_and_symlink_defeat_reuse
```

证据：`runtime/explore/c4-r2-2026-12-02/evidence/05-gui-launcher-edge-cases.json`。

## 本该红的检查

- `gui.sh` 测试未覆盖缺 `GUI_WORKSPACE` 的旧/部分 state 文件以及尾斜杠/symlink 工作区复用。

## 修复编组

- 编组: cluster
- 共同契约: `tools/dev/gui.sh` 的 state/log/pid/port/workspace 四元组与 caller reach 探针必须锚定真实进程归属、每会话日志隔离、单宿主切换与 `assertWorkspace` 合法性（Family F8）
- 同组: BUG-348, BUG-338, BUG-340, BUG-349, BUG-350, BUG-404, BUG-405
- 不并组: BUG-397/399/400/401/402/403/406（CLI/host/env.sh 契约，已在 C6a 归档）

## 修好判据

- 永久回归: tests/checks/dev/fresh-start.test.mjs :: gui launcher survives missing GUI_WORKSPACE in partial state and reuses normalized workspace paths

## 红绿证据

- 先红: `node --test --test-name-pattern="gui launcher survives missing GUI_WORKSPACE in partial state and reuses normalized workspace paths" tests/checks/dev/fresh-start.test.mjs` -> FAIL (`GUI_WORKSPACE: unbound variable`)
- 后绿: 同一命令 -> pass (1/1); `fresh-start.test.mjs` + `gui-permission-mode.test.mjs` 28/28 pass
- 变异: `pnpm backlog:prove-red BUG-405-gui-launcher-partial-state-crashes-start-and-unnormalized-workspace-breaks-reuse`（反向补丁见下）

```diff
--- a/tools/dev/gui.sh
+++ b/tools/dev/gui.sh
@@ -338,6 +338,5 @@
   GUI_PID=""
   GUI_PORT=""
   GUI_URL=""
-  GUI_WORKSPACE=""
   GUI_MODE=""
   GUI_PERMISSION=""
@@ -554,5 +553,3 @@
   if read_state; then
-    if [ -n "${GUI_WORKSPACE:-}" ]; then
-      recorded_ws="$(canonical_dir "$GUI_WORKSPACE" || printf '%s' "$GUI_WORKSPACE")"
-    fi
+    recorded_ws="$GUI_WORKSPACE"
     if [ "$reuse" = "1" ] && { [ -z "$port" ] || [ "$GUI_PORT" = "$port" ]; }; then
```

## 修复关联

- 修复 change：`dev-gui-launcher-integrity`
- 落地系统路径：`tools/dev/gui.sh`
- 回归测试：`tests/checks/dev/fresh-start.test.mjs`
- 删掉了哪份事实副本或调用者义务：`read_state()` 预初始化全部 `GUI_*` 变量避免 `set -u` 崩溃，且通过 `canonical_dir` 规范化工作区路径确保尾斜杠与符号链接正确复用。
