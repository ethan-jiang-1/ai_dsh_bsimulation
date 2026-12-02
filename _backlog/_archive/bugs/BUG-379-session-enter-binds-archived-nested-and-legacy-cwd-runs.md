---
status: 已修
opened: 2026-12-03
severity: P2
fix: cockpit-route-containment-and-errors
review: agent
reviewed: 2026-12-03
reviewer: subagent:11e67be0-221b-4059-b4ee-0394bd8276c0
review_note: independent review PASS; backlog:prove-red BUG-379 RED then GREEN
---

# BUG-379: POST /bizsim/session/enter binds archived, nested, and cwd-is-run legacy paths and retire accepts relative workspace

> 严重度暂以 `P2` 占位，待人工分诊定级。来源：探索第二轮 C2（`runtime/explore/c2-r2-2026-12-02/`）。

## 症状

`POST /bizsim/session/enter` 在 `mode: "bind"` / `"view"` 下对以下 3 类越界或非法目标均返回 **HTTP 200** 并调用 `workingDirectory.set` 篡改会话绑定；同时 `mode: "retire"` 接受相对路径 `workspace`（按宿主 `process.cwd()` 解析）：
1. **已归档案件**（`<ws>/runs/.archive/case-toarchive__...`）→ `HTTP 200`，执行 `workingDirectory.set`。
2. **非直接子目录的深层嵌套案件**（`<ws>/runs/sub/case-nested`）→ `HTTP 200`，执行 `workingDirectory.set`。
3. **`cwd-is-run` 旧版会话**（`agent.session.header.cwd` 本身是一个 run bundle）→ `HTTP 200`，执行 `workingDirectory.set`（`enterSession` 未检查 `isRunDir(workspace)`，与 `resolveRunForSession` 拒绝 `legacy-cwd-is-run` 不一致）。
4. **`mode: "retire"` 传入相对路径** `workspace: "runtime/explore/c2-r2-2026-12-02/ws"` → `HTTP 200`，按宿主 `process.cwd()` 解析并归档 `s-viewer`。

预期行为出处：`openspec/specs/platform/host-boundary/spec.md`（"Binding refusals (escaping, unknown session, missing `RUN_RECORD.md`, or cwd-is-run legacy sessions) SHALL leave the session usable"；"It SHALL NOT use `process.cwd()`"）；`packages/bizsim-pack/src/lib/paths.mjs`（`G-target` 直接子目录 `<workspace>/runs/<case>`）。

## 根因

- **trigger**：向 `POST /bizsim/session/enter` 传入归档案件 `<ws>/runs/.archive/case-*`、深层嵌套案件 `<ws>/runs/sub/case-*`、`cwd-is-run` 旧版会话，或 `mode="retire"` 搭配相对路径 `workspace`。
- **mechanism**：`packages/bizsim-pack/src/host/workspace.mjs::runInsideWorkspace` 仅做 `insidePath(root, run)` 而不限制为 `<workspace>/runs/` 下的直接非点/非下划线子目录；`enterSession` 未像 `resolveRunForSession` 那样拒绝 `isRunDir(workspace)` 旧会话，也未在 `mode === 'retire'` 校验 `path.isAbsolute(requestedWorkspace)`，导致 `canonicalPath` 按宿主 `process.cwd()` 解析相对路径。
- **symptom**：`POST /bizsim/session/enter` 对上述 4 类非法目标返回 HTTP 200 并篡改会话工作目录或归档不相关工作区的 viewer 会话。

## 复现

```sh
node --test --test-name-pattern="/bizsim/session/enter refuses archived, nested, and cwd-is-run sessions and requires absolute workspace for retire" tests/lib/cockpit/routes-adversarial.spec.mjs
# 未修前：bind archived/nested/legacy 均 200 且 workingDirectory.set 被调用；retire 相对 workspace 200
```

## 本该红的检查

- `session/enter` 契约测试未覆盖 `.archive/*`、深层嵌套 `runs/sub/*`、`cwd-is-run` 旧会话与 `mode=retire` 相对路径。

## 修复编组

- 编组: cluster
- 共同契约: Cockpit HTTP 路由边界（`session/enter`、`run-settings`、`cases/new`、读路由）必须严格校验绝对路径与直接子目录 containment，对非法/不可读/默认工作区或越界路径 fail-closed 返回结构化 JSON 错误而不修改磁盘或会话绑定
- 同组: BUG-380, BUG-381, BUG-383
- 不并组: BUG-351, BUG-382 (projection partial degradation, closed in cockpit-projection-symlink-degradation)

## 修好判据

- 永久回归: `tests/lib/cockpit/routes-adversarial.spec.mjs :: /bizsim/session/enter refuses archived, nested, and cwd-is-run sessions and requires absolute workspace for retire`
- 边界条件: 断言 `bind`/`view` 对 `.archive/case-*`、`runs/sub/case-*`、`cwd-is-run` 旧会话均返回 400 且不调用 `workingDirectory.set`；`mode=retire` 对相对 `workspace` 返回 400 且不归档会话；合法直接子目录 `<ws>/runs/case-alpha` 仍成功返回 200。

## 红绿证据

- 先红: `node --test --test-name-pattern="/bizsim/session/enter refuses archived, nested, and cwd-is-run sessions and requires absolute workspace for retire" tests/lib/cockpit/routes-adversarial.spec.mjs` -> FAIL (`AssertionError: bind on .archive/* must be refused: 200 !== 400`)
- 后绿: 同一命令 -> pass (1/1); cockpit/run-settings/host/defensive 套件 127/127 pass
- 变异: `pnpm backlog:prove-red BUG-379-session-enter-binds-archived-nested-and-legacy-cwd-runs`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/host/workspace.mjs
+++ b/packages/bizsim-pack/src/host/workspace.mjs
@@ -1,5 +1,5 @@
 import path from 'node:path';
-import { canonicalPath } from '../lib/paths.mjs';
+import { canonicalPath, insidePath } from '../lib/paths.mjs';
 import { caseFiles, isRenderableRun } from '../lib/read.mjs';
 import { readRunSetEntries, runSetDir } from '../lib/workspace.mjs';
 
@@ -112,14 +111,8 @@ function runInsideWorkspace(run, workspace) {
     if (error?.code === 'symlink-runs' || error?.code === 'runs-not-directory' || error?.code === 'ENOENT') return false;
     throw error;
   }
-  const canonicalRoot = canonicalOrNull(root);
-  const canonicalRun = canonicalOrNull(run);
-  if (!canonicalRoot || !canonicalRun || canonicalRoot === canonicalRun) return false;
-  const rel = path.relative(canonicalRoot, canonicalRun);
-  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return false;
-  if (rel.includes(path.sep) || rel.includes('/')) return false;
-  if (rel.startsWith('.') || rel.startsWith('_')) return false;
-  return true;
+  if (canonicalPath(root) === canonicalPath(run)) return false;
+  return insidePath(root, run);
 }
 
 /**
```

## 修复关联

- 修复 change：`cockpit-route-containment-and-errors`
- 落地系统路径：`packages/bizsim-pack/src/host/workspace.mjs`
- 回归测试：`tests/lib/cockpit/routes-adversarial.spec.mjs`
- 关联契约：`openspec/specs/platform/host-boundary/spec.md`
- 删掉了哪份事实副本或调用者义务：在唯一会话入口 `host/workspace.mjs` 中收口 `<workspace>/runs/<direct-case>` 约束、`legacy-cwd-is-run` 拒绝与 `retire` 绝对路径校验。
