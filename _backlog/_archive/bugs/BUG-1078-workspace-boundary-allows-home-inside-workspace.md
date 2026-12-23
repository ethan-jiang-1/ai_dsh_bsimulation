---
status: 已修
opened: 2026-12-23
severity: P1
source: contract
fix: round7-gates-cli-and-unit-truth
family: none
review: agent
reviewed: 2026-12-23
reviewer: subagent:3434cba0-db99-4c49-9e42-1dea8af9bf6e
review_note: pnpm backlog:prove-red BUG-1078-workspace-boundary-allows-home-inside-workspace -> RED (reverse patch) -> GREEN (clean HEAD at 88186969)
---

# BUG-1078: assertWorkspace and assertWorkspaceBoundary permit workspace containing DSH_HOME

## 症状

`assertWorkspace` and `assertWorkspaceBoundary` accept a workspace directory that contains `DSH_HOME` (`ws` holding `ws/dsh-home`), contradicting `doctor.ts` which rejects it as a `workspace-boundary` error.

## 根因

`packages/bizsim-pack/src/lib/workspace.ts` (`refuseProtected`) checks `insidePath(homeRoot, target)` (workspace inside home) but never checks the converse `insidePath(target, homeRoot)` (home inside workspace). Boundary: unrelated sibling directories stay allowed.

## 复现

With `ws="$tmp/ws"` and `home="$tmp/ws/dsh-home"`:
- `assertWorkspace(ws, { home })` → returned `.../ws` (PASS)
- `assertWorkspaceBoundary(ws, { home })` → returned `.../ws` (PASS)
- `doctor.run({ flags: { home, workspace: ws, "no-port": true, json: true } })` → exit `1`, `workspace-boundary: ok: false ("home ... is inside the workspace ...")`

## 本该红的检查

缺少 `assertWorkspace` 与 `doctor` `workspace-boundary` 的 owner-pair 一致性测试。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/cli/round7-cli-truth.e2e.ts` :: `rejects workspace containing DSH_HOME in assertWorkspace and assertWorkspaceBoundary`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "rejects workspace containing DSH_HOME in assertWorkspace and assertWorkspaceBoundary" tests/cli/round7-cli-truth.e2e.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1078-workspace-boundary-allows-home-inside-workspace` -> RED (reverse patch) -> GREEN (clean HEAD at 88186969)

```diff
diff --git b/packages/bizsim-pack/src/lib/workspace.ts a/packages/bizsim-pack/src/lib/workspace.ts
index 0ca4305d..e78265e2 100644
--- b/packages/bizsim-pack/src/lib/workspace.ts
+++ a/packages/bizsim-pack/src/lib/workspace.ts
@@ -230,9 +230,6 @@ function refuseProtected(target: string, { packRoot, home }: WorkspaceBoundaryOp
     if (insidePath(homeRoot, target)) {
       throw new Error(`workspace ${target} is inside the DSH home (${homeRoot}); choose a project directory outside it`)
     }
-    if (insidePath(target, homeRoot)) {
-      throw new Error(`DSH home ${homeRoot} is inside the workspace (${target}); choose a project directory outside it`)
-    }
     for (const [label, guarded] of [
       ['profiles tree', path.join(homeRoot, 'profiles')],
       ['session state', path.join(homeRoot, 'sessions')],
```

## 修复关联

- `packages/bizsim-pack/src/lib/workspace.ts` (`refuseProtected`, `assertWorkspace`, `assertWorkspaceBoundary`)
- `packages/bizsim-pack/scripts/bsim/commands/doctor.ts` (对照 owner)
- 来源：Round 7 Hunter #2。
