---
status: 已修
opened: 2026-11-27
severity: P1
fix: session-single-run-ownership-guard
review: agent
reviewed: 2026-11-27
reviewer: agent
review_note: backlog:prove-red BUG-282-new-session-h0-projects-unrelated-single-run RED then GREEN (tests/lib/host/host-workspace.spec.mjs :: unbound fresh session in single-run workspace does not project unrelated single run)
---

# BUG-282: 工作区已有单案时新建会话Paste BP在H0建案前误投影旧案

## 症状

当一个项目工作区内已经存在恰好 **1 个**历史案件（例如 `case-rich`）且该历史案件绑定的是另一会话 ID 时，用户在该工作区点击「新会话」并粘贴全新商业计划书发起 H0：

- 在 H0 尚未调用 `bsim init` 创建新案件之前（例如 Lead 仍在执行 `ask_user_question` 确认任务边界阶段），界面立即把该新会话投影为旧案 `case-rich`：顶栏胶囊显示 `BizSim · 有条件进入`、输入区上方弹出 `case-rich` 进度条（挤压对话区）、右侧栏自动展开并渲染 `case-rich` 简报（而当工作区存在 >= 2 个历史案件时则不会出现该误投影）。

## 根因

- **Trigger → Mechanism → Symptom**: 服务端 `packages/bizsim-pack/src/host/workspace.mjs` 的 `resolveRunForSession(session, { workingDirectory, bound })` 在未找到显式 `bound` 或有效 `workingDirectory` 时，会扫描 `runsIn(workspace)` 并在 `runs.length === 1` 时无条件返回 `{ run: runs[0], source: 'single' }`。于是新建的未绑定会话在产生第一回合前及 H0 确认期间，直接复用工作区内唯一的旧 `run` 做 `/bizsim/projection` 投影，把旧案简报/进度条/自动展开提前投影到新会话上。
- **Adjacent boundaries**: 仅当会话显式通过 `/bizsim/session/enter`（或 `bsim init` / workingDirectory 切入）指向某 `run`，或显式按 `?run=<dir>`（如 `Cases` 预览 / CLI 直连）查询时才应返回该案；多案工作区（`runs.length > 1`）当前已正确返回无绑定空态，单案工作区的新会话不应与多案行为割裂。注意排查既有 CLI/单测是否依赖「目录内只有 1 案时免传 `--run`」的无会话入口，需将无 `sessionId` 的 CLI 兼容与已建立对话的 `session` 隔离。
- **Falsifiable observation**: 在含 1 个旧案 `case-rich` 的工作区新建空白会话并粘贴新 BP 等待 H0 确认时，若界面在 `bsim init` 完成前保持 `no-case` 礼貌静默（无 `case-rich` 胶囊/进度条/自动展开），并在 H0 创建并绑定 `case-nordic-desk` 后立即切换显示 `case-nordic-desk`，则本因成立并被验证修复。

## 复现

1. 准备包含单个历史 `runs/case-rich`（无当前新会话绑定）的项目工作区。
2. 在 DSH Web GUI 中选择该项目工作区启动全新会话，发送一段新项目 BP 等待 `ask_user_question` 弹出。
3. 在未点击确认建案前观察顶栏、输入上方停靠条与右侧栏（实机复现截图与日志：`runtime/e2e/audit/wave3b/01-h0-ask.png`）。

## 本该红的检查

- 既有测试主要在空工作区或已绑定会话上测 `resolveRunForSession`，未覆盖「工作区已存在 1 个不相关的旧案 + 启动全新空白会话执行 H0 对话」的真实回归场景。

## 修复编组

- 编组: solo
- 共同契约: none: one symptom, one contract
- 同组: none
- 不并组: 属于宿主运行时 `resolveRunForSession` 归属判定规则；`BUG-281` 与 `BUG-284` 分别为客户端建会话流程与预览查询 key 选择。

## 修好判据

- 已有 1 个旧案的工作区中新建未绑定会话：在 H0 创建并绑定新案前，`resolveRunForSession` 不得将旧单案误归属为当前新会话的活动简报；创建新案后应直接投影新案。
- 永久回归: `tests/lib/host/host-workspace.spec.mjs` :: `unbound fresh session in single-run workspace does not project unrelated single run`

## 红绿证据

- 先红: `node --test --test-name-pattern "unbound fresh session in single-run workspace does not project unrelated single run" tests/lib/host/host-workspace.spec.mjs` 失败：`AssertionError: foreign single run must not project onto fresh session`（返回了 `case-existing` 而非 `undefined`）；`tests/lib/cockpit/cockpit.e2e.mjs` 同链路断言 `200 !== 404` 失败。
- 后绿: `node --test tests/lib/host/host-workspace.spec.mjs tests/lib/cockpit/cockpit.e2e.mjs` 全部通过（55/55 across host + cockpit suites）。
- 变异: `pnpm backlog:prove-red BUG-282-new-session-h0-projects-unrelated-single-run`

```diff
diff --git b/packages/bizsim-pack/src/cockpit/routes.mjs a/packages/bizsim-pack/src/cockpit/routes.mjs
index 4a16b50b..a2808f9a 100644
--- b/packages/bizsim-pack/src/cockpit/routes.mjs
+++ a/packages/bizsim-pack/src/cockpit/routes.mjs
@@ -393,7 +393,7 @@ function bindRoute(ctx, handler) {
         agent = null;
       }
       const resolved = agent
-        ? resolveRunForSession(agent.session, { workingDirectory: safeService(ctx), allowSingle: false })
+        ? resolveRunForSession(agent.session, { workingDirectory: safeService(ctx) })
         : null;
       if (resolved?.run) {
         url.searchParams.set('run', resolved.run);
diff --git b/packages/bizsim-pack/src/host/workspace.mjs a/packages/bizsim-pack/src/host/workspace.mjs
index 2e16af6d..ba938372 100644
--- b/packages/bizsim-pack/src/host/workspace.mjs
+++ a/packages/bizsim-pack/src/host/workspace.mjs
@@ -48,9 +48,9 @@ export function resolveStartupWorkspace({ env = null, record = null } = {}) {
  * legacy session and is rejected: the new model always puts the project in the
  * header and the run in the working directory.
  * @param {any} session
- * @param {{ workingDirectory?: any, bound?: string | null, allowSingle?: boolean }} [options]
+ * @param {{ workingDirectory?: any, bound?: string | null }} [options]
  */
-export function resolveRunForSession(session, { workingDirectory = null, bound = null, allowSingle = true } = {}) {
+export function resolveRunForSession(session, { workingDirectory = null, bound = null } = {}) {
   if (typeof bound === 'string' && bound !== '') {
     return isRunDir(bound) ? { run: bound, source: 'binding' } : { error: `bound run ${bound} is gone`, runs: [] };
   }
@@ -74,19 +74,6 @@ export function resolveRunForSession(session, { workingDirectory = null, bound =
     return { run: effective, source: 'binding' };
   }
   const runs = runsIn(workspace);
-  const sessionId = session?.header?.id ?? session?.id ?? null;
-  if (typeof sessionId === 'string' && sessionId !== '') {
-    for (const candidate of runs) {
-      try {
-        if (sessionOwnerOf(candidate) === sessionId) return { run: candidate, source: 'owner' };
-      } catch {
-        // An unreadable sibling bundle cannot match ownership; keep scanning.
-      }
-    }
-  }
-  if (!allowSingle) {
-    return { error: 'no run bound to this session', runs };
-  }
   if (runs.length === 1) return { run: runs[0], source: 'single' };
   if (runs.length > 1) {
     return { error: 'multiple runs in this workspace; bind one with /bizsim/session/enter', runs };
```

## 修复关联

- `openspec/changes/archive/2026-11-27-session-single-run-ownership-guard/`
- `packages/bizsim-pack/src/host/workspace.mjs`（`resolveRunForSession`、`allowSingle`、owner 匹配）
- `packages/bizsim-pack/src/cockpit/routes.mjs`（`bindRoute` 传入 `allowSingle: false`）
- `tests/lib/host/host-workspace.spec.mjs`、`tests/lib/cockpit/cockpit.e2e.mjs`（回归测试；`runFrom` / `sessionDirectoryOf` 保持 `allowSingle: true` 兼容无会话工作区查询）
