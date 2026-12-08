---
status: 已修
opened: 2026-12-04
severity: P1
fix: fix-cockpit-route-guards-and-projections
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:d5acdaaf-7211-4da2-bf93-f43ed76e1aba
review_note: backlog:prove-red BUG-452 RED then GREEN; 125/125 cockpit/run-settings tests + verify:fast pass
---

# BUG-452: GET /bizsim/projection 跟随指向工作区外的 symlink run 目录并返回 200 投影数据，绕过案件符号链接隔离

## 症状

与 `POST /bizsim/cases`（遇到工作区内 symlink 时拒绝）及 `GET /bizsim/final`（`finalFile` 拒绝 symlink `FINAL.md`）不同，对 `GET /bizsim/projection?run=<symlink-to-case>` 传入指向工作区外任意 case 目录的符号链接时，宿主直接穿透 symlink 读取外部 `state.json` 并返回 `200 OK` 完整投影数据（实测 `id: "outside-case"` 正常返回）。

## 根因

`packages/bizsim-pack/src/cockpit/routes.mjs` 中 `projectionRoute` 调用 `isRunDir`（`packages/bizsim-pack/src/host/workspace.mjs` 导出自 `lib/read.mjs:isRenderableRun`）仅做存在性与内部只读校验，未检查传入 `?run=` 本身及其工作区容器是否为符号链接（`lstat`）。trigger 为查询参数 `?run=` 传入指向外部目录的 symlink，mechanism 为 `projectionRoute` 与 `runFrom` 未对请求 `run` 路径执行 symlink 拒绝守卫，symptom 为投影读模型接口绕过工作区符号链接隔离规则并返回外部目录信息。Adjacent boundary：合法非 symlink 工作区及其内部真实 `case-*` 读取须不受影响（工作区经合法别名进入时与 `runInsideWorkspace` 契约一致）；可通过分别调用 `POST /bizsim/cases` 与 `GET /bizsim/projection?run=<symlink>` 对照返回码证伪。

## 复现

```sh
# 1. 创建位于工作区之外的 outside-case（bsim init）
# 2. 创建指向 outside-case 的符号链接 symlink-to-case
# 3. 请求 GET /bizsim/projection?run=<symlink-to-case>
# 结果: 返回 HTTP 200 与 {"run":{"id":"outside-case",...}}
```

## 本该红的检查

`tests/` 仅测试了工作区内 `runs` 或 `FINAL.md` 的 symlink 拒绝，未对 `GET /bizsim/projection?run=<symlink>` 做符号链接拒绝测试。

## 修复编组

- 编组: cluster
- 共同契约: `cockpit/projection`（路由安全隔离、参数校验与进程阶段投影一致：`cockpit/routes.mjs`、`cockpit/new-case.mjs` 与 `cockpit/process.mjs`）。
- 同组: BUG-452, BUG-475, BUG-453, BUG-454, BUG-436
- 不并组: BUG-458/468（`platform/host-boundary` 会话恢复与回执族，已归档）。

## 修好判据

- 永久回归: tests/lib/cockpit/routes-adversarial.spec.mjs :: /bizsim/projection and /bizsim/final refuse symlinked run and symlinked runs directories
- 边界保持绿色: 工作区内正常 `runs/case-*`（含 macOS `/var -> /private/var` 系统链接上层）读取仍返回 200。

## 红绿证据

- 先红: `node --test --test-name-pattern="/bizsim/projection and /bizsim/final refuse symlinked run and symlinked runs directories" tests/lib/cockpit/routes-adversarial.spec.mjs` -> `AssertionError: 200 !== 400`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-452-projection-route-follows-symlinked-run-outside-workspace`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/cockpit/routes.mjs
+++ b/packages/bizsim-pack/src/cockpit/routes.mjs
@@ -109,10 +109,5 @@
   if (!isRunDir(run)) {
     send(res, 404, { error: 'run bundle not found', code: 'not-a-run' });
     return;
   }
-  const symRefusal = symlinkedRunRefusal(run);
-  if (symRefusal) {
-    send(res, 400, symRefusal);
-    return;
-  }
   try {
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-cockpit-route-guards-and-projections/proposal.md`
- `packages/bizsim-pack/src/cockpit/routes.mjs`
- `tests/lib/cockpit/routes-adversarial.spec.mjs`
