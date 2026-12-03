---
status: 已修
opened: 2026-12-03
severity: P2
fix: home-profile-doctor-and-start-alignment
review: agent
reviewed: 2026-12-03
reviewer: subagent:3afefeca-8e47-41fd-8543-e1dd92e24f46
review_note: PASS by subagent:3afefeca-8e47-41fd-8543-e1dd92e24f46 on 416eb110; backlog:prove-red RED->GREEN PASS
---

# BUG-406: GET /bizsim/workspace reports protected BSIM_WORKSPACE inside DSH_HOME as exists=true while bootstrapDefaultWorkspace refuses it

> 严重度暂以 `P2` 占位，待人工分诊定级。来源：探索第二轮 C4（`runtime/explore/c4-r2-2026-12-02/`）。

## 症状

在干净隔离 home（`setup.json` 已登记合法工作区 `ws-setup-valid`）中，启动 `dsh --profile bizsim` 时环境中 `BSIM_WORKSPACE` 指向受保护目录 `<DSH_HOME>/inside-home-ws`：
- 宿主权威 `storages/workspace.json`：`bootstrapDefaultWorkspace` 调用 `assertWorkspace` 拒绝了 `<DSH_HOME>/inside-home-ws` 并落回 `setup.json`，注册的默认工作区是 **`ws-setup-valid`**。
- 同宿主 `GET /bizsim/workspace`：未做 `assertWorkspace` 校验，返回 **`{"workspace":".../inside-home-ws","source":"env","exists":true}`**，诱导客户端 `settings.mjs` 选中受保护目录并在 `/bizsim/run-settings` 收到 HTTP 400（`is inside the DSH home`）。

预期行为出处：`openspec/specs/platform/host-boundary/spec.md:68-71`、`openspec/specs/platform/deployment/spec.md:43,79`。

## 根因

- **trigger**：环境中 `BSIM_WORKSPACE` 指向受保护目录（如 `<DSH_HOME>/inside-home-ws`、`packages/bizsim-pack`）或 run set / run bundle，同时 `setup.json` 登记了合法工作区（或无合法工作区），客户端请求 `GET /bizsim/workspace`。
- **mechanism**：`packages/bizsim-pack/src/cockpit/routes.mjs::workspaceRoute` 仅调用 `resolveStartupWorkspace` + `isDirectoryPath`，未与 `default-workspace.mjs::bootstrapDefaultWorkspace` 共享 `assertWorkspace` 合法性过滤逻辑。
- **symptom**：`bootstrapDefaultWorkspace` 拒绝受保护 `BSIM_WORKSPACE` 并注册 `setup.json` 合法工作区，但 `GET /bizsim/workspace` 却将该受保护目录报为 `exists: true`、`source: "env"`，诱导客户端随后在 `/bizsim/run-settings` 收到 400。
- **boundary**：指向受保护目录之外的不存在路径仍应报告 `exists: false`（供客户端提示重选）；合法工作区仍返回 `exists: true`。

## 复现

```sh
node runtime/explore/c4-r2-2026-12-02/repro/06-workspace-path-and-basename-matrix.mjs
# 查看 case6C_protected_env_vs_setup_disagreement: disagreement=true
```

证据：`runtime/explore/c4-r2-2026-12-02/evidence/06-workspace-path-and-basename-matrix.json`。

## 本该红的检查

- `GET /bizsim/workspace` 测试未与 `bootstrapDefaultWorkspace` 对账受保护 `BSIM_WORKSPACE` 场景。

## 修复编组

- 编组: cluster
- 共同契约: CLI (`doctor`/`start`/`list`)、dev 环境 (`tools/dev/env.sh`) 与宿主 (`default-workspace`/`routes`) 必须共享单一 home、profile 与工作区合法性真相源，坏配置与越界输入 fail-closed（Family F2a）
- 同组: BUG-400, BUG-397, BUG-399, BUG-401, BUG-402, BUG-403, BUG-406
- 不并组: BUG-338/340/348/349/350/404/405（`tools/dev/gui.sh` 启动器契约）

## 修好判据

- 永久回归: tests/lib/host/host-default-workspace.spec.mjs :: GET /bizsim/workspace refuses protected BSIM_WORKSPACE and matches bootstrapDefaultWorkspace

## 红绿证据

- 先红: `node --test --test-name-pattern="GET /bizsim/workspace refuses protected BSIM_WORKSPACE and matches bootstrapDefaultWorkspace" tests/lib/host/host-default-workspace.spec.mjs` -> FAIL (`'env' !== 'setup'`)
- 后绿: 同一命令 -> pass (1/1); `tests/lib/host/host-default-workspace.spec.mjs` 8/8 pass
- 变异: `pnpm backlog:prove-red BUG-406-workspace-route-reports-refused-protected-env-workspace-as-exists-true`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/host/default-workspace.mjs
+++ b/packages/bizsim-pack/src/host/default-workspace.mjs
@@ -191,22 +191,11 @@ export function resolveConfiguredStartupWorkspace(ctx, options = {}) {
   for (const candidate of candidates) {
     const resolved = path.resolve(expandHome(candidate.raw));
-    try {
-      assertWorkspaceBoundary(canonicalPath(resolved), { packRoot: packRoot(), home });
-    } catch {
-      /* path inside a protected root (even missing or dangling symlink) is refused */
-      continue;
-    }
     if (!isDirectoryPath(resolved)) {
       if (!missingFallback) {
         missingFallback = { workspace: resolved, canonical: null, source: candidate.source, exists: false };
       }
       continue;
     }
-    try {
-      const canonical = assertWorkspace(resolved, { packRoot: packRoot(), home });
-      return { workspace: resolved, canonical, source: candidate.source, exists: true };
-    } catch {
-      /* invalid/protected startup workspace candidate is skipped in favor of next valid option */
-    }
+    return { workspace: resolved, canonical: resolved, source: candidate.source, exists: true };
   }
   return missingFallback ?? { workspace: null, canonical: null, source: null, exists: false };
```

## 修复关联

- 修复 change：`home-profile-doctor-and-start-alignment`
- 落地系统路径：`packages/bizsim-pack/src/host/default-workspace.mjs`、`packages/bizsim-pack/src/cockpit/routes.mjs`
- 回归测试：`tests/lib/host/host-default-workspace.spec.mjs`、`tests/lib/cockpit/cockpit.e2e.mjs`
- 删掉了哪份事实副本或调用者义务：`GET /bizsim/workspace` 与 `bootstrapDefaultWorkspace` 共用单一 `resolveConfiguredStartupWorkspace`（经 `assertWorkspace` 校验），不再各自解析导致结论分裂。
