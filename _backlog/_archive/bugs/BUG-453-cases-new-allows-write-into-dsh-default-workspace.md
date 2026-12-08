---
status: 已修
opened: 2026-12-04
severity: P1
fix: fix-cockpit-route-guards-and-projections
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:d5acdaaf-7211-4da2-bf93-f43ed76e1aba
review_note: backlog:prove-red BUG-453-cases-new-allows-write-into-dsh-default-workspace RED then GREEN; archived in 2026-12-04-fix-cockpit-route-guards-and-projections
---

# BUG-453: POST /bizsim/cases/new 未校验 isDshDefaultWorkspace，允许直接及经符号链接向 DSH default-workspace 写入新案件

## 症状

`runSettingsRoute`（`POST /bizsim/run-settings`）和 `intakeImportRoute`（`POST /bizsim/intake/import`）都会通过 `isDshDefaultWorkspace` 拒绝向 DSH 通用默认工作区（`deepseek-harness/default-workspace`）写入 BizSim 状态，但 `newCaseRoute`（`POST /bizsim/cases/new` -> `createCase`）完全未校验 `isDshDefaultWorkspace`：无论直接传入还是通过 symlink 传入默认工作区路径，都会返回 `201 Created` 并在 DSH 默认工作区内真实创建 `runs/case-*` 目录（实测返回 `casePath: ".../deepseek-harness/default-workspace/runs/case-..."`）。

## 根因

`packages/bizsim-pack/src/cockpit/routes.mjs` 中仅 `runSettingsRoute` 与 `intakeImportRoute` 在写路径上调用了 `isDshDefaultWorkspace`，而同一契约家族的 `newCaseRoute` 及 `packages/bizsim-pack/src/cockpit/new-case.mjs` 的 `createCase` 只调用了 `assertWorkspace`（仅排除了 `packRoot` 与 `DSH_HOME`，未排除 `deepseek-harness/default-workspace`）。trigger 为向 `/bizsim/cases/new` 提交位于 DSH 默认工作区（含指向它的 symlink）的 `workspace`，mechanism 为写入口缺失 `isDshDefaultWorkspace` 拦截，symptom 为将案件直接写入用户禁止保存推演设置的 DSH 默认工作区，破坏工作区隔离契约。Adjacent boundary：`default-bsim-workspace` 及用户自建项目目录的新建案件须保持 201 正常；可通过向 `POST /bizsim/cases/new` 传入默认工作区路径观察返回码由预期 `400 dsh-default-workspace` 变为 `201` 证伪。

## 复现

```sh
# 经 registerCockpitRoutes 请求已认证的写路由：
# POST /bizsim/cases/new
# body: { "workspace": "<DOCUMENTS>/deepseek-harness/default-workspace", "bpText": "# BP\nTest\n", "runType": "quick_review", "question": "Test?" }
# (或指向该目录的 symlink)
# 结果: 返回 201 并在 default-workspace/runs/ 下创建新 case 目录
```

## 本该红的检查

`tests/` 验证了 `run-settings` 与 `intake/import` 对 `dsh-default-workspace` 的拒绝，漏掉了同家族写路由 `POST /bizsim/cases/new` 的覆盖。

## 修复编组

- 编组: cluster
- 共同契约: `cockpit/projection`（路由安全隔离与写前校验）。
- 同组: BUG-452

## 修好判据

- 永久回归: tests/lib/cockpit/routes-adversarial.spec.mjs :: POST /bizsim/cases/new refuses DSH default-workspace without creating case directories
- 边界保持绿色: `default-bsim-workspace` 与合法自建工作区仍正常返回 201。

## 红绿证据

- 先红: `node --test --test-name-pattern="POST /bizsim/cases/new refuses DSH default-workspace without creating case directories" tests/lib/cockpit/routes-adversarial.spec.mjs` -> `AssertionError: 201 !== 400`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-453-cases-new-allows-write-into-dsh-default-workspace`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/cockpit/new-case.mjs
+++ b/packages/bizsim-pack/src/cockpit/new-case.mjs
@@ -52,8 +52,2 @@
   const resolvedHome = rawHome === '' ? undefined : path.resolve(rawHome);
-  if (isDshDefaultWorkspace(trimmedWorkspace, resolvedHome)) {
-    throw Object.assign(
-      new Error('DSH default workspace does not store BizSim cases; switch to a BizSim workspace first'),
-      { code: 'dsh-default-workspace' },
-    );
-  }
   const resolved = assertWorkspace(path.resolve(trimmedWorkspace), {
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-cockpit-route-guards-and-projections/proposal.md`
- `packages/bizsim-pack/src/cockpit/new-case.mjs`
- `packages/bizsim-pack/src/host/default-workspace.mjs`
- `tests/lib/cockpit/routes-adversarial.spec.mjs`
