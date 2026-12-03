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

# BUG-349: gui.sh accepts and reports a run set or run bundle as a workspace that the host refuses to register

## 症状

`gui.sh --workspace <ws>/runs`（run set）或 `<ws>/runs/case-x`（run bundle）会被接受并报告为 workspace，但产品其余入口说它不是：

| 入口 | 结果 |
|---|---|
| `gui.sh start --workspace …/a/ws/runs --json` | `workspace=…/a/ws/runs`，`status: started` |
| `gui.sh --check --workspace …/a/ws/runs` | `launch: ready` |
| `GET /bizsim/workspace` | `{"source":"env","exists":true}`（`exists` 只表示目录存在） |
| 宿主 bootstrap 的 `assertWorkspace` | 拒绝 → 不注册到 `storages/workspace.json` |
| `bsim doctor --workspace …/a/ws/runs` | `is a run set, not a project directory` |
| `bsim init --workspace …/a/ws/runs` | exit 2 |

即"报告可用 workspace"与"权威入口拒绝它"同时成立；用户看到启动成功，实际案件列表来自别的（或没有）工作区。对照：不存在的路径倒是诚实地 rc=1。

与 BUG-332 同一契约（"报告的 workspace 必须能被权威入口接受"），这是 run set / run bundle 这个边角。

## 根因

- **trigger**：向 `tools/dev/gui.sh` 传入 `<ws>/runs`（run set）、`<ws>/runs/case-x`（run bundle）或受保护目录作为 `--workspace`。
- **mechanism**：`tools/dev/gui.sh` 仅检查 `[ -d "$workspace" ]`，未复用产品单一真相源 `packages/bizsim-pack/src/lib/workspace.mjs::assertWorkspace`。
- **symptom**：`gui.sh --check` / `start` 接受并报告该目录为合法 workspace，而宿主 `bootstrapDefaultWorkspace` 与 `bsim doctor`/`init` 拒绝它。
- **boundary**：合法项目目录（含相对路径、符号链接与默认 `runtime/default-bsim-workspace`）以及无 `src/lib/workspace.mjs` 的最小 `freshRoot` 测试夹具仍必须正常通过。

## 复现

```sh
export BSIM_GUI_STATE=$PWD/runtime/explore/c4-2026-12-02/gui.state
bash tools/dev/gui.sh start --workspace runtime/explore/c4-2026-12-02/a/ws/runs --json
curl -s "<url>/bizsim/workspace"                        # exists:true, source:env
cat <DSH_HOME>/storages/workspace.json                   # 该路径未注册
pnpm -s bsim doctor --workspace runtime/explore/c4-2026-12-02/a/ws/runs   # is a run set, not a project directory
```

证据：`runtime/explore/c4-2026-12-02/evidence/06-*`（`--json`、registry、`/bizsim/workspace`、doctor）。

## 本该红的检查

- **入口**：launcher 的 workspace 校验只有 `-d`（目录存在），没有与宿主 `assertWorkspace` 同一判据。
- **共享判据**：`qualifiesAsWorkspace` 已存在于 `src/lib/workspace.mjs`，launcher 没有消费它。

## 修复编组

- 编组: cluster
- 共同契约: `tools/dev/gui.sh` 的 state/log/pid/port/workspace 四元组与 caller reach 探针必须锚定真实进程归属、每会话日志隔离、单宿主切换与 `assertWorkspace` 合法性（Family F8）
- 同组: BUG-348, BUG-338, BUG-340, BUG-349, BUG-350, BUG-404, BUG-405
- 不并组: BUG-397/399/400/401/402/403/406（CLI/host/env.sh 契约，已在 C6a 归档）

## 修好判据

- 永久回归: tests/checks/dev/fresh-start.test.mjs :: gui launcher refuses run sets run bundles and protected roots as workspace

## 红绿证据

- 先红: `node --test --test-name-pattern="gui launcher refuses run sets run bundles and protected roots as workspace" tests/checks/dev/fresh-start.test.mjs` -> FAIL (`gui.sh check must refuse run-set: actual 0`)
- 后绿: 同一命令 -> pass (1/1); `fresh-start.test.mjs` + `gui-permission-mode.test.mjs` 28/28 pass
- 变异: `pnpm backlog:prove-red BUG-349-launcher-accepts-run-set-as-workspace`（反向补丁见下）

```diff
--- a/tools/dev/gui.sh
+++ b/tools/dev/gui.sh
@@ -216,5 +216,3 @@
-if [ "$workspace_set" = "1" ] || { [ -d "$workspace" ] && [ "$action" != "status" ] && [ "$action" != "stop" ]; }; then
-  workspace="$(validate_workspace "$workspace")" || exit 1
-fi
+true
 
 # The host's DSH file policy is a launch decision, not a per-command one. It is
```

## 修复关联

- 修复 change：`dev-gui-launcher-integrity`
- 落地系统路径：`tools/dev/gui.sh`
- 回归测试：`tests/checks/dev/fresh-start.test.mjs`
- 删掉了哪份事实副本或调用者义务：`tools/dev/gui.sh::validate_workspace` 直接复用 `packages/bizsim-pack/src/lib/workspace.mjs::assertWorkspace`，统一拒绝 run set、run bundle 与受保护根。
