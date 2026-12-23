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
review_note: pnpm backlog:prove-red BUG-1106-viewer-lock-trailing-slash-picks-wrong-workspace -> RED (reverse patch) -> GREEN (clean HEAD at 6df9fa3c)
---

# BUG-1106: viewer-lock workspace prefix matching fails on trailing slash and picks wrong workspace

## 症状

When a workspace entry path ends with `/` (e.g. `"/my/ws/"`), `resolveTargetWorkspace` and `resumePendingCaseInChat` fail to match `"/my/ws/runs/case-1"` and fall back to `items[0]`, binding the resumed session inside the wrong workspace.

## 根因

`packages/bizsim-pack/src/client/contract/viewer-lock.ts` (`resolveTargetWorkspace`, `resumePendingCaseInChat`) checks `startsWith(`${item.path}/`)` without normalizing trailing slashes (creating `"/my/ws//"`). Boundary: unrelated sibling workspace prefixes (`/my/ws2`) still must not match.

## 复现

`items = [{ id: "ws-wrong", path: "/other" }, { id: "ws-right", path: "/my/ws/" }]`, `cwd/runPath = "/my/ws/runs/case-1"`:
- `resolveTargetWorkspace` → `ws-wrong`
- `resumePendingCaseInChat` → `pickedWsId: "ws-wrong"`

## 本该红的检查

客户端路径前缀匹配测试未覆盖尾斜杠 `workspace.path`（同类 Round 6 `BUG-1047` review 修复仅覆盖服务端）。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/lib/cockpit/round7-cockpit-and-client.spec.ts` :: `normalizes trailing slashes before prefix matching in viewer-lock`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "normalizes trailing slashes before prefix matching in viewer-lock" tests/lib/cockpit/round7-cockpit-and-client.spec.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1106-viewer-lock-trailing-slash-picks-wrong-workspace` -> RED (reverse patch) -> GREEN (clean HEAD at 6df9fa3c)

```diff
diff --git b/packages/bizsim-pack/src/client/contract/viewer-lock.ts a/packages/bizsim-pack/src/client/contract/viewer-lock.ts
index 88457e73..9f3ff9a6 100644
--- b/packages/bizsim-pack/src/client/contract/viewer-lock.ts
+++ a/packages/bizsim-pack/src/client/contract/viewer-lock.ts
@@ -80,13 +80,6 @@ export function syncRetiredSessions(
   })).then(() => undefined)
 }
 
-function matchesWorkspacePath(target: string | null | undefined, workspacePath: string | null | undefined): boolean {
-  if (!target || !workspacePath) return false
-  const norm = workspacePath.length > 1 ? workspacePath.replace(/\/+$/, '') : workspacePath
-  if (norm === '/') return target.startsWith('/')
-  return target === norm || target.startsWith(`${norm}/`)
-}
-
 export function resolveTargetWorkspace(
   ctx: ClientPluginContext | null | undefined,
   workspaceId?: string | null,
@@ -116,7 +109,7 @@ export function resolveTargetWorkspace(
   }
   if (activeSession?.cwd) {
     const cwd = activeSession.cwd
-    const byCwd = items.find(item => matchesWorkspacePath(cwd, item.path))
+    const byCwd = items.find(item => item.path && (cwd === item.path || cwd.startsWith(`${item.path}/`)))
     if (byCwd) return { listed, workspace: byCwd }
   }
   return { listed, workspace: items[0] ?? null }
@@ -353,7 +346,7 @@ export function resumePendingCaseInChat(
     ? workspaces.list.getSnapshot()
     : null
   const items = asList(listed?.items)
-  const wsMatch = items.find(item => typeof runPath === 'string' && matchesWorkspacePath(runPath, item.path))
+  const wsMatch = items.find(item => item.path && typeof runPath === 'string' && runPath.startsWith(`${item.path}/`))
     ?? resolveTargetWorkspace(ctx).workspace
   const wsId = wsMatch?.workspaceId ?? wsMatch?.id
   if (!wsId) return Promise.reject(new Error(tr(translate, 'cases.noService')))
```

## 修复关联

- `packages/bizsim-pack/src/client/contract/viewer-lock.ts` (`resolveTargetWorkspace`, `resumePendingCaseInChat`)
- 来源：Round 7 Hunter #4。
