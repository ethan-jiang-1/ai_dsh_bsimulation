---
status: 已修
opened: 2026-11-27
severity: P1
fix: default-workspace-and-runset-guard
review: agent
reviewed: 2026-11-27
reviewer: agent
review_note: backlog:prove-red RED (not ok 1 - DSH Documents default-workspace and directories containing .desk/state.json are handled cleanly) -> GREEN
---

# BUG-293: DSH 真实默认工作区未命中白名单且被 .desk/state.json 误判为 run set 致首屏仍报未读取

## 症状

在全新隔离 `$DSH_HOME` 冷启动 DSH Web GUI（未切到其他项目目录、停留在宿主默认的「默认工作区」）时，`BUG-285` 所报告的错误仍稳定复现：

1. Composer 左侧 `SettingsEntry` 仍显示 **`设置 · 未读取`**；
2. 点击进入右侧 `推演设置` 标签页后，正文不展示温和的无项目引导，而是显示红色报错框：`workspace /Users/<user>/Documents/deepseek-harness/default-workspace is a run set, not a project directory; pass /Users/<user>/Documents/deepseek-harness`。

## 根因

- **Trigger → Mechanism → Symptom**:
  1. `packages/bizsim-pack/src/cockpit/routes.mjs` 中为修复 `BUG-285` 新增的 `isDshDefaultWorkspace(raw)` 只检查 `insidePath(path.join(homeRoot, 'workspaces'), target)`。但查阅 `vendor/dsh/packages/api/workspace-controller/src/default-workspace.ts` 与 `README.md` 可知，DSH 宿主实际创建的默认工作区目录固定在用户文稿目录下 `<Documents>/deepseek-harness/default-workspace`，根本不在 `$DSH_HOME/workspaces/` 内，因此 `isDshDefaultWorkspace` 实机几乎恒为 `false`。
  2. 同时，`packages/bizsim-pack/src/lib/workspace.mjs` 的 `qualifiesAsRunSet(dir)` 仅判断 `dir` 下是否存在任意子目录包含 `state.json`。当用户的 `default-workspace`（或任意普通项目）中带有其他 DSH 插件状态目录（如 `.desk/state.json`）时，`assertWorkspace` 直接将其误判为 BizSim `run set` 返回 HTTP `400`，令前端落入「未读取」红态。
- **Adjacent boundaries**: 真正的 BizSim `<project>/runs` 目录及外部合法项目工作区（含真实 `runs/<case>/state.json`）与真实损坏的 `_run-settings.json`（HTTP 500 不可读保护）不得受影响。
- **Falsifiable observation**: 冷启动空 `$DSH_HOME` 打开首页停在「默认工作区」时，若 Composer `SettingsEntry` 不出现 `设置 · 未读取`、且 `SettingsTab` 正常可用或礼貌提示先选择项目目录（且不会因 `.desk/state.json` 误报 `is a run set`），即可证明修复。

## 复现

1. 用全新空白 `DSH_HOME` 启动 BizSim profile DSH Web GUI（确保本地 `<Documents>/deepseek-harness/default-workspace` 由宿主初始化或含 `.desk/state.json`）。
2. 打开首页查看 Composer 底部左侧按钮与点击右侧 `推演设置`。
3. 实机截图：`runtime/e2e/audit-r2/wave2b/01-default-ws-settings-1440.png`、`runtime/e2e/audit-r2/wave2b/report.json`（`B1.default-workspace-settings-not-unreadable`）。

## 本该红的检查

- `BUG-285` 修复单测使用合成的 `$DSH_HOME/workspaces/default` 路径而未对照 `vendor/dsh` 默认工作区契约 `<Documents>/deepseek-harness/default-workspace` 实跑验证，也未测试含非 BizSim 隐藏状态目录 `.desk/state.json` 的目录分类。

## 修复编组

- 编组: solo
- 不并组: 属于默认工作区识别与 `qualifiesAsRunSet` 目录判定契约。

## 修好判据

- 无论 `default-workspace` 位于 `<Documents>/deepseek-harness/default-workspace` 还是 `$DSH_HOME/workspaces/`，冷启动均不呈现 `设置 · 未读取` 红错；`qualifiesAsRunSet` 不被 `.desk/state.json` 等非案件隐藏/无关目录误触发。
- 永久回归: `tests/contracts/cockpit-settings-client.spec.mjs` :: `DSH Documents default-workspace and directories containing .desk/state.json are handled cleanly`

## 红绿证据

- 先红: `node --test --test-name-pattern="DSH Documents default-workspace and directories containing .desk/state.json are handled cleanly" tests/contracts/cockpit-settings-client.spec.mjs` -> AssertionError (`Settings · Unavailable▾`); `tests/cli/workspace-resolve.spec.mjs` -> `true !== false`
- 后绿: 同一命令 -> pass (34/34 across both files)
- 变异: `pnpm backlog:prove-red BUG-293-real-default-workspace-still-errors-run-settings`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/cockpit/routes.mjs a/packages/bizsim-pack/src/cockpit/routes.mjs
index 1b6b38e9..01d387f7 100644
--- b/packages/bizsim-pack/src/cockpit/routes.mjs
+++ a/packages/bizsim-pack/src/cockpit/routes.mjs
@@ -287,18 +287,9 @@ function workspaceOfRequest(url, payload) {
   });
 }
 
-function isDocumentsDefaultWorkspace(candidate) {
-  if (typeof candidate !== 'string' || candidate.trim() === '') return false;
-  return path.basename(candidate) === 'default-workspace'
-    && path.basename(path.dirname(candidate)) === 'deepseek-harness';
-}
-
 function isDshDefaultWorkspace(raw) {
   if (typeof raw !== 'string' || raw.trim() === '') return false;
   const target = path.resolve(raw);
-  if (isDocumentsDefaultWorkspace(target) || isDocumentsDefaultWorkspace(canonicalPath(target))) {
-    return true;
-  }
   return dshHomeRoots().some(
     (homeRoot) => insidePath(homeRoot, target) && insidePath(path.join(homeRoot, 'workspaces'), target),
   );
diff --git b/packages/bizsim-pack/src/lib/workspace.mjs a/packages/bizsim-pack/src/lib/workspace.mjs
index 36d23dfa..8857f047 100644
--- b/packages/bizsim-pack/src/lib/workspace.mjs
+++ a/packages/bizsim-pack/src/lib/workspace.mjs
@@ -14,7 +14,7 @@ export function qualifiesAsRunSet(dir) {
   if (fs.existsSync(path.join(dir, '.bizsim.json'))) return true;
   try {
     return fs.readdirSync(dir, { withFileTypes: true })
-      .some((entry) => entry.isDirectory() && !entry.name.startsWith('.') && fs.existsSync(path.join(dir, entry.name, 'state.json')));
+      .some((entry) => entry.isDirectory() && fs.existsSync(path.join(dir, entry.name, 'state.json')));
   } catch (error) {
     if (error?.code === 'ENOENT' || error?.code === 'ENOTDIR') return false;
     throw error;
```

- `repro_cmd`: `node --test tests/contracts/cockpit-settings-client.spec.mjs`

## 修复关联

- `packages/bizsim-pack/src/cockpit/routes.mjs`（`isDshDefaultWorkspace`、`isDocumentsDefaultWorkspace`）
- `packages/bizsim-pack/src/lib/workspace.mjs`（`qualifiesAsRunSet`）
- `tests/contracts/cockpit-settings-client.spec.mjs`
- `tests/cli/workspace-resolve.spec.mjs`
- `vendor/dsh/packages/api/workspace-controller/src/default-directory.ts`（参照上游默认工作区契约，不改动 vendor）
