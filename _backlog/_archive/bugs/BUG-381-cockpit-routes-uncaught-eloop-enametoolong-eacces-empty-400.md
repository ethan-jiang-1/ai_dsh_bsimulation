---
status: 已修
opened: 2026-12-03
severity: P2
fix: cockpit-route-containment-and-errors
review: agent
reviewed: 2026-12-02
reviewer: subagent:11e67be0-221b-4059-b4ee-0394bd8276c0
review_note: independent review PASS; backlog:prove-red BUG-381 RED then GREEN
---

# BUG-381: /bizsim/projection, /bizsim/final, and GET /bizsim/run-settings throw uncaught ELOOP/ENAMETOOLONG/EACCES returning empty HTTP 400

> 严重度暂以 `P2` 占位，待人工分诊定级。来源：探索第二轮 C2（`runtime/explore/c2-r2-2026-12-02/`）。

## 症状

在真实 `dsh web --port 0` 宿主上向以下读路由传入符号链接环（`ELOOP` / `G18`）、超长路径段（`ENAMETOOLONG`）或不可读父目录（`EACCES`），路由未捕获异常导致宿主 `web-server` 打出 warn 日志并返回**空响应体 HTTP 400**：
- `GET /bizsim/projection?run=<cycle|300-char|chmod-000>` → `HTTP 400` 空体
- `GET /bizsim/final?run=<cycle|300-char|chmod-000>` → `HTTP 400` 空体
- `GET /bizsim/run-settings?workspace=<cycle>` → `HTTP 400` 空体（`isDshDefaultWorkspace` 调用 `canonicalPath` 抛未捕获 `GrammarError G18: symlink cycle`）

预期行为出处：`docs/architecture/cockpit.md`（非 run 目录应返回结构化 404/错误）；`packages/bizsim-pack/src/cockpit/routes.mjs`（路由应返回结构化 JSON 错误，而非未捕获异常被宿主转为无体 400）。

## 根因

- **trigger**：向 `GET /bizsim/projection`、`GET /bizsim/final` 或 `GET /bizsim/run-settings` 传入符号链接环（`ELOOP` / `GrammarError G18`）、超长路径段（`ENAMETOOLONG`）或无权限父目录（`EACCES`）。
- **mechanism**：`packages/bizsim-pack/src/lib/workspace.mjs::isDirectoryPath` 仅捕获 `ENOENT`/`ENOTDIR`；`packages/bizsim-pack/src/lib/read.mjs::isRenderableRun` 未捕获 `ELOOP`/`ENAMETOOLONG`/`EACCES`；`packages/bizsim-pack/src/cockpit/routes.mjs` 的 `runSetRefusal`、`runFrom` 与 `isDshDefaultWorkspace`（调用 `canonicalPath`）均在 `try/catch` 之外直接向外抛异常。
- **symptom**：路由处理器同步/异步抛出未捕获异常，在真实 `dsh web` 上被转为无体 HTTP 400 并刷出宿主 warn 日志，而非返回结构化 JSON 404/400 错误。

## 复现

```sh
node --test --test-name-pattern="/bizsim/projection, /bizsim/final, and GET /bizsim/run-settings return structured JSON errors on ELOOP, ENAMETOOLONG, and EACCES" tests/lib/cockpit/routes-adversarial.spec.mjs
# 未修前：ELOOP/ENAMETOOLONG/EACCES 直接从未捕获处抛出（宿主转为 HTTP 400 空体）
```

## 本该红的检查

- 路由对抗单测未覆盖 `ELOOP` 符号链接环、超长段 `ENAMETOOLONG` 与无权限父目录 `EACCES`。

## 修复编组

- 编组: cluster
- 共同契约: Cockpit HTTP 路由边界（`session/enter`、`run-settings`、`cases/new`、读路由）必须严格校验绝对路径与直接子目录 containment，对非法/不可读/默认工作区或越界路径 fail-closed 返回结构化 JSON 错误而不修改磁盘或会话绑定
- 同组: BUG-379, BUG-380, BUG-383
- 不并组: BUG-351, BUG-382 (projection partial degradation, closed in cockpit-projection-symlink-degradation)

## 修好判据

- 永久回归: `tests/lib/cockpit/routes-adversarial.spec.mjs :: /bizsim/projection, /bizsim/final, and GET /bizsim/run-settings return structured JSON errors on ELOOP, ENAMETOOLONG, and EACCES`
- 边界条件: 构造真实符号链接环（`a -> b -> a`）、300 字符路径段（`ENAMETOOLONG`）与 `chmod 000` 不可读父目录（非 root 时生效），断言 `/bizsim/projection`、`/bizsim/final` 与 `GET /bizsim/run-settings` 均不抛未捕获异常且返回包含 `error` 字段的结构化 JSON（404 `not-a-run` 或 400）。

## 红绿证据

- 先红: `node --test --test-name-pattern="/bizsim/projection, /bizsim/final, and GET /bizsim/run-settings return structured JSON errors on ELOOP, ENAMETOOLONG, and EACCES" tests/lib/cockpit/routes-adversarial.spec.mjs` -> FAIL (`Error: ELOOP: too many symbolic links encountered, stat ...` at `isDirectoryPath`)
- 后绿: 同一命令 -> pass (1/1); cockpit/run-settings/host/defensive 套件 127/127 pass
- 变异: `pnpm backlog:prove-red BUG-381-cockpit-routes-uncaught-eloop-enametoolong-eacces-empty-400`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/workspace.mjs
+++ b/packages/bizsim-pack/src/lib/workspace.mjs
@@ -242,9 +242,7 @@ export function isDirectoryPath(dir) {
   try {
     return fs.statSync(dir).isDirectory();
   } catch (error) {
-    if (['ENOENT', 'ENOTDIR', 'ELOOP', 'ENAMETOOLONG', 'EACCES', 'EPERM'].includes(error?.code)) {
-      return false;
-    }
+    if (error?.code === 'ENOENT' || error?.code === 'ENOTDIR') return false;
     throw error;
   }
 }
```

## 修复关联

- 修复 change：`cockpit-route-containment-and-errors`
- 落地系统路径：`packages/bizsim-pack/src/lib/workspace.mjs`、`packages/bizsim-pack/src/lib/read.mjs`、`packages/bizsim-pack/src/cockpit/routes.mjs`
- 回归测试：`tests/lib/cockpit/routes-adversarial.spec.mjs`
- 删掉了哪份事实副本或调用者义务：在路径探测原语（`isDirectoryPath`、`isRenderableRun`、`runSetRefusal`、`isDshDefaultWorkspace`）内统一收口 `ELOOP`/`ENAMETOOLONG`/`EACCES`/`G18`，让读路由始终返回结构化 JSON 错误。
