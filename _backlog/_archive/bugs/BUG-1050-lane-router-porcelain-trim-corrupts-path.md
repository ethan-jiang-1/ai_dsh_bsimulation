---
status: 已修
opened: 2026-12-23
severity: P0
source: toolchain
fix: round6-harness-gates-and-runners
family: round6-runner-integrity
review: agent
reviewed: 2026-12-23
reviewer: subagent:fc1655f8-bdd5-453d-ae1d-f3481fe5bb56
review_note: pnpm backlog:prove-red BUG-1050-lane-router-porcelain-trim-corrupts-path -> RED (got: ["ackages/bizsim-pack/scaffold/AGENTS.md"]) / GREEN (tests/checks/dev/pre-push-route.test.ts :: changedPaths preserves line 1 leading status space for unstaged porcelain edits); approved by subagent:fc1655f8-bdd5-453d-ae1d-f3481fe5bb56
---

# BUG-1050: lane-router changedPaths trims line 1 leading space from git status --porcelain, corrupting path routing

## 症状

`tools/dev/lane-router.ts` (`changedPaths`) returns corrupted paths whenever the first line of `git status --porcelain --no-renames` begins with a leading space (the standard unstaged-modification marker ` M <path>`). Editing `packages/bizsim-pack/scaffold/AGENTS.md` unstaged yields `["ackages/bizsim-pack/scaffold/AGENTS.md"]`, causing both `selectPrePushPlan` and `selectCloseoutPlan` to misroute the change to the `docs` lane (`verify:fast` + `test:docs`) and silently skip `verify --strict-warnings`, `test:spec`, `test:e2e`, `test:evidence`, and `test:client:whole`. Editing a client file (e.g. `<tmp>/packages/bizsim-pack/src/client/app.tsx`) unstaged yields `["ackages/bizsim-pack/src/client/app.tsx"]` with `page: false`.

## 根因

`gitOut(cwd, args)` calls `.trim()` on the entire stdout of `git`. When `changedPaths()` parses `gitOut(cwd, ['status', '--porcelain', '--no-renames'])`, the leading space on the very first line (`" M packages/..."`) is stripped (`"M packages/..."`). Subsequent `line.slice(3)` then drops the first character of the filename (`"ackages/..."`), which no longer matches `PACK_PATH`, `SCAFFOLD_PATH`, `UI_PATH`, `RELEASE_PATHS`, or `CHECK_PATH`. For `.md` files under `packages/bizsim-pack/scaffold/`, the truncated path still matches `DOC_PATH` (`.*\.md$`), downgrading a shipped pack/oracle edit to a docs-only check.

Boundary: committed/staged diffs (`M  ...`), untracked files (`?? ...`), renamed paths (`--no-renames`), and empty working trees must continue to return exact repo-relative paths. Also verify `packageJsonScriptsOnly()` when calling `git status --porcelain` without trimming away structural prefix columns.

## 复现

In a temp git repo with committed `packages/bizsim-pack/scaffold/AGENTS.md` (and/or `<tmp>/packages/bizsim-pack/src/client/app.tsx`), modify the file without staging, then call `changedPaths(tmp, 'HEAD')`, `selectPrePushPlan(paths)`, and `selectCloseoutPlan(paths)` from `tools/dev/lane-router.ts`.

Observed output (scaffold edit):
```json
F-6 scaffold changedPaths: ["ackages/bizsim-pack/scaffold/AGENTS.md"]
F-6 scaffold pre-push: {"profile":"docs","commands":[["verify:fast"],["test:docs"]],"page":false,"reasons":["docs/contract prose moved"]}
F-6 scaffold closeout: {"profile":"docs","commands":[["verify:fast"],["test:docs"]],"page":false,"reasons":["docs/contract prose moved"]}
```

Observed output (client edit):
```text
raw git status: " M packages/bizsim-pack/src/client/app.tsx\n"
changedPaths(): ["ackages/bizsim-pack/src/client/app.tsx"]
selectCloseoutPlan: {"profile":"full","commands":[["verify","--strict-warnings"],["test:coverage"]],"page":false,"reasons":["unrecognized path; fail safe"]}
selectPrePushPlan: {"profile":"full","commands":[["verify","--strict-warnings"],["test:spec"],["test:checks"],["test:client:whole"]],"page":false,"reasons":["unrecognized path; fail safe"]}
```

Expected output: `["packages/bizsim-pack/scaffold/AGENTS.md"]` routed to `pack` with `test:evidence`; `["packages/bizsim-pack/src/client/app.tsx"]` routed to `pack` with `page: true`.

## 本该红的检查

检查面：路由与入口自检（执行/断言）。`lane-router` 测试直接向 `selectPrePushPlan` / `selectCloseoutPlan` 传人工路径数组或仅用已暂存/已提交改动，未在真实临时 git 仓库中覆盖首个变更仅为未暂存修改（` M <path>`）的 `changedPaths()` 解析。

## 修复编组

- 编组: cluster
- 共同契约: 验证 runner/router 必须保真读取 git/子进程状态并把非测试失败与漏跑显式判红，不得截断路径、吞错伪造通过或遗留孤儿进程。
- 同组: BUG-1050, BUG-1057, BUG-1060
- 不并组: BUG-1049, BUG-1051..1056, BUG-1058, BUG-1059（静态门禁绕过）; BUG-1061（prompt/scaffold 漂移）

## 修好判据

- 永久回归: tests/checks/dev/pre-push-route.test.ts :: changedPaths preserves line 1 leading status space for unstaged porcelain edits
- 必须保持：多行状态、暂存改动、删除/重命名（`--no-renames`）与 `runtime/` 过滤语义不变。

## 红绿证据

- 先红: 反向补丁回退生产修复后 `tests/checks/dev/pre-push-route.test.ts :: changedPaths preserves line 1 leading status space for unstaged porcelain edits` 失败（见 `prove-red --batch`）。
- 后绿: 恢复修复后同一回归测试通过。
- 变异: `pnpm backlog:prove-red BUG-1050-lane-router-porcelain-trim-corrupts-path`（反向补丁见下）。

```diff
diff --git b/tools/dev/lane-router.ts a/tools/dev/lane-router.ts
index a662c485..0ba41568 100644
--- b/tools/dev/lane-router.ts
+++ a/tools/dev/lane-router.ts
@@ -309,16 +309,12 @@ export function printPlanLine(prefix: string, plan: PrePushPlan, count: number):
   )
 }
 
-function gitOutRaw(cwd: string, args: readonly string[]): string {
+function gitOut(cwd: string, args: readonly string[]): string {
   return execFileSync('git', args, {
     cwd,
     encoding: 'utf8',
     stdio: ['ignore', 'pipe', 'pipe'],
-  })
-}
-
-function gitOut(cwd: string, args: readonly string[]): string {
-  return gitOutRaw(cwd, args).trim()
+  }).trim()
 }
 
 /** Resolve the merge base with the upstream (or a local fallback). */
@@ -351,7 +347,7 @@ export function changedPaths(cwd: string = ROOT, base: string | null = changedBa
           return gitOut(cwd, ['show', '--no-renames', '--name-only', '--pretty=format:', 'HEAD'])
         }
       })()
-    const status = gitOutRaw(cwd, ['status', '--porcelain', '--no-renames'])
+    const status = gitOut(cwd, ['status', '--porcelain', '--no-renames'])
       .split('\n')
       .filter(Boolean)
       .map(line => line.slice(3).trim())
```

## 修复关联

- `tools/dev/lane-router.ts`
- `tools/dev/pre-push.ts`
- `tools/dev/closeout-receipt.ts`
- `tools/dev/verify-closeout.ts`
- 回归: `tests/checks/dev/pre-push-route.test.ts` · fix change: `round6-harness-gates-and-runners`
