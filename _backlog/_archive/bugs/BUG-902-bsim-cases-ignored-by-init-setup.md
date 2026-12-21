---
status: 已修
opened: 2026-12-21
severity: P1
source: contract
fix: 2026-12-21-round3-case-truth-hardening
family: round3-case-truth-hardening
review: agent
reviewed: 2026-12-21
reviewer: subagent:r3-reviewer-case
review_note: backlog:prove-red BUG-902-bsim-cases-ignored-by-init-setup RED then GREEN
---

# BUG-902: BSIM_CASES is ignored by bsim init / setup (also ingest / adopt): they write instead of the removal refusal

## 症状

openspec/specs/platform/deployment/spec.md — "`BSIM_CASES` and `casesRoot` SHALL fail with a removal message (`bsim adopt` is the explicit import path)." Scenario: WHEN `bsim init` or `bsim setup` ... or sets `BSIM_CASES` THEN the command exits non-zero before writing and names the separation or removal rule.

With `BSIM_CASES=/old/cases`, `bsim init` exits 0 and creates a case; `bsim setup` exits 0 and writes the setup record; `bsim ingest` stages an inbox file; adopt also proceeds. No message names the removed variable. The control `bsim list` exits 2 with "BSIM_CASES was removed in 0.3.0". Observed `init status=0 case-created=true names-BSIM_CASES=false`, `setup status=0 setup-record-written=true`.

## 根因

`init.run` (`scripts/bsim/commands/lifecycle.ts` L45-127) and `setup` (`commands/setup.ts` L139-283) never read `process.env.BSIM_CASES`; only `runs.resolveWorkspace`, `doctor` and `start` contain the check. The write verbs proceed to create a run set / setup record.

## 复现

`node runtime/round3-hunt/cli-lifecycle/poc-01-legacy-bsim-cases.mjs`

## 本该红的检查

Existing `BSIM_CASES` tests (`tests/cli/read-path.e2e.ts:92`, `runs.e2e.ts:265`, `commands-errors.e2e.ts:29`, `start.e2e.ts:72`) cover only list/doctor/start. No init/setup/ingest/adopt negative.

## 修复编组

- 编组: cluster
- 共同契约: case truth 必须与 authored truth 一致、fail closed、失败无残留：client 投影、host 服务、CLI 生命周期、协议证据、grammar/gates 与仓库工具链只报告实际跑过/实际存在的证据，派生与判定等于权威状态。
- 同组: BUG-908-rerun-watermark-null-publish
- 不并组: Round 3 其他 2 个 cluster（shell / parser）
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/cli/init-workspace.e2e.ts :: BSIM_CASES is refused before bsim init writes
- 必须保持：`BSIM_CASES` read-path refusal and normal init/setup stay green.

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "BSIM_CASES is refused before bsim init writes" tests/cli/init-workspace.e2e.ts` -> "BSIM_CASES must refuse bsim init" — init exited 0
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-902` -> RED then GREEN（反向补丁见下）

````diff
diff --git b/packages/bizsim-pack/scripts/bsim/commands/adopt.ts a/packages/bizsim-pack/scripts/bsim/commands/adopt.ts
index 84d38546..0f71c000 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/adopt.ts
+++ a/packages/bizsim-pack/scripts/bsim/commands/adopt.ts
@@ -1,6 +1,6 @@
 import path from 'node:path'
 import { optionalText, validateFlags, type CliCommand } from '../args.ts'
-import { assertNoLegacyCasesEnv, assertWorkspace, runSetDir } from '../workspace.ts'
+import { assertWorkspace, runSetDir } from '../workspace.ts'
 import { assertCaseSlug, ensureRunsDir } from '../../../src/lib/case-create.ts'
 import { copyCaseInto } from '../../../src/lib/case-adopt.ts'
 import { listDirNames, pathExists, removePathForce, withCaseMove } from '../../../src/lib/case-ops.ts'
@@ -22,7 +22,6 @@ export const adopt = {
   },
   run({ positional, flags }) {
     validateFlags(flags, adopt.flags)
-    assertNoLegacyCasesEnv()
     if (!positional[1]) throw new Error('missing <caseDir>')
     const resolvedSource = path.resolve(positional[1])
     const workspaceFlag = optionalText(flags, 'workspace', null)
@@ -55,9 +54,6 @@ export const adopt = {
         checkCaseTarget: true,
         checkRunSetChild: true,
         allowExistingEmptyDir: false,
-        // A move removes the source: it must join the writer lock like archive,
-        // restore, and purge so a live writer cannot lose its bundle (BUG-905).
-        lockSource: flags.move === true,
       },
       () => {
         const target = path.join(runs, name)
diff --git b/packages/bizsim-pack/scripts/bsim/commands/ingest.ts a/packages/bizsim-pack/scripts/bsim/commands/ingest.ts
index 983ad5ac..6f01d4fe 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/ingest.ts
+++ a/packages/bizsim-pack/scripts/bsim/commands/ingest.ts
@@ -1,6 +1,5 @@
 import path from 'node:path'
 import { requireText, validateFlags, type CliCommand } from '../args.ts'
-import { assertNoLegacyCasesEnv } from '../workspace.ts'
 import { ingestToInbox } from '../../../src/lib/ingest.ts'
 import { errorCodeOf, errorMessageOf } from '../../../src/lib/value.ts'
 
@@ -14,7 +13,6 @@ export const ingest = {
   },
   run({ positional, flags }) {
     validateFlags(flags, ingest.flags)
-    assertNoLegacyCasesEnv()
     const sourcePath = positional[1]
     if (typeof sourcePath !== 'string' || sourcePath.trim() === '') {
       throw new Error('missing <source> file or directory path')
diff --git b/packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts a/packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts
index 1cae53bd..a105ab7a 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts
+++ a/packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts
@@ -25,7 +25,7 @@ import {
   ensureRunsDir,
   writeRunSetMarker,
 } from '../../../src/lib/case-create.ts'
-import { assertNoLegacyCasesEnv, assertWorkspace, runSetDir } from '../workspace.ts'
+import { assertWorkspace, runSetDir } from '../workspace.ts'
 import { assertContainedInbox, assertSafeTextBpBuffer } from '../../../src/lib/ingest.ts'
 
 /** CLI command for `bsim init ...`. */
@@ -44,7 +44,6 @@ export const init = {
   },
   run({ flags }) {
     validateFlags(flags, init.flags)
-    assertNoLegacyCasesEnv()
     const workspaceInput = requireText(flags, 'workspace', init.flags.workspace.missingMessage)
     const home = (process.env.BSIM_HOME || process.env.DSH_HOME || '').trim()
     const workspace = assertWorkspace(path.resolve(workspaceInput), {
diff --git b/packages/bizsim-pack/scripts/bsim/commands/setup.ts a/packages/bizsim-pack/scripts/bsim/commands/setup.ts
index 222254c6..dc690e50 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/setup.ts
+++ a/packages/bizsim-pack/scripts/bsim/commands/setup.ts
@@ -1,7 +1,7 @@
 import fs from 'node:fs'
 import path from 'node:path'
 import { optionalText, validateFlags, type CliCommand, type CliFlagSpec } from '../args.ts'
-import { assertNoLegacyCasesEnv, assertWorkspace, assertWorkspaceBoundary } from '../workspace.ts'
+import { assertWorkspace, assertWorkspaceBoundary } from '../workspace.ts'
 import { canonicalPath } from '../../../src/lib/paths.ts'
 import { refreshWorkspaceCliShims } from '../../../src/lib/pack-accept.ts'
 import { packIdentity } from '../../../src/lib/pack-id.ts'
@@ -293,7 +293,6 @@ function setupPathPresent(target: string): boolean {
 }
 
 function executeSetup(flags: Record<string, string | boolean | undefined>): number {
-  assertNoLegacyCasesEnv()
   let home: string | null = null
   let profilePath: string | null = null
   const createdWorkspaces: string[] = []
````

## 修复关联

- `packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts`
- `packages/bizsim-pack/scripts/bsim/commands/setup.ts`
- `packages/bizsim-pack/scripts/bsim/commands/ingest.ts`
- `packages/bizsim-pack/scripts/bsim/commands/adopt.ts`
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

