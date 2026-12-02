---
status: 已修
opened: 2026-12-03
severity: P2
fix: cockpit-route-containment-and-errors
review: agent
reviewed: 2026-12-02
reviewer: subagent:11e67be0-221b-4059-b4ee-0394bd8276c0
review_note: independent review PASS; backlog:prove-red BUG-383 RED then GREEN
---

# BUG-383: run-settings and cases/new accept relative workspace paths and POST /bizsim/run-settings writes into hidden DSH default-workspace

> 严重度暂以 `P2` 占位，待人工分诊定级。来源：探索第二轮 C2（`runtime/explore/c2-r2-2026-12-02/`）。

## 症状

1. **相对 `workspace` 路径被按宿主 `process.cwd()` 接受并读写**：
   - `GET /bizsim/run-settings?workspace=.` 与 `?workspace=runtime/explore/c2-r2-2026-12-02/ws` 在真实 `dsh web` 上返回 **HTTP 200**。
   - `POST /bizsim/run-settings` 传入相对 `workspace` 返回 **HTTP 200** 并在 `<host-cwd>/<rel>/runs/_run-settings.json` 落盘。
   - `POST /bizsim/cases/new` 传入相对 `workspace` 返回 **HTTP 201** 并在 `<host-cwd>/<rel>/runs/case-<slug>/state.json` 建案。
   - 对比：`POST /bizsim/cases` 与 `isRenderableRun` 均显式拒绝非绝对路径。
2. **DSH 通用 `default-workspace` 上 GET/POST 不对称**：
   - `POST /bizsim/run-settings` 传入 `.../deepseek-harness/default-workspace` 返回 **HTTP 200** 并在磁盘写出 `runs/_run-settings.json`。
   - 紧接着 `GET /bizsim/run-settings?workspace=.../deepseek-harness/default-workspace` 返回 `{"settings":null,"code":"dsh-default-workspace"}`，把刚刚写成功的设置隐藏掉。

预期行为出处：`openspec/specs/platform/host-boundary/spec.md`（"It SHALL NOT use `process.cwd()`"）；`openspec/specs/cockpit/projection/spec.md` 与 `packages/bizsim-pack/src/host/default-workspace.mjs`（通用 `default-workspace` 应被 `/bizsim/run-settings` 拒绝而非写入设置）。

## 根因

- **trigger**：向 `GET/POST /bizsim/run-settings` 或 `POST /bizsim/cases/new` 传入相对路径 `workspace`，或向 `POST /bizsim/run-settings` 传入 DSH 通用 `default-workspace`。
- **mechanism**：`packages/bizsim-pack/src/cockpit/routes.mjs::workspaceOfRequest` 与 `packages/bizsim-pack/src/cockpit/new-case.mjs::createCase` 直接调用 `path.resolve(raw)` 而未校验 `path.isAbsolute(raw.trim())`，隐式依赖宿主 `process.cwd()`；且 `routes.mjs::runSettingsRoute` 仅在 `GET` 分支调用 `isDshDefaultWorkspace`，漏掉了 `POST` 写分支。
- **symptom**：相对 `workspace` 在宿主 `process.cwd()` 下落盘读写（违反禁用 `process.cwd()` 的 host-boundary 契约）；`POST /bizsim/run-settings` 对 `default-workspace` 返回 200 并写盘，紧随的 `GET` 又将其隐藏为 `dsh-default-workspace`。

## 复现

```sh
node --test --test-name-pattern="/bizsim/run-settings and /bizsim/cases/new require absolute workspace and POST /bizsim/run-settings refuses DSH default-workspace" tests/lib/cockpit/routes-adversarial.spec.mjs
# 未修前：GET/POST run-settings & POST cases/new 对相对 workspace 返回 200/201 并落盘；POST default-workspace 返回 200 写盘而 GET 立即隐藏为 dsh-default-workspace
```

## 本该红的检查

- `BUG-285` / `BUG-293` 仅对 `GET /bizsim/run-settings` 加了 `isDshDefaultWorkspace` 检查，未覆盖 `POST` 写侧，也未对 `run-settings`/`cases/new` 测试相对 `workspace` 路径拒绝。

## 修复编组

- 编组: cluster
- 共同契约: Cockpit HTTP 路由边界（`session/enter`、`run-settings`、`cases/new`、读路由）必须严格校验绝对路径与直接子目录 containment，对非法/不可读/默认工作区或越界路径 fail-closed 返回结构化 JSON 错误而不修改磁盘或会话绑定
- 同组: BUG-379, BUG-380, BUG-381
- 不并组: BUG-351, BUG-382 (projection partial degradation, closed in cockpit-projection-symlink-degradation)

## 修好判据

- 永久回归: `tests/lib/cockpit/routes-adversarial.spec.mjs :: /bizsim/run-settings and /bizsim/cases/new require absolute workspace and POST /bizsim/run-settings refuses DSH default-workspace`
- 边界条件: 断言 `GET/POST /bizsim/run-settings` 与 `POST /bizsim/cases/new` 对相对 `workspace`（如 `.` 或相对子目录）返回 400 且不落盘；`POST /bizsim/run-settings` 对 `.../deepseek-harness/default-workspace` 返回 400 + `code: 'dsh-default-workspace'` 且不创建 `runs/_run-settings.json`。

## 红绿证据

- 先红: `node --test --test-name-pattern="/bizsim/run-settings and /bizsim/cases/new require absolute workspace and POST /bizsim/run-settings refuses DSH default-workspace" tests/lib/cockpit/routes-adversarial.spec.mjs` -> FAIL (`AssertionError: GET run-settings relative workspace must return 400: 200 !== 400`)
- 后绿: 同一命令 -> pass (1/1); cockpit/run-settings/host/defensive 套件 127/127 pass
- 变异: `pnpm backlog:prove-red BUG-383-run-settings-and-cases-new-accept-relative-ws-and-default-ws-post`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/cockpit/routes.mjs
+++ b/packages/bizsim-pack/src/cockpit/routes.mjs
@@ -309,10 +304,8 @@ function workspaceRoute(defaultWorkspaceConfig = undefined) {
 function workspaceOfRequest(url, payload) {
   const raw = payload?.workspace ?? url.searchParams.get('workspace');
   if (typeof raw !== 'string' || raw.trim() === '') throw new Error('workspace is required');
-  const trimmed = raw.trim();
-  if (!path.isAbsolute(trimmed)) throw new Error('workspace must be an absolute path');
   const home = (process.env.BSIM_HOME || process.env.DSH_HOME || '').trim();
-  return assertWorkspace(path.resolve(trimmed), {
+  return assertWorkspace(path.resolve(raw), {
     packRoot: packRoot(),
     home: home === '' ? undefined : path.resolve(home),
   });
```

## 修复关联

- 修复 change：`cockpit-route-containment-and-errors`
- 落地系统路径：`packages/bizsim-pack/src/cockpit/routes.mjs`、`packages/bizsim-pack/src/cockpit/new-case.mjs`
- 回归测试：`tests/lib/cockpit/routes-adversarial.spec.mjs`
- 相关历史卡：`_backlog/_archive/bugs/BUG-285-default-workspace-run-settings-http-400.md`、`_backlog/_archive/bugs/BUG-293-real-default-workspace-still-errors-run-settings.md`
- 删掉了哪份事实副本或调用者义务：在 `workspaceOfRequest`、`createCase` 与 `runSettingsRoute` POST 分支统一收口绝对路径与 `isDshDefaultWorkspace` 拒绝，消除对宿主 `process.cwd()` 的隐式依赖与 GET/POST 不对称。
