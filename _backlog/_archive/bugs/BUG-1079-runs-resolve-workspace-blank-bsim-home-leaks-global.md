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
review_note: pnpm backlog:prove-red BUG-1079-runs-resolve-workspace-blank-bsim-home-leaks-global -> RED (reverse patch) -> GREEN (clean HEAD at 88186969)
---

# BUG-1079: Whitespace-only BSIM_HOME shadows DSH_HOME and leaks reads to ~/.dsh/bizsim/setup.json

## 症状

When `BSIM_HOME="   "` and `DSH_HOME` points to an isolated dev home, `resolveWorkspace` ignores `DSH_HOME` and falls back to reading the global `<HOME>/.dsh/bizsim/setup.json` (same `||` pattern appears in `lifecycle.ts`, `adopt.ts`, `ingest.ts`).

## 根因

`packages/bizsim-pack/scripts/bsim/commands/runs.ts` (`resolveWorkspace`) tests `if (process.env.BSIM_HOME || process.env.DSH_HOME)` (truthy for `"   "`), then calls `(process.env.BSIM_HOME || process.env.DSH_HOME || "").trim()` which evaluates to `""`, falling back to `path.join(os.homedir(), ".dsh")`. Boundary: unset `BSIM_HOME`/`DSH_HOME` behavior remains unchanged; non-blank `BSIM_HOME` still overrides `DSH_HOME`.

## 复现

Set `HOME="$tmp/fake-home"`, `BSIM_HOME="   "`, `DSH_HOME="$tmp/isolated-home"` with distinct `setup.json` files:
- `resolveWorkspace()` → `{"workspace":".../global-ws","root":".../global-ws/runs","source":"setup:bizsim"}` (expected `iso-ws`).

## 本该红的检查

隔离环境环境变量解析测试未覆盖空白 `BSIM_HOME="   "` 遮蔽有效 `DSH_HOME` 的场景。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/cli/round7-cli-truth.e2e.ts` :: `ignores whitespace-only BSIM_HOME when DSH_HOME is set`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "ignores whitespace-only BSIM_HOME when DSH_HOME is set" tests/cli/round7-cli-truth.e2e.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1079-runs-resolve-workspace-blank-bsim-home-leaks-global` -> RED (reverse patch) -> GREEN (clean HEAD at 88186969)

```diff
diff --git b/packages/bizsim-pack/scripts/bsim/commands/adopt.ts a/packages/bizsim-pack/scripts/bsim/commands/adopt.ts
index 298e9a9c..88d62b4b 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/adopt.ts
+++ a/packages/bizsim-pack/scripts/bsim/commands/adopt.ts
@@ -28,7 +28,7 @@ export const adopt = {
     const workspaceFlag = optionalText(flags, 'workspace', null)
     if (!workspaceFlag) throw new Error('missing --workspace <dir>')
     const rawWorkspace = path.resolve(workspaceFlag)
-    const rawHome = (process.env.BSIM_HOME ?? '').trim() || (process.env.DSH_HOME ?? '').trim()
+    const rawHome = (process.env.BSIM_HOME || process.env.DSH_HOME || '').trim()
     const workspace = assertWorkspace(rawWorkspace, {
       home: rawHome === '' ? undefined : path.resolve(rawHome),
       packRoot: packRoot(),
diff --git b/packages/bizsim-pack/scripts/bsim/commands/ingest.ts a/packages/bizsim-pack/scripts/bsim/commands/ingest.ts
index 5d1ec8b3..983ad5ac 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/ingest.ts
+++ a/packages/bizsim-pack/scripts/bsim/commands/ingest.ts
@@ -20,7 +20,7 @@ export const ingest = {
       throw new Error('missing <source> file or directory path')
     }
     const workspaceInput = requireText(flags, 'workspace', ingest.flags.workspace.missingMessage)
-    const home = (process.env.BSIM_HOME ?? '').trim() || (process.env.DSH_HOME ?? '').trim()
+    const home = (process.env.BSIM_HOME || process.env.DSH_HOME || '').trim()
     let result
     try {
       result = ingestToInbox({
diff --git b/packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts a/packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts
index ba787d6b..1cae53bd 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts
+++ a/packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts
@@ -46,7 +46,7 @@ export const init = {
     validateFlags(flags, init.flags)
     assertNoLegacyCasesEnv()
     const workspaceInput = requireText(flags, 'workspace', init.flags.workspace.missingMessage)
-    const home = (process.env.BSIM_HOME ?? '').trim() || (process.env.DSH_HOME ?? '').trim()
+    const home = (process.env.BSIM_HOME || process.env.DSH_HOME || '').trim()
     const workspace = assertWorkspace(path.resolve(workspaceInput), {
       packRoot: packRoot(),
       home: home === '' ? undefined : path.resolve(home),
diff --git b/packages/bizsim-pack/scripts/bsim/commands/runs.ts a/packages/bizsim-pack/scripts/bsim/commands/runs.ts
index 8e2b71a8..031e90da 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/runs.ts
+++ a/packages/bizsim-pack/scripts/bsim/commands/runs.ts
@@ -71,10 +71,11 @@ export function resolveWorkspace({ explicit = null }: ResolveWorkspaceOptions =
   if ((process.env.BSIM_CASES || '').trim() !== '') {
     throw new Error('BSIM_CASES was removed in 0.3.0; pass --workspace <project directory> or set BSIM_WORKSPACE')
   }
-  const envHome = (process.env.BSIM_HOME ?? '').trim() || (process.env.DSH_HOME ?? '').trim()
-  const home = path.resolve(expandHome(envHome || path.join(os.homedir(), '.dsh')))
+  const home = path.resolve(expandHome(
+    (process.env.BSIM_HOME || process.env.DSH_HOME || '').trim() || path.join(os.homedir(), '.dsh'),
+  ))
   let setupError: Error | null = null
-  if (envHome !== '') {
+  if (process.env.BSIM_HOME || process.env.DSH_HOME) {
     let entries: ReturnType<typeof setupProfiles> = []
     let record: SetupRecord | null = null
     try {
```

## 修复关联

- `packages/bizsim-pack/scripts/bsim/commands/runs.ts` (`resolveWorkspace`)
- `packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts` / `adopt.ts` / `ingest.ts` (同类 `||`)
- 来源：Round 7 Hunter #2。
