---
status: 已修
opened: 2026-12-23
severity: P1
source: contract
fix: round6-cockpit-and-client-truth
family: round6-cockpit-route-boundary
review: agent
reviewed: 2026-12-22
reviewer: subagent:2b9608b4-751b-49b3-91cb-8636fc29aac1
review_note: pnpm backlog:prove-red BUG-1047-symlink-oracle-and-same-ws-enter-symlink: RED->GREEN; approved by subagent:2b9608b4-751b-49b3-91cb-8636fc29aac1
---

# BUG-1047: `projection`/`final` check `isRunDir` before `symlinkedRunRefusal` (symlink-target oracle) and `validateEnterTarget` allows same-`runs/` symlinks

## 症状

1. 在 `GET /bizsim/projection` 和 `GET /bizsim/final` 上，若传入的 `run` 是一个符号链接：当它指向合法 run 目录时返回 `400 { code: 'symlink-run' }`，当它指向普通非 run 目录时返回 `404 { code: 'not-a-run' }`——构成可探测宿主符号链接目标是否为 run bundle 的 oracle（而 `acceptPackRoute` 已正确先查 `symlinkedRunRefusal`）。
2. 在 `POST /bizsim/session/enter`（`mode: 'bind'`）上，若 `run` 是 `<ws>/runs/` 内指向**同一工作区**另一合法 case 的符号链接（`<ws>/runs/case-symlink -> <ws>/runs/case-enter-real`），路由返回 HTTP `200` 并直接把会话工作目录绑定到该符号链接路径。

违反 `openspec/specs/cockpit/projection/spec.md` 中符号链接拒绝一致性要求。

## 根因

1. `projectionRoute` 与 `finalRoute`（`packages/bizsim-pack/src/cockpit/routes.ts`）先调用会跟随符号链接的 `isRunDir(run)`，再调用 `symlinkedRunRefusal(run)`。
2. `validateEnterTarget`（`packages/bizsim-pack/src/host/workspace.ts`）只校验 `runInsideWorkspace(run, workspace)`（比较 `canonicalPath`），未检查 `lstatOrNull(run)?.isSymbolicLink()`（而同文件的 `rehydrateLegacySessionDirectory` 和 `resolveCaseEntryRun` 均有此检查）。

Boundary: 正常非符号链接 run 目录及合法 macOS `/var -> /private/var` 父路径解析不受影响；符号链接本身及其指向目标的探测必须统一拒绝。

## 复现

动态复现脚本（`pnpm exec tsx` 调真实 `registerCockpitRoutes`）：

1. 创建 `symToRun -> <validRun>` 与 `symToNonRun -> <plainDir>`，分别请求 `GET /bizsim/projection?run=<sym>` 与 `GET /bizsim/final?run=<sym>`。
2. 在 `<ws>/runs/` 下创建 `case-symlink -> <ws>/runs/case-enter-real`，发送 `POST /bizsim/session/enter`，body：`{"sessionId":"session-enter-1","run":"<ws>/runs/case-symlink","mode":"bind"}`。

**Observed**:
- (1) `projection` 与 `final` 均为：`symToRun` → `400 {"error":"symlinked run directory is refused","code":"symlink-run"}`；`symToNonRun` → `404 {"error":"run bundle not found","code":"not-a-run"}`
- (2) `POST /bizsim/session/enter` → HTTP `200` `{"run":".../ws-enter-real/runs/case-symlink","retired":[]}`

**Expected**:
- (1) 无论目标是否为 run 目录，符号链接均先返回 `400 { code: 'symlink-run' }`（与 `acceptPackRoute` 一致）。
- (2) `validateEnterTarget` 拒绝符号链接 `run` 目录。

## 本该红的检查

**缺失检查面：负控变体**。读路由符号链接测试仅用指向合法 run 的链接；`session/enter` 符号链接测试仅用逃逸到工作区外的链接，未覆盖同工作区内的符号链接别名。

## 修复编组

- 编组: cluster
- 同组: BUG-1034

## 修好判据

- 永久回归: `tests/lib/cockpit/routes-adversarial.spec.ts` :: `read routes reject symlink runs before isRunDir and session enter rejects same-workspace symlink runs`

## 红绿证据

fix commit: `477abd70` (base `953f22d7`, change `round6-cockpit-and-client-truth`)

- 先红: `pnpm exec vitest run tests/lib/cockpit/routes-adversarial.spec.ts -t "read routes reject symlink runs before isRunDir and session enter rejects same-workspace symlink runs"` -> fail before `477abd70` (verified by prove-red reverse patch)
- 后绿: `pnpm exec vitest run tests/lib/cockpit/routes-adversarial.spec.ts -t "read routes reject symlink runs before isRunDir and session enter rejects same-workspace symlink runs"` -> pass at `477abd70`
- 变异: `pnpm backlog:prove-red BUG-1047-symlink-oracle-and-same-ws-enter-symlink` (reverse patch embedded below)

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
diff --git b/packages/bizsim-pack/src/host/workspace.ts a/packages/bizsim-pack/src/host/workspace.ts
index fde76f6f..34a068e4 100644
--- b/packages/bizsim-pack/src/host/workspace.ts
+++ a/packages/bizsim-pack/src/host/workspace.ts
@@ -665,13 +665,8 @@ function validateEnterTarget(
       error: `legacy-cwd-is-run: session was created on ${workspace}; open a new session on the project workspace`,
     }
   }
-  // Resolve trailing slashes before lstat so `<symlink>/` cannot bypass symlink detection (BUG-1047).
-  const normalizedRun = path.resolve(run)
-  if (lstatOrNull(normalizedRun)?.isSymbolicLink()) {
-    return { error: 'symlinked run directory outside workspace is refused' }
-  }
-  if (!isRunDir(normalizedRun)) return { error: `run ${normalizedRun} is not a run bundle` }
-  if (!runInsideWorkspace(normalizedRun, workspace)) return { error: `run ${normalizedRun} is outside ${workspace}/runs` }
+  if (!isRunDir(run)) return { error: `run ${run} is not a run bundle` }
+  if (!runInsideWorkspace(run, workspace)) return { error: `run ${run} is outside ${workspace}/runs` }
   let owner: string | null
   try {
     owner = sessionOwnerOf(run)
```

## 修复关联

- `packages/bizsim-pack/src/cockpit/routes.ts` (`projectionRoute`, `finalRoute`, `symlinkedRunRefusal`)
- `packages/bizsim-pack/src/host/workspace.ts` (`validateEnterTarget`)
- `openspec/specs/cockpit/projection/spec.md`
