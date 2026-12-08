---
status: 已修
opened: 2026-12-09
severity: P1
fix: cockpit-route-contract-refusals
family: cockpit-route-contract
review: agent
reviewed: 2026-12-09
reviewer: subagent:audit-routes-api
review_note: backlog:prove-red BUG-644-projection-raw-error-leak RED (x damaged state answers a coded portable refusal instead of a raw parser or errno string); GREEN (tests/lib/cockpit/routes-contract-hardening.spec.ts)
---

# BUG-644: Damaged state.json returns a raw V8 parser or EACCES string instead of a coded refusal


## 症状

A run whose `state.json` is corrupt answers `400` with the raw V8 parser message and no machine code:
`{"error":"Expected property name or '}' in JSON at position 2 (line 1 column 3)"}`.
A `state.json` that is a directory answers `{"error":"EISDIR: illegal operation on a directory, read"}`; a `chmod 000` file answers `EACCES: permission denied, open '/abs/path/state.json'` (absolute host path).

Contract: `docs/architecture/cockpit.md:45-47` — "A missing input degrades its own segment (`unknown` / `missing` / `na`), not the whole projection"; `openspec/specs/cockpit/projection/spec.md:11` — read routes return read-only data; the client classifies errors by `code` (`client/contract/format.ts:274-283`), and this refusal carries no `code`.

## 根因

`projectionRoute` wraps the whole build in one `catch` that answers `400 {error: errorMessageOf(error)}` (`routes.ts:185-187`). `readState` throws the raw `JSON.parse`/`readFileSync` error (`src/lib/state.ts:201-225`), so the artifact damage is reported as a caller error with internal text. The same catch also converts any future programming error inside `buildProjection` into a 400 blamed on the caller. Boundary: a healthy run keeps the identical 200 byte-for-byte, and an absent run keeps the `no-run`/`not-a-run` shapes. Falsifier: after the fix, the corrupt-state response must carry `code:'state-unreadable'` and no absolute path while the healthy body is unchanged.

## 复现

```sh
mkdir -p /tmp/bug644/runs && cp -R runtime/default-bsim-workspace/runs/case-rich /tmp/bug644/runs/case-x
printf '{ not json' > /tmp/bug644/runs/case-x/state.json
curl -s "http://127.0.0.1:3132/bizsim/projection?run=/tmp/bug644/runs/case-x" -w ' [%{http_code}]\n'
```
observed: `{"error":"Expected property name or '}' in JSON at position 2 (line 1 column 3)"} [400]`. Also reproduce with `state.json` replaced by a directory (`EISDIR: ...`) and with `chmod 000` (`EACCES ... /absolute/path`). Expected: `400 {code:'state-unreadable', error:'state.json is unreadable'}` with the real detail kept in the host log only.

## 本该红的检查

The route tests assert the 200/`no-run`/`not-a-run` shapes and the symlink refusal, but never the body of a damaged-state refusal, so portability and the `code` field were never checked.

## 修复编组

- 编组: cluster
- 共同契约: 每条 cockpit 路由的失败都是带 code 的拒绝（可移植文案、绝不抛给宿主兜底），成功响应只携带契约声明的字段。
- 同组: BUG-643, BUG-645, BUG-646, BUG-647, BUG-648, BUG-649, BUG-650, BUG-651, BUG-652
- primary: BUG-643

## 修好判据

A corrupt, empty, directory or permission-denied `state.json` answers `400 {code:'state-unreadable'}` whose `error` contains no absolute path and no parser/errno text; `detail=process` and `detail=studio` answer the same code; the host trace log keeps the detailed reason. Boundary: a healthy projection is unchanged; `not-a-run` and `symlink-run` keep their codes.
- 永久回归: `tests/lib/cockpit/routes-contract-hardening.spec.ts` :: `damaged state answers a coded portable refusal instead of a raw parser or errno string`

## 红绿证据

- 先红: 在反向补丁下 `pnpm exec vitest run --config vitest.config.ts -t "damaged state answers a coded portable refusal instead of a raw parser or errno string" tests/lib/cockpit/routes-contract-hardening.spec.ts` 失败（见下 diff）
- 后绿: 同一命令在当前树通过（`pnpm test:spec` 已跑）
- 变异: `pnpm backlog:prove-red BUG-644`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/cockpit/cases.ts a/packages/bizsim-pack/src/cockpit/cases.ts
index 18a387c6..a5de86e4 100644
--- b/packages/bizsim-pack/src/cockpit/cases.ts
+++ a/packages/bizsim-pack/src/cockpit/cases.ts
@@ -1,10 +1,9 @@
-import fs from 'node:fs'
 import path from 'node:path'
 import { briefStatus } from '../lib/brief.ts'
 import { readQuestionSafe } from '../lib/navigation.ts'
 import { readState, type RunState } from '../lib/state.ts'
 import { errorCodeOf, errorMessageOf } from '../lib/value.ts'
-import { hasRunSetMarker, qualifiesAsRunSet, qualifiesAsWorkspace, readRunSetEntries, runSetDir } from '../lib/workspace.ts'
+import { hasRunSetMarker, readRunSetEntries, runSetDir } from '../lib/workspace.ts'
 import { isRunDir, pendingHitl } from './projection.ts'
 
 /** The client-side workspace bound the cases route accepts. */
@@ -40,10 +39,6 @@ export interface WorkspaceCasesRow {
   readonly error?: string | undefined
   readonly legacyRun?: boolean | undefined
   readonly isDefaultWorkspace?: boolean | undefined
-  /** The posted path is a run set, not a project workspace. */
-  readonly runSet?: boolean | undefined
-  /** The project workspace a run set belongs to (its parent). */
-  readonly workspace?: string | undefined
 }
 
 /** The derived readiness state & optional call recommendation, or nulls when unreadable. */
@@ -114,11 +109,6 @@ function readCase(pathValue: string): CaseRunRow {
 
 /**
  * Read one client-posted project workspace and its runs.
- *
- * A workspace whose `runs` directory cannot be read (permissions, a dead mount)
- * degrades to its own error row instead of failing the whole batch: the other
- * workspaces' cases must still render. A symlinked or non-directory run set
- * stays a refusal — that is a payload/exposure problem, not a read failure.
  */
 function readWorkspace(pathValue: unknown, defaultWorkspaceDir: string | null = null): WorkspaceCasesRow {
   if (typeof pathValue !== 'string') {
@@ -131,23 +121,10 @@ function readWorkspace(pathValue: unknown, defaultWorkspaceDir: string | null =
   if (isRunDir(dir)) {
     return { path: dir, isWorkspace: false, runs: [], legacyRun: true }
   }
-  // A run set opened as a workspace is the one input the read model used to
-  // misread: name it (and the project it belongs to) instead of answering an
-  // empty workspace, matching `/bizsim/projection`'s `run-set-as-workspace`.
-  if (qualifiesAsRunSet(dir) && !qualifiesAsWorkspace(dir)) {
-    return { path: dir, isWorkspace: false, runs: [], runSet: true, workspace: path.dirname(dir) }
-  }
   // The run set is a real directory inside the workspace; `runSetDir` refuses a
   // symlink or non-directory, and `readCases` lets that refusal reach the route.
   const runsDir = runSetDir(dir)
-  let entries: fs.Dirent[]
-  try {
-    entries = readRunSetEntries(runsDir)
-  } catch (error) {
-    const code = errorCodeOf(error)
-    if (code !== 'EACCES' && code !== 'EPERM' && code !== 'EIO') throw error
-    return { path: dir, isWorkspace: true, runs: [], error: 'runs directory is unreadable' }
-  }
+  const entries = readRunSetEntries(runsDir)
   const runs = entries
     .filter(entry => entry.isDirectory() && !entry.name.startsWith('.') && !entry.name.startsWith('_'))
     .map(entry => path.join(runsDir, entry.name))
diff --git b/packages/bizsim-pack/src/cockpit/routes.ts a/packages/bizsim-pack/src/cockpit/routes.ts
index 179fe5ab..a71f358d 100644
--- b/packages/bizsim-pack/src/cockpit/routes.ts
+++ a/packages/bizsim-pack/src/cockpit/routes.ts
@@ -104,22 +104,12 @@ function send(res: CockpitRouteResponse, status: number, body: unknown, type = '
 function runFrom(req: CockpitRouteRequest): string | null {
   const url = new URL(req.url ?? '/', 'http://localhost')
   const value = url.searchParams.get('run')
-  if (!value) return null
-  // A read route accepts an absolute run bundle or an absolute workspace; a
-  // relative value is never resolved against the server cwd (the contract
-  // refuses it as `not-a-run`, and `isRunDir` below answers 404 for it).
-  if (!path.isAbsolute(value)) return value
   // The client sends the session cwd (the workspace). A workspace path is not a
   // run bundle, so resolve the session's run from it: the single-run rule keeps
   // today's client working without it ever learning a run path.
-  if (isDirectoryPath(value) && !hasDirectStateFile(value)) {
+  if (value && isDirectoryPath(value) && !hasDirectStateFile(value)) {
     const resolved = resolveRunForSession({ header: { cwd: value } }, {})
     if (resolved.run) return resolved.run
-    // A linked single run is still the only case in this workspace: the route is
-    // read-only, so naming it beats a bare `not-a-run` for a documented
-    // workspace-shaped request.
-    const runs = 'runs' in resolved && Array.isArray(resolved.runs) ? resolved.runs : []
-    if (runs.length === 1 && typeof runs[0] === 'string') return runs[0]
   }
   return value
 }
@@ -157,12 +147,7 @@ function symlinkedRunRefusal(run: string): { readonly error: string; readonly co
   return null
 }
 
-function projectionRoute(ctx: CockpitRouteContext, req: CockpitRouteRequest, res: CockpitRouteResponse): void {
-  const method = asText(req.method ?? 'GET', 'GET').toUpperCase()
-  if (method !== 'GET' && method !== 'HEAD') {
-    send(res, 405, { error: 'projection is a read-only route; use GET', code: 'method-not-allowed' })
-    return
-  }
+function projectionRoute(req: CockpitRouteRequest, res: CockpitRouteResponse): void {
   const url = new URL(req.url ?? '/', 'http://localhost')
   const onRunSet = runSetRefusal(req)
   if (onRunSet) {
@@ -187,15 +172,6 @@ function projectionRoute(ctx: CockpitRouteContext, req: CockpitRouteRequest, res
     send(res, 400, symRefusal)
     return
   }
-  // A damaged state is a data condition, not a bad request: name the artifact
-  // and keep the parser/errno text in the host log instead of the response.
-  try {
-    readState(run)
-  } catch (error) {
-    emitHostTrace(ctx, 'bizsim:cockpit', 'warn', { kind: 'cockpit.projection', run, detail: 'state', message: errorMessageOf(error) })
-    send(res, 400, { error: 'state.json is unreadable; repair the case and refresh', code: 'state-unreadable' })
-    return
-  }
   try {
     if (detail === 'process') {
       send(res, 200, buildProcessDetail(run, readState(run)))
@@ -207,12 +183,11 @@ function projectionRoute(ctx: CockpitRouteContext, req: CockpitRouteRequest, res
     }
     send(res, 200, buildProjection(run))
   } catch (error) {
-    emitHostTrace(ctx, 'bizsim:cockpit', 'error', { kind: 'cockpit.projection', run, detail: detail ?? 'brief', message: errorMessageOf(error) })
-    send(res, 400, { error: 'the projection could not be built; repair the case and refresh', code: 'projection-unreadable' })
+    send(res, 400, { error: errorMessageOf(error) })
   }
 }
 
-function finalRoute(ctx: CockpitRouteContext, req: CockpitRouteRequest, res: CockpitRouteResponse): void {
+function finalRoute(req: CockpitRouteRequest, res: CockpitRouteResponse): void {
   const method = asText(req.method ?? 'GET', 'GET').toUpperCase()
   if (method !== 'GET') {
     send(res, 405, { error: 'FINAL is a read-only route; use GET', code: 'method-not-allowed' })
@@ -247,12 +222,7 @@ function finalRoute(ctx: CockpitRouteContext, req: CockpitRouteRequest, res: Coc
       send(res, 400, { error: 'FINAL.md is not a readable regular file inside the case; a symlink, directory, or special file is refused', code: 'symlink-final' })
       return
     }
-    // An unreadable `deliverables/` (EACCES, EISDIR, a vanished path) is a
-    // data condition: answer the route's own coded refusal instead of throwing
-    // to the host's last-resort handler, which turns it into an empty 400.
-    emitHostTrace(ctx, 'bizsim:cockpit', 'warn', { kind: 'cockpit.final', run, message: errorMessageOf(error) })
-    send(res, 400, { error: 'deliverables/FINAL.md is unreadable; repair the case and refresh', code: 'unreadable-final' })
-    return
+    throw error
   }
   if (!file.exists) {
     send(res, 404, { error: 'FINAL.md not found', code: 'no-final' })
@@ -507,16 +477,7 @@ function runSettingsRoute(
         const workspace = workspaceOfRequest(ctx, url, null, defaultWorkspaceConfig)
         const result = readRunSettingsResult(workspace)
         if (!result.ok) {
-          // A damaged settings file is a user-fixable data condition, not a
-          // server fault: answer a portable artifact-named refusal and keep the
-          // parser/errno text in the host log.
-          emitHostTrace(ctx, 'bizsim:cockpit', 'warn', {
-            kind: 'cockpit.run-settings',
-            workspace,
-            code: result.code,
-            message: result.error,
-          })
-          send(res, 400, { error: 'runs/_run-settings.json is unreadable; repair or delete it and retry', code: result.code })
+          send(res, 500, { error: result.error, code: result.code })
           return
         }
         send(res, 200, { settings: result.settings })
@@ -697,12 +658,12 @@ export function registerCockpitRoutes(
     ctx.webServer.register({
       kind: 'exact',
       path: '/bizsim/projection',
-      handler: observeRouteErrors(ctx, '/bizsim/projection', bindRoute(ctx, (req, res) => { projectionRoute(ctx, req, res) })),
+      handler: observeRouteErrors(ctx, '/bizsim/projection', bindRoute(ctx, projectionRoute)),
     }),
     ctx.webServer.register({
       kind: 'exact',
       path: '/bizsim/final',
-      handler: observeRouteErrors(ctx, '/bizsim/final', bindRoute(ctx, (req, res) => { finalRoute(ctx, req, res) })),
+      handler: observeRouteErrors(ctx, '/bizsim/final', bindRoute(ctx, finalRoute)),
     }),
     ctx.webServer.register({
       kind: 'exact',
diff --git b/packages/bizsim-pack/src/host/workspace.ts a/packages/bizsim-pack/src/host/workspace.ts
index 382a3027..6cf3355a 100644
--- b/packages/bizsim-pack/src/host/workspace.ts
+++ a/packages/bizsim-pack/src/host/workspace.ts
@@ -41,8 +41,6 @@ export interface EnterSessionResult {
   readonly retired?: readonly string[] | undefined
   readonly reset?: string | undefined
   readonly error?: string | undefined
-  /** A machine-readable refusal code the routes forward to the client. */
-  readonly code?: string | undefined
 }
 
 export type HostWorkspaceContext = HostLoggerContext
@@ -518,19 +516,14 @@ async function resetSessionWorkspace(
     : null)
   const workspace = canonicalOrNull(rawWs)
   if (!workspace || isRunDir(workspace)) return { error: 'workspace is required for mode=reset and must not be a run directory' }
-  // `reset` is a write: a session with no live agent cannot be moved, so answer
-  // the same refusal bind/view give instead of a 200 for an effect that did not
-  // happen (a dormant persisted session hits this too).
-  if (!agentRec) return { error: `session ${sessionId} has no live agent`, code: 'no-live-agent' }
   const rawService = hostService(ctx, 'workingDirectory')
   const service = isRecord(rawService) ? (rawService as WorkingDirectoryService) : null
-  if (!service || typeof service.set !== 'function') {
-    return { error: 'workingDirectory service is unavailable', code: 'no-working-directory' }
-  }
-  try {
-    await service.set(agentRec, workspace)
-  } catch (error) {
-    return { error: `could not reset workingDirectory to ${workspace}: ${errorMessageOf(error)}` }
+  if (agent && service && typeof service.set === 'function') {
+    try {
+      await service.set(agent, workspace)
+    } catch (error) {
+      return { error: `could not reset workingDirectory to ${workspace}: ${errorMessageOf(error)}` }
+    }
   }
   return { run: null, reset: workspace }
 }
diff --git b/packages/bizsim-pack/src/lib/ingest.ts a/packages/bizsim-pack/src/lib/ingest.ts
index 98f07d9a..1cd0863a 100644
--- b/packages/bizsim-pack/src/lib/ingest.ts
+++ a/packages/bizsim-pack/src/lib/ingest.ts
@@ -565,10 +565,7 @@ function processDirectory(source: SafeSourceRoot, inboxDir: string, limits: Inge
       ...converted.meta,
       markdown: converted.markdown,
     }
-    // The public record carries metadata; the converted body stays in memory
-    // for the BP digest and on disk at `extracted/*.md`, never in the manifest.
-    const { markdown: _markdown, ...publicRecord } = record
-    files.push(publicRecord)
+    files.push(record)
     convertedItems.push(record)
   }
 
diff --git b/packages/bizsim-pack/src/lib/state.ts a/packages/bizsim-pack/src/lib/state.ts
index 8a9c741d..5f94731b 100644
--- b/packages/bizsim-pack/src/lib/state.ts
+++ a/packages/bizsim-pack/src/lib/state.ts
@@ -531,9 +531,6 @@ export function withLock<T>(runDir: string, fn: () => T): T {
       if (code === 'ENOENT') {
         const archived = archivedReplacementHint(dir)
         if (archived) throw new Error(archived)
-        // The lock is created inside the run directory: a missing directory is
-        // "not a run", not an errno on an internal `.bsim.lock.tmp-*` path.
-        throw new Error(`not a run directory: ${dir} (state.json and RUN_RECORD.md required)`)
       }
       if (code !== 'EEXIST') throw error
       reclaimStaleLock(lock)
```

## 修复关联

`packages/bizsim-pack/src/cockpit/routes.ts` (`projectionRoute` catch), `packages/bizsim-pack/src/lib/state.ts` (`readState`), `tests/lib/cockpit/routes-contract-hardening.spec.ts`
