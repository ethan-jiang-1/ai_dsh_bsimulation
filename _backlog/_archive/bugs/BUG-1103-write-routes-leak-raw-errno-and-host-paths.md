---
status: 已修
opened: 2026-12-23
severity: P1
source: contract
fix: round7-cockpit-and-client-truth
family: none
review: agent
reviewed: 2026-12-23
reviewer: subagent:437a3ca9-025b-4f4e-9e04-47a522547a94
review_note: backlog:prove-red BUG-1103-write-routes-leak-raw-errno-and-host-paths RED -> GREEN (11/11 batch verified at 6df9fa3c); independent review APPROVED by 62745d89 + delta 437a3ca9
---

# BUG-1103: Cockpit write routes leak raw EACCES errno and host absolute paths on unhandled fs errors

## 症状

Residual after Round 6 `BUG-1036` (which fixed symlink settings / missing workspace / dup slug): under `EACCES`/`EPERM`/`ENOSPC`, `POST /bizsim/cases/new`, `POST /bizsim/run-settings`, and `POST /bizsim/intake/import` still return raw kernel errno and full host absolute paths in HTTP 400 JSON bodies.

## 根因

`packages/bizsim-pack/src/cockpit/routes.ts` (`newCaseRoute`, `runSettingsRoute` POST, `intakeImportRoute`) falls through to raw `rawMessage`/`msg` for fs errors outside narrow allowlists. Boundary: legitimate validation errors keep their `code` and `field`.

## 复现

- `chmod 0o500 ws` + `POST /bizsim/cases/new` → `400 {"error":"EACCES: permission denied, mkdir '/private/var/.../ws/runs'","code":"EACCES"}`
- `chmod 0o500 ws` + `POST /bizsim/run-settings` → `400 {"error":"EACCES: permission denied, mkdir '/private/var/.../ws/runs'","code":"EACCES"}`
- `chmod 0o000 src-dir/secret.md` + `POST /bizsim/intake/import` → `400 {"error":"EACCES: permission denied, open '/private/var/.../src-dir/secret.md'","code":"EACCES"}`

## 本该红的检查

写路由故障注入测试未覆盖 `chmod 0o500`/`0o000` 下的 `EACCES` 路径脱敏。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/lib/cockpit/round7-cockpit-and-client.spec.ts` :: `redacts raw EACCES errno and host paths on cockpit write routes`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "redacts raw EACCES errno and host paths on cockpit write routes" tests/lib/cockpit/round7-cockpit-and-client.spec.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1103-write-routes-leak-raw-errno-and-host-paths`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/cockpit/routes.ts a/packages/bizsim-pack/src/cockpit/routes.ts
index 1473bc9e..fe99a7f9 100644
--- b/packages/bizsim-pack/src/cockpit/routes.ts
+++ a/packages/bizsim-pack/src/cockpit/routes.ts
@@ -565,17 +565,6 @@ async function readPostJsonObject(
  * Host write path for one new simulation. The project folder, slug, BP size, and
  * init are validated in `createCase`; the client never writes the case.
  */
-function redactCockpitFsError(code: string | undefined, rawMessage: string): string | null {
-  if (code === 'EACCES' || code === 'EPERM') return 'permission denied while accessing workspace files'
-  if (code === 'ENOSPC') return 'insufficient disk space while writing workspace files'
-  if (code === 'EROFS') return 'workspace filesystem is read-only'
-  if (code === 'EIO') return 'I/O error while accessing workspace files'
-  if (/permission denied|no space left|read-only file system|input\/output error/i.test(rawMessage)) {
-    return 'unable to access workspace files due to a filesystem error'
-  }
-  return null
-}
-
 function newCaseRoute(
   ctx: CockpitRouteContext,
   defaultWorkspaceConfig?: CockpitDefaultWorkspaceConfig,
@@ -604,8 +593,7 @@ function newCaseRoute(
       const code = errorCodeOf(error)
       const rawMessage = errorMessageOf(error)
       emitHostTrace(ctx, 'bizsim:cockpit', 'warn', { kind: 'cockpit.cases.new', code, message: rawMessage })
-      const fsError = redactCockpitFsError(code, rawMessage)
-      const portable = fsError ?? (code === 'symlink-runs'
+      const portable = code === 'symlink-runs'
         ? 'symlinked runs directory is refused'
         : code === 'runs-not-directory'
           ? 'runs path is not a directory'
@@ -619,7 +607,7 @@ function newCaseRoute(
                   ? 'workspace is a run set, not a project directory'
                   : /workspace/i.test(rawMessage) && /(?:does not exist|not a directory|inside|root|protected)/i.test(rawMessage)
                     ? 'workspace is unavailable or protected'
-                    : rawMessage)
+                    : rawMessage
       send(res, 400, code !== undefined ? { error: portable, code } : { error: portable })
     }
   }
@@ -795,11 +783,6 @@ function runSettingsRoute(
         send(res, 400, { error: portable, code: 'invalid-workspace' })
         return
       }
-      const fsError = redactCockpitFsError(code, rawMessage)
-      if (fsError) {
-        send(res, code === 'ENOSPC' ? 507 : 400, code !== undefined ? { error: fsError, code } : { error: fsError })
-        return
-      }
       const body: { error: string; code?: string; field?: string } = { error: rawMessage }
       if (code !== undefined) body.code = code
       if (isRecord(error) && typeof error.field === 'string') body.field = error.field
@@ -1078,13 +1061,11 @@ function intakeImportRoute(
       send(res, 201, result)
     } catch (error) {
       const msg = isRecord(error) && typeof error.message === 'string' ? error.message : errorMessageOf(error)
-      const errCode = errorCodeOf(error)
-      const fsError = redactCockpitFsError(errCode, msg)
       const body: { error: string; code: string; details?: unknown } = {
-        error: fsError ?? msg,
-        code: errCode ?? 'ingest-failed',
+        error: msg,
+        code: errorCodeOf(error) ?? 'ingest-failed',
       }
-      if (!fsError && isRecord(error) && error.details !== undefined) body.details = error.details
+      if (isRecord(error) && error.details !== undefined) body.details = error.details
       send(res, 400, body)
     }
   }
```

## 修复关联

- `packages/bizsim-pack/src/cockpit/routes.ts` (`newCaseRoute`, `runSettingsRoute`, `intakeImportRoute`)
- 关联：Round 6 `BUG-1036` 未收口残留。
- 来源：Round 7 Hunter #4。
