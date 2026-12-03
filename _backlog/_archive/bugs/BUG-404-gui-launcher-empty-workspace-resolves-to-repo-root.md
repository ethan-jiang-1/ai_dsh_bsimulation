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

# BUG-404: tools/dev/gui.sh start --workspace '' silently resolves to repo root as BSIM_WORKSPACE

> 严重度暂以 `P2` 占位，待人工分诊定级。来源：探索第二轮 C4（`runtime/explore/c4-r2-2026-12-02/`）。

## 症状

执行 `bash tools/dev/gui.sh start --workspace "" --json`（例如脚本中未赋值变量 `--workspace "$WS"`），`gui.sh` 以 **exit 0** 启动宿主并将 **仓库根目录** 设为 `BSIM_WORKSPACE`。原因是 bash 中 `cd "" && pwd` 返回 0 并停留在当前目录（仓库根）。

预期行为出处：`docs/engineering/dev-environment.md:153-155`（dev runs do not pollute the repository root）。

## 根因

- **trigger**：调用 `tools/dev/gui.sh` 时传入空字符串或纯空白 `--workspace ""`。
- **mechanism**：`tools/dev/gui.sh` 参数解析未拒绝空值，随后 `cd "" && pwd` 在 bash 中静默返回 0 并停留在当前目录（仓库根目录）。
- **symptom**：`gui.sh start --workspace ""` 以 exit 0 启动并将仓库根目录设为 `BSIM_WORKSPACE`。
- **boundary**：省略 `--workspace` 时仍默认使用 gitignored 的 `runtime/default-bsim-workspace`。

## 复现

```sh
node runtime/explore/c4-r2-2026-12-02/repro/05-gui-launcher-edge-cases.mjs
# 查看 case5D_empty_workspace_string: resolvedToFakeRepoRoot=true
```

证据：`runtime/explore/c4-r2-2026-12-02/evidence/05-gui-launcher-edge-cases.json`。

## 本该红的检查

- `gui.sh` 启动器测试未覆盖空字符串 `--workspace ""`。

## 修复编组

- 编组: cluster
- 共同契约: `tools/dev/gui.sh` 的 state/log/pid/port/workspace 四元组与 caller reach 探针必须锚定真实进程归属、每会话日志隔离、单宿主切换与 `assertWorkspace` 合法性（Family F8）
- 同组: BUG-348, BUG-338, BUG-340, BUG-349, BUG-350, BUG-404, BUG-405
- 不并组: BUG-397/399/400/401/402/403/406（CLI/host/env.sh 契约，已在 C6a 归档）

## 修好判据

- 永久回归: tests/checks/dev/fresh-start.test.mjs :: gui launcher rejects empty workspace argument instead of resolving to repo root

## 红绿证据

- 先红: `node --test --test-name-pattern="gui launcher rejects empty workspace argument instead of resolving to repo root" tests/checks/dev/fresh-start.test.mjs` -> FAIL (`empty --workspace must be rejected: actual 0`)
- 后绿: 同一命令 -> pass (1/1); `fresh-start.test.mjs` + `gui-permission-mode.test.mjs` 28/28 pass
- 变异: `pnpm backlog:prove-red BUG-404-gui-launcher-empty-workspace-resolves-to-repo-root`（反向补丁见下）

```diff
--- a/tools/dev/gui.sh
+++ b/tools/dev/gui.sh
@@ -108,8 +108,4 @@
 else
-  case "$workspace" in
-    *[![:space:]]*) ;;
-    *) die "--workspace must not be empty" ;;
-  esac
   case "$workspace" in
     /*) ;;
     *) workspace="$(CDPATH= cd -- "$workspace" 2>/dev/null && pwd)" || die "workspace not found: $workspace" ;;
```

## 修复关联

- 修复 change：`dev-gui-launcher-integrity`
- 落地系统路径：`tools/dev/gui.sh`
- 回归测试：`tests/checks/dev/fresh-start.test.mjs`
- 删掉了哪份事实副本或调用者义务：在进入 `cd "$workspace"` 前显式拒绝空字符串或纯空白 `--workspace`，防止回落到仓库根目录。
