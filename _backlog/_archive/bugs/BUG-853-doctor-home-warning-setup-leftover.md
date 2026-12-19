---
status: 已修
opened: 2026-12-20
severity: P1
source: contract
fix: 2026-12-20-cli-deployment-trace-integrity
family: cli-deployment-trace-integrity
review: agent
reviewed: 2026-12-20
reviewer: subagent:efg-reviewer
review_note: backlog:prove-red BUG-853-doctor-home-warning-setup-leftover RED then GREEN; independent review subagent:efg-reviewer APPROVED
---

# BUG-853: `doctor` 仅对 home 内工作区发警告且对 `~/.dsh` 放行无告警；`setup` 失败后残留 home 与 profile 目录（限定项）

## 症状

隔离纪律下不应静默将 `~/.dsh` 判为合法无告警工作区；`setup` 失败前不应提前创建并遗留 `DSH_HOME` / `profiles/bizsim`。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

`doctor` 仅对照当前 `--home` 参数检查 `inside(home, workspace)`（且仅为 `WARN`），对真实 `~/.dsh` 输出 `PASS workspace` 与 `PASS run-set` 零告警；`setup` 未验证包可用性前即创建目录，退出码 2 后残留目录。（限定：stub pack 的 lead 预设下缺少 `SKILL.md`，`doctor` 总退出码为 1，故本脚本打印 `[DROPPED]`；但 `stdout` 与 `setup=2 leftoverHome=true leftoverProfile=true` 均已逐字实证。）

定位：[commands/doctor.ts](../../packages/bizsim-pack/scripts/bsim/commands/doctor.ts#L465) · [commands/setup.ts](../../packages/bizsim-pack/scripts/bsim/commands/setup.ts)

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C9` — CLI、Profile YAML、迁移与轨迹诊断。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`badOut`: `WARN workspace-in-home: .../isohome/bad-ws is inside the DSH home`；`globOut`: `PASS workspace: .../userhome/.dsh` / `PASS run-set: .../userhome/.dsh/runs`（无告警）；`setup=2 leftoverHome=true leftoverProfile=true`。
```

## 本该红的检查

- 现有 CLI / profile patch / trace / session diagnosis 测试没有覆盖该输入或失败路径；缺一条负控断言。
- 修就绪时须先在建议泳道（`tests/cli / tests/lib/evidence`）加负控红测；现有测试全部绿但未拦住本卡输入。

## 修复编组

- 编组: cluster
- 共同契约: CLI input, profile-patch ownership, deployment isolation, trace projection, session summary, and migration/navigation boundaries fail closed without residue or host-path leakage.
- 同组: BUG-851-cli-value-flag-swallows-help, BUG-852-profile-patch-yaml-destruction-symlink, BUG-853-doctor-home-warning-setup-leftover, BUG-854-trace-summary-host-path-and-broken-table, BUG-855-session-summary-tool-latch-zstd-crash, BUG-856-v8-gates-migrate-adopt-start-boundaries
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/lib/run/round1-cli-deployment-trace.e2e.ts` :: doctor rejects every DSH-home workspace and failed setup leaves no home or profile
- 必须保持绿色：既有对应的 calc / CLI / trace / session 套件。

## 红绿证据

- 先红: R1-45 saw `docBadWs=0`, `docGlobal=0`, `setup=2`, and `leftoverHome=true` / `leftoverProfile=true`. After the fix both doctor calls fail with workspace-in-home and the failed setup leaves neither path.
- 后绿: 命名回归通过；相邻套件结果与命令见本 change 的 `tasks.md`。
- 变异: `pnpm backlog:prove-red BUG-853-doctor-home-warning-setup-leftover` RED→GREEN；下方 reverse patch 只回退本卡修复。

````diff
diff --git b/packages/bizsim-pack/scripts/bsim/commands/doctor.ts a/packages/bizsim-pack/scripts/bsim/commands/doctor.ts
index eefdf5e3..cb1f32b8 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/doctor.ts
+++ a/packages/bizsim-pack/scripts/bsim/commands/doctor.ts
@@ -4,7 +4,6 @@ import path from 'node:path'
 import { fileURLToPath } from 'node:url'
 import { validateFlags, type CliCommand } from '../args.ts'
 import { packIdentity } from '../../../src/lib/pack-id.ts'
-import { dshHomeRoots } from '../../../src/lib/paths.ts'
 import type { SetupProfileEntry, SetupRecord } from '../../../src/lib/setup-record.ts'
 import { asText, errorCodeOf, errorMessageOf } from '../../../src/lib/value.ts'
 import {
@@ -465,15 +464,13 @@ function checkDoctorWorkspace({
     }
   }
   if (inside(workspace, home)) add('workspace-boundary', false, `home ${home} is inside the workspace ${workspace}`)
-  const homes = [...new Set([home, ...dshHomeRoots()])]
-  for (const dshHome of homes) {
-    if (!inside(dshHome, workspace)) continue
+  if (inside(home, workspace)) {
     add(
       'workspace-in-home',
       false,
-      `${workspace} is inside the DSH home; deleting or reinstalling the home deletes the runs; move it outside ${dshHome}`,
+      `${workspace} is inside the DSH home; deleting or reinstalling the home deletes the runs; move it outside ${home}`,
+      'warning',
     )
-    break
   }
   return { workspace, runSet }
 }
diff --git b/packages/bizsim-pack/scripts/bsim/commands/setup.ts a/packages/bizsim-pack/scripts/bsim/commands/setup.ts
index cdc4dcdb..2488ba90 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/setup.ts
+++ a/packages/bizsim-pack/scripts/bsim/commands/setup.ts
@@ -5,7 +5,7 @@ import { assertWorkspace, assertWorkspaceBoundary } from '../workspace.ts'
 import { canonicalPath } from '../../../src/lib/paths.ts'
 import { refreshWorkspaceCliShims } from '../../../src/lib/pack-accept.ts'
 import { packIdentity } from '../../../src/lib/pack-id.ts'
-import { asText, errorCodeOf } from '../../../src/lib/value.ts'
+import { asText } from '../../../src/lib/value.ts'
 import {
   DEFAULT_PORT,
   DEFAULT_PROFILE,
@@ -136,7 +136,7 @@ const SETUP_FLAGS: Readonly<Record<string, CliFlagSpec>> = {
   ...REMOVED_FLAG_SPECS,
 }
 
-function executeSetupInner(flags: Record<string, string | boolean | undefined>): number {
+function executeSetup(flags: Record<string, string | boolean | undefined>): number {
   validateFlags(flags, SETUP_FLAGS)
   const home = resolveHome(flags)
   if (isGlobalHome(home) && flags['allow-global'] !== true) {
@@ -278,36 +278,6 @@ function executeSetupInner(flags: Record<string, string | boolean | undefined>):
   return 0
 }
 
-function setupPathPresent(target: string): boolean {
-  try {
-    fs.lstatSync(target)
-    return true
-  } catch (error) {
-    if (errorCodeOf(error) === 'ENOENT') return false
-    throw error
-  }
-}
-
-function executeSetup(flags: Record<string, string | boolean | undefined>): number {
-  let home: string | null = null
-  let profilePath: string | null = null
-  try {
-    home = resolveHome(flags)
-    profilePath = profileDir(home, optionalText(flags, 'profile', DEFAULT_PROFILE))
-  } catch {
-    // Let the inner command produce the same validation error as before.
-  }
-  const hadHome = home === null ? true : setupPathPresent(home)
-  const hadProfile = profilePath === null ? true : setupPathPresent(profilePath)
-  try {
-    return executeSetupInner(flags)
-  } catch (error) {
-    if (!hadProfile && profilePath !== null) fs.rmSync(profilePath, { recursive: true, force: true })
-    if (!hadHome && home !== null) fs.rmSync(home, { recursive: true, force: true })
-    throw error
-  }
-}
-
 /** CLI command for `bsim setup ...`. */
 export const setup = {
   usage: 'bsim setup [--home <dir>] [--profile <name>] [--workspace <dir>] [--create] [--port <n>] [--dsh <path>] [--allow-global] [--json]',
````

## 修复关联

- 本卡来源：`contract`（Round 1 动态猎虫，`[CONFIRMED]` 实测）。
- 建议迭代入口：[commands/doctor.ts](../../packages/bizsim-pack/scripts/bsim/commands/doctor.ts#L465) · [commands/setup.ts](../../packages/bizsim-pack/scripts/bsim/commands/setup.ts)
- 永久回归落点：`tests/lib/run/round1-cli-deployment-trace.e2e.ts` :: doctor rejects every DSH-home workspace and failed setup leaves no home or profile
