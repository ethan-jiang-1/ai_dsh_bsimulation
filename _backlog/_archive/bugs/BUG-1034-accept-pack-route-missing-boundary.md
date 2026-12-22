---
status: 已修
opened: 2026-12-23
severity: P0
source: contract
fix: round6-cockpit-and-client-truth
family: round6-cockpit-route-boundary
review: agent
reviewed: 2026-12-23
reviewer: subagent:2b9608b4-751b-49b3-91cb-8636fc29aac1
review_note: pnpm backlog:prove-red BUG-1034-accept-pack-route-missing-boundary: RED->GREEN; 14/14 Change 5 fixes verified; BUG-1042 closed 不修; approved by subagent:2b9608b4-751b-49b3-91cb-8636fc29aac1
---

# BUG-1034: `POST /bizsim/case/accept-pack` lacks workspace/protected-root boundary checks and leaks host paths

## 症状

`POST /bizsim/case/accept-pack` accepts an arbitrary absolute `run` path outside user project workspaces — including a run bundle inside `DSH_HOME` (`<DSH_HOME>/runs/case-in-home`) — and mutates `state.json`, appends `logs/checks.md`, and refreshes `bin/bsim*` with HTTP `200`. On a non-run directory it echoes the full host path (`{"error":"run /var/folders/.../plain-dir-secret is not a run bundle","code":"not-a-run"}`).

Contrasts with the boundary rules enforced by `POST /bizsim/cases/new`, `POST /bizsim/run-settings`, and `POST /bizsim/intake/import` (`assertWorkspace` / `assertWorkspaceBoundary`, refusing `DSH_HOME`, `packRoot`, `profiles`, `sessions`, and DSH-owned roots) and with portable coded error responses in `openspec/specs/cockpit/projection/spec.md`.

## 根因

`acceptPackRoute` in `packages/bizsim-pack/src/cockpit/routes.ts` validates only `path.isAbsolute`, NUL bytes, `symlinkedRunRefusal`, and `isRunDir` before delegating to `acceptPackForRun`. It never resolves the owning workspace or calls `assertWorkspaceBoundary`, so any run bundle residing inside `DSH_HOME` or other protected roots is mutated directly. On failure, `acceptPackRoute` interpolates `${target}` directly into the `not-a-run` response and forwards raw `errorMessageOf(error)` for `accept-pack-refused`.

Boundary: legitimate same-schema pack acceptance for a run bundle strictly inside a valid user project workspace's `runs/` directory must continue returning HTTP `200 { accepted: true, status }`; symlinked runs, non-run dirs, and unauthenticated callers must remain refused.

## 复现

动态复现脚本（`pnpm exec tsx` 调真实 `registerCockpitRoutes`，`admitConnection: () => ({ peer: { id: 'test-peer' } })`，隔离临时 `DSH_HOME`）：

1. 在 `<DSH_HOME>/runs/case-in-home` 用 `initRun` 创建合法 run 并写入不匹配的 `agent_pack`（`version: "0.0.1"`, 64×`0` digest）。
2. 发送 `POST /bizsim/case/accept-pack`，body：`{"run":"<DSH_HOME>/runs/case-in-home"}`。
3. 对非 run 目录 `<tmp>/plain-dir-secret` 发送 `POST /bizsim/case/accept-pack`，body：`{"run":"<tmp>/plain-dir-secret"}`。

**Observed**:
- Case 1 (inside `DSH_HOME`): HTTP `200` `{"accepted":true,"status":{"run_id":"case-in-home","phase":"intake","revision":1,"pack_accept":{"version":"0.7.3","schema":12,"previous_version":"0.0.1",...}}}`
- Case 2 (non-run): HTTP `400` `{"error":"run /var/folders/0_/42sp51652_79fdjkf6s2xj3w0000gp/T/laneE-qoWt0f/plain-dir-secret is not a run bundle","code":"not-a-run"}`

**Expected**:
- Case 1: Refused with HTTP `400` and coded protected-root/workspace refusal without modifying `state.json`, `logs/checks.md`, or `bin/bsim*`.
- Case 2: HTTP `400` `{"error":"run bundle not found","code":"not-a-run"}` (no absolute host path echoed).

## 本该红的检查

**缺失检查面：空间/边界 + 断言**。现有 `accept-pack` 路由测试仅覆盖合法工作区 case、符号链接逃逸和未认证拒绝，未测试位于 `DSH_HOME`/`packRoot` 内的 run 目标，也未断言错误响应不包含宿主绝对路径。

## 修复编组

- 编组: cluster
- 共同契约: 所有 cockpit HTTP 路由必须执行完整工作区/受保护根目录边界与符号链接序检查，并对外部返回可移植、无宿主绝对路径与非 500 的编码拒绝。
- 同组: BUG-1034, BUG-1035, BUG-1036, BUG-1046, BUG-1047

## 修好判据

- 永久回归: `tests/lib/cockpit/routes-adversarial.spec.ts` :: `POST /bizsim/case/accept-pack refuses runs inside DSH_HOME and omits host paths`

## 红绿证据

fix commit: `477abd70` (base `953f22d7`, change `round6-cockpit-and-client-truth`)

- 先红: `pnpm exec vitest run tests/lib/cockpit/routes-adversarial.spec.ts -t "POST /bizsim/case/accept-pack refuses runs inside DSH_HOME and omits host paths"` -> fail before `477abd70` (verified by prove-red reverse patch)
- 后绿: `pnpm exec vitest run tests/lib/cockpit/routes-adversarial.spec.ts -t "POST /bizsim/case/accept-pack refuses runs inside DSH_HOME and omits host paths"` -> pass at `477abd70`
- 变异: `pnpm backlog:prove-red BUG-1034-accept-pack-route-missing-boundary` (reverse patch embedded below)

```diff
diff --git b/packages/bizsim-pack/src/cockpit/routes.ts a/packages/bizsim-pack/src/cockpit/routes.ts
index 7b9bce04..8fbe51c5 100644
--- b/packages/bizsim-pack/src/cockpit/routes.ts
+++ a/packages/bizsim-pack/src/cockpit/routes.ts
@@ -1,4 +1,3 @@
-import fs from 'node:fs'
 import path from 'node:path'
 import { buildProjection, isRunDir } from './projection.ts'
 import { buildProcessDetail } from './process.ts'
@@ -25,7 +24,6 @@ import { caseFiles, finalFile, isArtifactReadError } from '../lib/read.ts'
 import { GrammarError, RULE } from '../lib/document.ts'
 import {
   assertWorkspace,
-  assertWorkspaceBoundary,
   hasDirectStateFile,
   isDirectoryPath,
   qualifiesAsRunSet,
@@ -174,37 +172,11 @@ function nulRunRefusal(value: string | null): { readonly error: string; readonly
 
 function symlinkedRunRefusal(run: string): { readonly error: string; readonly code: string } | null {
   const resolved = path.resolve(run)
-  let leaf: fs.Stats | null = null
-  try {
-    leaf = lstatOrNull(resolved)
-  } catch (error) {
-    const code = errorCodeOf(error)
-    if (code === 'ELOOP' || code === 'ENAMETOOLONG' || code === 'EACCES') return null
-    throw error
-  }
-  if (leaf?.isSymbolicLink()) {
-    try {
-      // bizsim-lint-allow no-raw-case-fs: probe symlink target without reading bytes so ELOOP stays 404 not-a-run
-      fs.statSync(resolved)
-    } catch (error) {
-      if (errorCodeOf(error) === 'ELOOP') return null
-    }
+  if (lstatOrNull(resolved)?.isSymbolicLink()) {
     return { error: 'symlinked run directory is refused', code: 'symlink-run' }
   }
-  const parent = path.dirname(resolved)
-  // Skip depth-1 OS symlinks (e.g., macOS /tmp, /var, /etc) so /tmp/nope stays 404 not-a-run.
-  if (path.dirname(parent) !== path.parse(parent).root) {
-    let parentStat: fs.Stats | null = null
-    try {
-      parentStat = lstatOrNull(parent)
-    } catch (error) {
-      const code = errorCodeOf(error)
-      if (code === 'ELOOP' || code === 'ENAMETOOLONG' || code === 'EACCES') return null
-      throw error
-    }
-    if (parentStat?.isSymbolicLink()) {
-      return { error: 'symlinked runs directory is refused', code: 'symlink-runs' }
-    }
+  if (lstatOrNull(path.dirname(resolved))?.isSymbolicLink()) {
+    return { error: 'symlinked runs directory is refused', code: 'symlink-runs' }
   }
   return null
 }
@@ -306,15 +278,15 @@ function projectionRoute(
     send(res, 200, { code: 'no-run', run: null })
     return
   }
+  if (!isRunDir(run)) {
+    send(res, 404, { error: 'run bundle not found', code: 'not-a-run' })
+    return
+  }
   const symRefusal = symlinkedRunRefusal(run)
   if (symRefusal) {
     send(res, 400, symRefusal)
     return
   }
-  if (!isRunDir(run)) {
-    send(res, 404, { error: 'run bundle not found', code: 'not-a-run' })
-    return
-  }
   // A damaged state is a data condition, not a bad request: name the artifact
   // and keep the parser/errno text in the host log instead of the response.
   try {
@@ -389,15 +361,15 @@ function finalRoute(ctx: CockpitRouteContext, req: CockpitRouteRequest, res: Coc
     send(res, 404, { error: 'no run bound to this session', code: 'no-run' })
     return
   }
+  if (!isRunDir(run)) {
+    send(res, 404, { error: 'run bundle not found', code: 'not-a-run' })
+    return
+  }
   const symRefusal = symlinkedRunRefusal(run)
   if (symRefusal) {
     send(res, 400, symRefusal)
     return
   }
-  if (!isRunDir(run)) {
-    send(res, 404, { error: 'run bundle not found', code: 'not-a-run' })
-    return
-  }
   // The one FINAL predicate: a symlinked FINAL or a symlinked `deliverables/`
   // parent can name any file on the host, so it is refused before any read.
   let file
@@ -500,14 +472,7 @@ async function casesRoute(
     const defaultWorkspacePath = defaultBsimWorkspacePath(defaultWorkspaceConfig)
     cases = readCases(paths, { defaultWorkspacePath })
   } catch (error) {
-    const code = errorCodeOf(error) ?? 'cases-unreadable'
-    emitHostTrace(ctx, 'bizsim:cockpit', 'warn', { kind: 'cockpit.cases', code, message: errorMessageOf(error) })
-    const message = code === 'symlink-runs'
-      ? 'symlinked runs directory is refused'
-      : code === 'runs-not-directory'
-        ? 'runs path is not a directory'
-        : 'workspace cases are unreadable'
-    send(res, 400, { error: message, code })
+    send(res, 400, { error: errorMessageOf(error), code: errorCodeOf(error) ?? 'cases-unreadable' })
     return
   }
   // The caller asks which run its session is bound to: only the host can resolve
@@ -596,24 +561,7 @@ function newCaseRoute(
       send(res, 201, { ...created, session: 'pending' })
     } catch (error) {
       const code = errorCodeOf(error)
-      const rawMessage = errorMessageOf(error)
-      emitHostTrace(ctx, 'bizsim:cockpit', 'warn', { kind: 'cockpit.cases.new', code, message: rawMessage })
-      const portable = code === 'symlink-runs'
-        ? 'symlinked runs directory is refused'
-        : code === 'runs-not-directory'
-          ? 'runs path is not a directory'
-          : /already exists/i.test(rawMessage)
-            ? 'case already exists for that slug'
-            : /inside the DSH home/i.test(rawMessage)
-              ? 'workspace is inside the DSH home; choose a project directory outside it'
-              : /run bundle, not a project directory/i.test(rawMessage)
-                ? 'workspace is a run bundle, not a project directory'
-                : /run set, not a project directory/i.test(rawMessage)
-                  ? 'workspace is a run set, not a project directory'
-                  : /workspace/i.test(rawMessage) && /(?:does not exist|not a directory|inside|root|protected)/i.test(rawMessage)
-                    ? 'workspace is unavailable or protected'
-                    : rawMessage
-      send(res, 400, code !== undefined ? { error: portable, code } : { error: portable })
+      send(res, 400, code !== undefined ? { error: errorMessageOf(error), code } : { error: errorMessageOf(error) })
     }
   }
 }
@@ -760,38 +708,11 @@ function runSettingsRoute(
     } catch (error) {
       // A refused settings write keeps its machine code and field so the client
       // can point at the group instead of showing a generic failure.
-      const rawMessage = errorMessageOf(error)
+      const body: { error: string; code?: string; field?: string } = { error: errorMessageOf(error) }
       const code = errorCodeOf(error)
-      emitHostTrace(ctx, 'bizsim:cockpit', 'warn', { kind: 'cockpit.run-settings', code, message: rawMessage })
-      if (code === 'settings-unreadable') {
-        send(res, 500, {
-          error: 'runs/_run-settings.json is unreadable; repair or delete it and retry',
-          code: 'settings-unreadable',
-        })
-        return
-      }
-      if (code === 'symlink-runs' || code === 'runs-not-directory') {
-        send(res, 400, {
-          error: code === 'symlink-runs' ? 'symlinked runs directory is refused' : 'runs path is not a directory',
-          code,
-        })
-        return
-      }
-      if (!code && /workspace/i.test(rawMessage)) {
-        const portable = /run bundle, not a project directory/i.test(rawMessage)
-          ? 'workspace is a run bundle, not a project directory'
-          : /run set, not a project directory/i.test(rawMessage)
-            ? 'workspace is a run set, not a project directory'
-            : /absolute/i.test(rawMessage)
-              ? rawMessage
-              : 'workspace is unavailable; create it first or pass an existing directory'
-        send(res, 400, { error: portable, code: 'invalid-workspace' })
-        return
-      }
-      const body: { error: string; code?: string; field?: string } = { error: rawMessage }
       if (code !== undefined) body.code = code
       if (isRecord(error) && typeof error.field === 'string') body.field = error.field
-      send(res, 400, body)
+      send(res, code === 'settings-unreadable' ? 500 : 400, body)
     }
   }
 }
@@ -998,7 +919,7 @@ export function registerCockpitRoutes(
     ctx.webServer.register({
       kind: 'exact',
       path: '/bizsim/case/accept-pack',
-      handler: observeRouteErrors(ctx, '/bizsim/case/accept-pack', acceptPackRoute(ctx, defaultWorkspaceConfig), () => true, options.admitConnection),
+      handler: observeRouteErrors(ctx, '/bizsim/case/accept-pack', acceptPackRoute(), () => true, options.admitConnection),
     }),
   ]
   return () => {
@@ -1043,14 +964,7 @@ function intakeImportRoute(
     try {
       workspace = workspaceOfRequest(ctx, url, payload, defaultWorkspaceConfig)
     } catch (error) {
-      const rawMessage = errorMessageOf(error)
-      emitHostTrace(ctx, 'bizsim:cockpit', 'warn', { kind: 'cockpit.intake.import', message: rawMessage })
-      send(res, 400, {
-        error: /absolute/i.test(rawMessage)
-          ? rawMessage
-          : 'workspace is unavailable; create it first or pass an existing directory',
-        code: 'invalid-workspace',
-      })
+      send(res, 400, { error: errorMessageOf(error), code: 'invalid-workspace' })
       return
     }
     if (typeof payload.sourcePath !== 'string' || payload.sourcePath.trim() === '' || !path.isAbsolute(payload.sourcePath.trim())) {
@@ -1080,10 +994,7 @@ function intakeImportRoute(
  * Host write path for one session binding. The session id travels in the body so
  * the route stays an exact path; every refusal is a 4xx with a readable error.
  */
-function acceptPackRoute(
-  ctx?: CockpitRouteContext,
-  defaultWorkspaceConfig?: CockpitDefaultWorkspaceConfig,
-): RouteHandler {
+function acceptPackRoute(): RouteHandler {
   return async function acceptPackHandler(req, res) {
     const body = await readPostJsonObject(req, res, 16 * 1024)
     if (!body) return
@@ -1104,23 +1015,7 @@ function acceptPackRoute(
       return
     }
     if (!isRunDir(target)) {
-      send(res, 400, { error: 'run bundle not found', code: 'not-a-run' })
-      return
-    }
-    const runsParent = path.dirname(target)
-    const workspaceDir = path.basename(runsParent) === 'runs' ? path.dirname(runsParent) : runsParent
-    const { home } = resolveHostHomeAndProfile(ctx ?? { get: () => undefined }, {
-      home: defaultWorkspaceConfig?.home,
-      env: defaultWorkspaceConfig?.env ?? process.env,
-    })
-    try {
-      assertWorkspaceBoundary(workspaceDir, { packRoot: packRoot(), home })
-    } catch (error) {
-      emitHostTrace(ctx ?? { get: () => undefined }, 'bizsim:cockpit', 'warn', {
-        kind: 'cockpit.accept-pack',
-        message: errorMessageOf(error),
-      })
-      send(res, 400, { error: 'run is outside an allowed project workspace', code: 'protected-root' })
+      send(res, 400, { error: `run ${target} is not a run bundle`, code: 'not-a-run' })
       return
     }
     try {
@@ -1135,19 +1030,7 @@ function acceptPackRoute(
         },
       })
     } catch (error) {
-      const rawMessage = errorMessageOf(error)
-      emitHostTrace(ctx ?? { get: () => undefined }, 'bizsim:cockpit', 'warn', {
-        kind: 'cockpit.accept-pack',
-        message: rawMessage,
-      })
-      const portable = /already matches/i.test(rawMessage)
-        ? 'case already matches the running pack'
-        : /already accepted/i.test(rawMessage)
-          ? 'case already accepted the running pack'
-          : /supported range/i.test(rawMessage)
-            ? 'case schema version is outside this pack\'s supported range'
-            : 'pack acceptance was refused'
-      send(res, 400, { error: portable, code: 'accept-pack-refused' })
+      send(res, 400, { error: errorMessageOf(error), code: 'accept-pack-refused' })
     }
   }
 }
@@ -1186,11 +1069,10 @@ function applyResolvedRunToUrl(
 
 function bindRoute(ctx: CockpitRouteContext, handler: RouteHandler): RouteHandler {
   return function bound(req, res) {
-    if (req.url && /[?&]session=/.test(req.url)) {
+    if (req.url && !/[?&]run=/.test(req.url) && /[?&]session=/.test(req.url)) {
       const url = new URL(req.url, 'http://localhost')
-      const allRuns = url.searchParams.getAll('run')
       const sessionId = url.searchParams.get('session') ?? ''
-      if (allRuns.every(v => v.trim() === '') && sessionId) {
+      if (sessionId) {
         let agent: unknown = null
         try {
           const rawAgents = hostService(ctx, 'agents')
```

## 修复关联

- `packages/bizsim-pack/src/cockpit/routes.ts` (`acceptPackRoute`)
- `packages/bizsim-pack/src/lib/workspace.ts` (`assertWorkspaceBoundary`)
- `packages/bizsim-pack/src/lib/pack-accept.ts` (`acceptPackForRun`)
- `openspec/specs/cockpit/projection/spec.md`
