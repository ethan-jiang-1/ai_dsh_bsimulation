---
status: 已修
opened: 2026-12-21
severity: P1
source: contract
fix: 2026-12-21-round2-case-truth-hardening
family: round2-case-truth-hardening
review: agent
reviewed: 2026-12-21
reviewer: subagent:r2-reviewer
review_note: independent review subagent:r2-reviewer APPROVED; backlog:prove-red BUG-870-setup-create-workspace-leftover RED then GREEN
---

# BUG-870: bsim setup --create leaves the newly created workspace behind when the setup-record write fails

## 症状

`bsim setup --home <home> --workspace <new-ws> --create --dsh <fake-dsh> --json` 在 `$DSH_HOME` 只读时 exit 2：

```text
status= 2
stderr= bsim: EACCES: permission denied, mkdir '.../home/bizsim'
workspace-created= true
setup-record-exists= false
```

symlink 的 `$DSH_HOME/bizsim` 触发同样结果。契约明确「It SHALL NOT … leave a created workspace on failure」，而新 workspace 留在盘上且没有 setup 记录。

## 根因

`setup.ts` 的 `executeSetupInner` 在 `writeSetup(home, record)` 之前调用 `assertWorkspace(wsCandidate, { create: true })`。Round 1 的 `executeSetup` 回滚（BUG-45 修复）只删新建的 home/profile，不删这次新建的 workspace；任何 `writeSetup` 的晚失败（只读 home → EACCES；symlinked home/bizsim → write guard）都会留下无记录的 workspace。

## 复现

`node runtime/round2-hunt/cli-tooling/probe-setup-leftover-readonly.mjs`
（另一个触发：`node runtime/round2-hunt/cli-tooling/probe-setup-leftover.mjs`）

## 本该红的检查

缺一条「让 setup-record 写在 `--create` 之后失败，断言新 workspace 不存在」的 fault-injection e2e；Round 1 回归只断言 home/profile 清理。

## 修复编组

- 编组: cluster
- 共同契约: case truth 的读取、派生与提交必须 bounded、contained、single-owned 且 fail closed：gate 读 hostile artifact 返回 contained data，untrusted 解析器不越预算，writer 输出过自己的 reader，派生视图等于权威谓词，状态序列原子提交。
- 同组: BUG-859-casefiles-read-lexical-symlink-escape
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/cli/setup-leftover.e2e.ts :: `a failed setup removes a workspace it created`
- 必须保持：成功 setup 的 workspace 创建与 record。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "a failed setup removes a workspace it created" tests/cli/setup-leftover.e2e.ts` -> a failed setup left the workspace it created
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-870-setup-create-workspace-leftover` -> RED then GREEN（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/scripts/bsim/commands/setup.ts a/packages/bizsim-pack/scripts/bsim/commands/setup.ts
index dc690e50..cdc4dcdb 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/setup.ts
+++ a/packages/bizsim-pack/scripts/bsim/commands/setup.ts
@@ -136,10 +136,7 @@ const SETUP_FLAGS: Readonly<Record<string, CliFlagSpec>> = {
   ...REMOVED_FLAG_SPECS,
 }
 
-function executeSetupInner(
-  flags: Record<string, string | boolean | undefined>,
-  onWorkspaceCreated?: (workspace: string) => void,
-): number {
+function executeSetupInner(flags: Record<string, string | boolean | undefined>): number {
   validateFlags(flags, SETUP_FLAGS)
   const home = resolveHome(flags)
   if (isGlobalHome(home) && flags['allow-global'] !== true) {
@@ -236,7 +233,6 @@ function executeSetupInner(
   }
   if (wsCandidate) {
     wsTarget = assertWorkspace(wsCandidate, { packRoot: pack.root, home, create: true })
-    onWorkspaceCreated?.(wsTarget)
   }
 
   const record = {
@@ -295,7 +291,6 @@ function setupPathPresent(target: string): boolean {
 function executeSetup(flags: Record<string, string | boolean | undefined>): number {
   let home: string | null = null
   let profilePath: string | null = null
-  const createdWorkspaces: string[] = []
   try {
     home = resolveHome(flags)
     profilePath = profileDir(home, optionalText(flags, 'profile', DEFAULT_PROFILE))
@@ -305,11 +300,8 @@ function executeSetup(flags: Record<string, string | boolean | undefined>): numb
   const hadHome = home === null ? true : setupPathPresent(home)
   const hadProfile = profilePath === null ? true : setupPathPresent(profilePath)
   try {
-    return executeSetupInner(flags, (workspace) => {
-      createdWorkspaces.push(workspace)
-    })
+    return executeSetupInner(flags)
   } catch (error) {
-    for (const workspace of createdWorkspaces) fs.rmSync(workspace, { recursive: true, force: true })
     if (!hadProfile && profilePath !== null) fs.rmSync(profilePath, { recursive: true, force: true })
     if (!hadHome && home !== null) fs.rmSync(home, { recursive: true, force: true })
     throw error
```

## 修复关联

- `packages/bizsim-pack/scripts/bsim/commands/setup.ts`（`executeSetupInner` / 回滚）
- 契约：`openspec/specs/platform/deployment/spec.md` "Setup validates the profile…"
